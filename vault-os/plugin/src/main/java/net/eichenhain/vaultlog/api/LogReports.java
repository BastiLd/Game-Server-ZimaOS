package net.eichenhain.vaultlog.api;

import com.google.gson.JsonArray;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.google.gson.JsonParser;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Row;
import net.eichenhain.vaultlog.log.LogQuery.Selection;
import net.eichenhain.vaultlog.replay.Track;

/**
 * Die Abfragen der Weboberfläche. Jede liest auf der übergebenen Verbindung und liefert fertiges
 * JSON mit einer festen Obergrenze an Zeilen; {@code more} sagt, dass es mehr gäbe. (Opus 5.6)
 */
final class LogReports {

    private static final int SESSIONS = 5_000;
    private static final int LINES = 2_000;
    private static final int TRACK_BLOCKS = 4_000;
    private static final int TRACK_POINTS = 60_000;

    private LogReports() {}

    /** Füllt ein Objekt aus der aktuellen Zeile. */
    private interface Fill {
        void row(ResultSet row, JsonObject json) throws SQLException;
    }

    private static JsonArray list(Connection connection, String sql, Fill fill, Object... values) throws SQLException {
        JsonArray list = new JsonArray();
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < values.length; i++) {
                statement.setObject(i + 1, values[i] instanceof UUID uuid ? uuid.toString() : values[i]);
            }
            try (ResultSet row = statement.executeQuery()) {
                while (row.next()) {
                    JsonObject json = new JsonObject();
                    fill.row(row, json);
                    list.add(json);
                }
            }
        }
        return list;
    }

    private static Long number(ResultSet row, String column) throws SQLException {
        long value = row.getLong(column);
        return row.wasNull() ? null : value;
    }

    // ---- Personen ------------------------------------------------------------------------------

    static JsonArray players(Connection connection, long now) throws SQLException {
        return list(
                connection,
                "SELECT p.uuid, p.name, p.role, p.first_seen_at, p.last_seen_at, COUNT(s.id) AS sessions,"
                        + " COALESCE(SUM(COALESCE(s.left_at, ?) - s.joined_at), 0) AS playtime"
                        + " FROM players p LEFT JOIN sessions s ON s.player_uuid = p.uuid"
                        + " GROUP BY p.uuid ORDER BY p.last_seen_at DESC LIMIT 5000",
                (row, json) -> {
                    json.addProperty("uuid", row.getString("uuid"));
                    json.addProperty("name", row.getString("name"));
                    json.addProperty("staff", row.getString("role").equals("staff"));
                    json.addProperty("firstSeenAt", row.getLong("first_seen_at"));
                    json.addProperty("lastSeenAt", row.getLong("last_seen_at"));
                    json.addProperty("sessions", row.getInt("sessions"));
                    json.addProperty("playtimeMs", row.getLong("playtime"));
                },
                now);
    }

    /** Sitzungen, die in den Zeitraum fallen, mit dem letzten Ort, wenn sie darin enden. */
    static JsonArray sessions(Connection connection, long from, long to) throws SQLException {
        JsonArray list = list(connection, "SELECT * FROM (" + SESSION
                + " WHERE joined_at <= ? AND (left_at IS NULL OR left_at >= ?) ORDER BY joined_at DESC LIMIT " + SESSIONS
                + ") ORDER BY joined_at", LogReports::session, to, from);
        int looked = 0;
        for (int i = 0; i < list.size() && looked < 200; i++) {
            JsonObject json = list.get(i).getAsJsonObject();
            if (!json.get("leftAt").isJsonNull() && json.get("leftAt").getAsLong() <= to) {
                looked++;
                Track.Point last = lastPoint(
                        connection, json.get("player").getAsString(), json.get("joinedAt").getAsLong(),
                        json.get("leftAt").getAsLong());
                if (last != null) {
                    json.add("lastPosition", place(last.x(), last.y(), last.z()));
                    json.addProperty("lastWorld", last.world());
                }
            }
        }
        return list;
    }

    private static final String SESSION =
            "SELECT id, player_uuid, joined_at, left_at, client_version, client_brand, world, spawn_x, spawn_y, spawn_z,"
                    + " leave_reason FROM sessions";

    private static void session(ResultSet row, JsonObject json) throws SQLException {
        json.addProperty("id", row.getLong("id"));
        json.addProperty("player", row.getString("player_uuid"));
        json.addProperty("joinedAt", row.getLong("joined_at"));
        json.addProperty("leftAt", number(row, "left_at"));
        json.addProperty("version", row.getString("client_version"));
        json.addProperty("brand", row.getString("client_brand"));
        json.addProperty("world", row.getString("world"));
        json.add("spawn", place(row.getDouble("spawn_x"), row.getDouble("spawn_y"), row.getDouble("spawn_z")));
        json.addProperty("reason", row.getString("leave_reason"));
    }

    private static JsonArray place(double x, double y, double z) {
        JsonArray place = new JsonArray(3);
        place.add(Math.round(x * 10) / 10.0);
        place.add(Math.round(y * 10) / 10.0);
        place.add(Math.round(z * 10) / 10.0);
        return place;
    }

    private static Track.Point lastPoint(Connection connection, String player, long from, long to) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT minute_at, world, payload FROM position_blocks WHERE player_uuid = ? AND minute_at BETWEEN ? AND ?"
                        + " ORDER BY minute_at DESC LIMIT 1")) {
            statement.setString(1, player);
            statement.setLong(2, from - 1_000);
            statement.setLong(3, to);
            try (ResultSet row = statement.executeQuery()) {
                if (!row.next()) {
                    return null;
                }
                List<Track.Point> points = Track.read(row.getLong(1), row.getString(2), row.getBytes(3));
                return points.isEmpty() ? null : points.getLast();
            }
        }
    }

    /** Alles für die Personenseite, {@code null} wenn es die Person nicht gibt. */
    static JsonObject dossier(Connection connection, UUID player, long now) throws SQLException {
        JsonArray found = list(connection, "SELECT name FROM players WHERE uuid = ?",
                (row, json) -> json.addProperty("name", row.getString(1)), player);
        if (found.isEmpty()) {
            return null;
        }
        JsonObject json = new JsonObject();
        json.add("sessions", list(connection,
                SESSION + " WHERE player_uuid = ? ORDER BY joined_at DESC LIMIT 400", LogReports::session, player));
        Track.Point last = lastPoint(connection, player.toString(), 1_000, now);
        if (last != null) {
            json.add("lastPosition", place(last.x(), last.y(), last.z()));
            json.addProperty("lastWorld", last.world());
        }
        json.add("figures", list(connection,
                "SELECT (SELECT COUNT(*) FROM block_log WHERE actor_id = a.id AND action = 1) AS mined,"
                        + " (SELECT COUNT(*) FROM block_log WHERE actor_id = a.id AND action = 2) AS placed,"
                        + " (SELECT COUNT(*) FROM container_log WHERE actor_id = a.id AND action = 1) AS opened,"
                        + " (SELECT COUNT(*) FROM chat_messages WHERE player_uuid = p.uuid) AS chat,"
                        + " (SELECT COUNT(*) FROM entity_log WHERE entity_uuid = p.uuid AND action = 1) AS deaths"
                        + " FROM players p LEFT JOIN log_actors a ON a.uuid = p.uuid WHERE p.uuid = ?",
                (row, figures) -> {
                    for (String name : List.of("mined", "placed", "opened", "chat", "deaths")) {
                        figures.addProperty(name, row.getLong(name));
                    }
                }, player).get(0));
        return json;
    }

    // ---- Chat, Befehle, Audit ----------------------------------------------------------------------

    /** Chat, Beitritte und Abschiede, die neuesten zuletzt. */
    static JsonObject chat(Connection connection, long from, long to, String player, boolean chat, boolean system)
            throws SQLException {
        List<String> parts = new ArrayList<>();
        List<Object> values = new ArrayList<>();
        if (chat) {
            parts.add("SELECT * FROM (SELECT 'chat' AS kind, id, at, player_uuid, text FROM chat_messages"
                    + " WHERE at BETWEEN ? AND ?" + only(player) + " ORDER BY at DESC LIMIT " + (LINES + 1) + ")");
            bind(values, from, to, player);
        }
        if (system) {
            parts.add("SELECT * FROM (SELECT 'join' AS kind, id, joined_at AS at, player_uuid, NULL AS text FROM sessions"
                    + " WHERE joined_at BETWEEN ? AND ?" + only(player) + " ORDER BY joined_at DESC LIMIT " + (LINES + 1) + ")");
            bind(values, from, to, player);
            parts.add("SELECT * FROM (SELECT 'leave' AS kind, id, left_at AS at, player_uuid, leave_reason AS text FROM sessions"
                    + " WHERE left_at BETWEEN ? AND ?" + only(player) + " ORDER BY left_at DESC LIMIT " + (LINES + 1) + ")");
            bind(values, from, to, player);
        }
        JsonObject json = new JsonObject();
        if (parts.isEmpty()) {
            json.add("rows", new JsonArray());
            json.addProperty("more", false);
            return json;
        }
        JsonArray rows = list(connection,
                "SELECT l.kind, l.id, l.at, l.player_uuid, l.text, p.name FROM (" + String.join(" UNION ALL ", parts)
                        + ") l LEFT JOIN players p ON p.uuid = l.player_uuid ORDER BY l.at DESC, l.id DESC LIMIT " + (LINES + 1),
                (row, line) -> {
                    line.addProperty("kind", row.getString("kind"));
                    line.addProperty("id", row.getLong("id"));
                    line.addProperty("at", row.getLong("at"));
                    line.addProperty("player", row.getString("player_uuid"));
                    line.addProperty("name", row.getString("name"));
                    line.addProperty("text", row.getString("text"));
                }, values.toArray());
        return newestLast(rows, LINES);
    }

    private static String only(String player) {
        return player == null ? "" : " AND player_uuid = ?";
    }

    private static void bind(List<Object> values, long from, long to, String player) {
        values.add(from);
        values.add(to);
        if (player != null) {
            values.add(player);
        }
    }

    private static JsonObject newestLast(JsonArray rows, int most) {
        JsonObject json = new JsonObject();
        JsonArray turned = new JsonArray();
        for (int i = Math.min(rows.size(), most) - 1; i >= 0; i--) {
            turned.add(rows.get(i));
        }
        json.add("rows", turned);
        json.addProperty("more", rows.size() > most);
        return json;
    }

    static JsonArray audit(Connection connection) throws SQLException {
        return list(
                connection,
                "SELECT a.id, a.at, p.name, a.action, a.target, q.name AS about, a.ok,"
                        + " a.ip_hash IS NOT NULL AS web FROM audit_log a"
                        + " LEFT JOIN players p ON p.uuid = a.actor_uuid LEFT JOIN players q ON q.uuid = a.target ORDER BY a.at DESC, a.id DESC LIMIT 1000",
                (row, json) -> {
                    json.addProperty("id", row.getLong("id"));
                    json.addProperty("at", row.getLong("at"));
                    json.addProperty("actor", row.getString("name"));
                    json.addProperty("action", row.getString("action"));
                    json.addProperty("target", row.getString("target"));
                    json.addProperty("about", row.getString("about"));
                    json.addProperty("ok", row.getBoolean("ok"));
                    json.addProperty("web", row.getBoolean("web"));
                });
    }

    // ---- Protokoll -----------------------------------------------------------------------------------

    static JsonObject search(Connection connection, LogQuery query, int offset, int size) throws SQLException {
        LogQuery.Page page = query.run(connection, offset, size);
        JsonObject json = new JsonObject();
        json.add("rows", rows(page.rows()));
        json.addProperty("more", page.more());
        return json;
    }

    private static JsonArray rows(List<Row> rows) {
        JsonArray list = new JsonArray();
        for (Row row : rows) {
            JsonObject json = new JsonObject();
            json.addProperty("table", row.table());
            json.addProperty("id", row.id());
            json.addProperty("at", row.at());
            json.addProperty("action", row.action());
            json.addProperty("player", row.player());
            json.addProperty("source", row.source());
            if (row.spot() != null) {
                json.addProperty("world", row.spot().world());
                json.addProperty("x", row.spot().x());
                json.addProperty("y", row.spot().y());
                json.addProperty("z", row.spot().z());
            }
            json.addProperty("before", row.before());
            json.addProperty("after", row.after());
            json.addProperty("item", row.item());
            json.addProperty("amount", row.amount());
            json.addProperty("text", row.text());
            json.addProperty("undone", row.undone());
            list.add(json);
        }
        return list;
    }

    // ---- Zurücksetzen --------------------------------------------------------------------------------

    /** Die Zeilen, die ein Zurücksetzen träfe, und wie viele es insgesamt sind. */
    static JsonObject preview(Connection connection, LogQuery query, int most) throws SQLException {
        JsonObject json = new JsonObject();
        long total = 0;
        Set<String> chunks = new HashSet<>();
        for (char table : new char[] {'b', 'c', 'e'}) {
            Selection selection = query.select(table);
            if (selection == null) {
                continue;
            }
            String name = table == 'b' ? "block_log" : table == 'c' ? "container_log" : "entity_log";
            try (PreparedStatement statement = connection.prepareStatement(
                    "SELECT world_id, x >> 4, z >> 4, COUNT(*) FROM " + name + " WHERE undone = 0 AND id IN ("
                            + selection.sql() + ") GROUP BY 1, 2, 3")) {
                for (int i = 0; i < selection.values().size(); i++) {
                    statement.setObject(i + 1, selection.values().get(i));
                }
                try (ResultSet row = statement.executeQuery()) {
                    while (row.next()) {
                        chunks.add(row.getInt(1) + "," + row.getInt(2) + "," + row.getInt(3));
                        total += row.getLong(4);
                    }
                }
            }
        }
        // Zurückgesetztes steht noch in der Suche, darum seitenweise, bis genug gültige Zeilen da sind.
        List<Row> rows = new ArrayList<>();
        for (int page = 0; page < 5 && rows.size() < Math.min(most, total); page++) {
            LogQuery.Page found = query.run(connection, page * most, most);
            found.rows().stream().filter(row -> !row.undone()).limit(most - rows.size()).forEach(rows::add);
            if (!found.more()) {
                break;
            }
        }
        json.add("rows", rows(rows));
        json.addProperty("total", total);
        json.addProperty("chunks", chunks.size());
        return json;
    }

    static JsonArray rollbacks(Connection connection) throws SQLException {
        return list(
                connection,
                "SELECT r.id, p.name, r.query, r.blocks, r.items, r.entities, r.reverted FROM rollbacks r"
                        + " LEFT JOIN players p ON p.uuid = r.actor_uuid ORDER BY r.id DESC LIMIT 20",
                (row, json) -> {
                    json.addProperty("at", row.getLong("id"));
                    json.addProperty("actor", row.getString("name"));
                    json.addProperty("query", row.getString("query"));
                    json.addProperty("blocks", row.getInt("blocks"));
                    json.addProperty("items", row.getInt("items"));
                    json.addProperty("entities", row.getInt("entities"));
                    json.addProperty("reverted", row.getBoolean("reverted"));
                });
    }

    // ---- Karte ---------------------------------------------------------------------------------------

    /**
     * Wege, Truhen und Schauplätze einer Welt in einem Zeitraum. Von den Wegen bleibt ein Punkt alle
     * zwei Blöcke, das reicht für eine Karte.
     */
    static JsonObject map(Connection connection, String world, long from, long to) throws SQLException {
        JsonObject json = new JsonObject();
        JsonObject tracks = new JsonObject();
        int blocks = 0;
        int points = 0;
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT player_uuid, minute_at, world, payload FROM position_blocks WHERE minute_at BETWEEN ? AND ?"
                        + " ORDER BY minute_at LIMIT " + (TRACK_BLOCKS + 1))) {
            // Ein Block beginnt bis zu einer Minute vor dem Zeitraum.
            statement.setLong(1, from - 60_000);
            statement.setLong(2, to);
            try (ResultSet row = statement.executeQuery()) {
                while (row.next() && ++blocks <= TRACK_BLOCKS && points < TRACK_POINTS) {
                    JsonArray track = tracks.getAsJsonArray(row.getString(1));
                    if (track == null) {
                        track = new JsonArray();
                    }
                    int before = track.size();
                    thin(Track.read(row.getLong(2), row.getString(3), row.getBytes(4)), world, from, to, track);
                    points += track.size() - before;
                    if (!track.isEmpty()) {
                        tracks.add(row.getString(1), track);
                    }
                }
            }
        }
        leaves(connection, from, to, tracks);
        json.add("tracks", tracks);
        json.addProperty("more", blocks > TRACK_BLOCKS || points >= TRACK_POINTS);
        json.add("containers", list(
                connection,
                "SELECT l.x, l.y, l.z, t.word AS type, COUNT(*) AS n, SUM(l.action = 2) AS takes, SUM(l.action = 3) AS puts,"
                        + " MAX(l.at) AS last, GROUP_CONCAT(DISTINCT p.name) AS names FROM container_log l"
                        + " JOIN log_words t ON t.id = l.type_id LEFT JOIN log_actors a ON a.id = l.actor_id"
                        + " LEFT JOIN players p ON p.uuid = a.uuid WHERE l.at BETWEEN ? AND ?"
                        + " AND l.world_id = (SELECT id FROM log_words WHERE word = ?)"
                        + " GROUP BY l.x, l.y, l.z ORDER BY last DESC LIMIT 500",
                (row, spot) -> {
                    spot(row, spot);
                    spot.addProperty("type", row.getString("type"));
                    spot.addProperty("takes", row.getInt("takes"));
                    spot.addProperty("puts", row.getInt("puts"));
                }, from, to, world));
        // Umbauten nach Feldern von 8 mal 8 Blöcken: Wo viel geschah, steht ein Punkt. Laubfall und
        // Waldbrände ohne Verursacher würden die Karte füllen und bleiben draußen, Explosionen nicht.
        json.add("places", list(
                connection,
                "SELECT CAST(AVG(l.x) AS INTEGER) AS x, CAST(AVG(l.y) AS INTEGER) AS y, CAST(AVG(l.z) AS INTEGER) AS z,"
                        + " COUNT(*) AS n, SUM(l.action = 4) AS blown, SUM(l.action = 1) AS broken, SUM(l.action = 2) AS placed,"
                        + " MAX(l.at) AS last, GROUP_CONCAT(DISTINCT p.name) AS names FROM block_log l"
                        + " LEFT JOIN log_actors a ON a.id = l.actor_id LEFT JOIN players p ON p.uuid = a.uuid"
                        + " WHERE l.at BETWEEN ? AND ? AND l.action <> 3 AND (l.actor_id IS NOT NULL OR l.action = 4)"
                        + " AND l.world_id = (SELECT id FROM log_words WHERE word = ?)"
                        + " GROUP BY l.x >> 3, l.z >> 3 ORDER BY n DESC LIMIT 500",
                (row, spot) -> {
                    spot(row, spot);
                    spot.addProperty("blown", row.getInt("blown"));
                    spot.addProperty("broken", row.getInt("broken"));
                    spot.addProperty("placed", row.getInt("placed"));
                }, from, to, world));
        json.add("kills", list(
                connection,
                "SELECT l.x, l.y, l.z, t.word AS type, l.name AS victim, 1 AS n, l.at AS last, p.name AS names FROM entity_log l"
                        + " JOIN log_words t ON t.id = l.type_id LEFT JOIN log_actors a ON a.id = l.actor_id"
                        + " LEFT JOIN players p ON p.uuid = a.uuid WHERE l.at BETWEEN ? AND ? AND l.action = 1"
                        + " AND l.world_id = (SELECT id FROM log_words WHERE word = ?) ORDER BY l.at DESC LIMIT 300",
                (row, spot) -> {
                    spot(row, spot);
                    spot.addProperty("type", row.getString("type"));
                    spot.addProperty("victim", row.getString("victim"));
                }, from, to, world));
        return json;
    }

    private static void spot(ResultSet row, JsonObject json) throws SQLException {
        json.addProperty("x", row.getInt("x"));
        json.addProperty("y", row.getInt("y"));
        json.addProperty("z", row.getInt("z"));
        json.addProperty("count", row.getInt("n"));
        json.addProperty("last", row.getLong("last"));
        json.addProperty("names", row.getString("names"));
    }

    /** Wer ging, steht bis dahin an seinem letzten Ort und fehlt danach. Sonst glitte er bis zum nächsten Beitritt weiter. */
    private static void leaves(Connection connection, long from, long to, JsonObject tracks) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT player_uuid, left_at FROM sessions WHERE left_at BETWEEN ? AND ? ORDER BY left_at DESC")) {
            statement.setLong(1, from);
            statement.setLong(2, to);
            try (ResultSet row = statement.executeQuery()) {
                while (row.next()) {
                    JsonArray track = tracks.getAsJsonArray(row.getString(1));
                    if (track == null) {
                        continue;
                    }
                    long left = row.getLong(2);
                    // Rückwärts: Die letzte Abreise zuerst, davor stimmen die Stellen dann noch.
                    int i = track.size();
                    while (i > 0 && (track.get(i - 1).isJsonNull() || time(track, i - 1) > left)) {
                        i--;
                    }
                    if (i == 0 || i < track.size() && track.get(i).isJsonNull()) {
                        continue; // Vor dem Zeitraum oder schon in einer anderen Welt.
                    }
                    JsonArray last = track.get(i - 1).getAsJsonArray().deepCopy();
                    last.set(0, new JsonPrimitive(left));
                    if (last.size() > 4) {
                        last.remove(4);
                    }
                    track.asList().add(i, JsonNull.INSTANCE);
                    track.asList().add(i, last);
                }
            }
        }
    }

    private static long time(JsonArray track, int i) {
        return track.get(i).getAsJsonArray().get(0).getAsLong();
    }

    /**
     * Hängt {@code [Zeit, x, y, z]} an, nach einem Teleport mit einer 1 am Ende; {@code null} trennt,
     * wenn die Person die Welt verließ.
     */
    private static void thin(List<Track.Point> points, String world, long from, long to, JsonArray track) {
        Track.Point last = null;
        for (int i = 0; i < points.size(); i++) {
            Track.Point point = points.get(i);
            if (point.at() < from || point.at() > to) {
                continue;
            }
            if (!point.world().equals(world)) {
                if (!track.isEmpty() && !track.get(track.size() - 1).isJsonNull()) {
                    track.add(JsonNull.INSTANCE);
                }
                last = null;
                continue;
            }
            boolean moved = last == null || Math.abs(point.x() - last.x()) + Math.abs(point.z() - last.z()) >= 2
                    || Math.abs(point.y() - last.y()) >= 3;
            if (moved || point.jumped() || i == points.size() - 1) {
                JsonArray at = new JsonArray(5);
                at.add(point.at());
                at.add(Math.round(point.x() * 10) / 10.0);
                at.add(Math.round(point.y() * 10) / 10.0);
                at.add(Math.round(point.z() * 10) / 10.0);
                if (point.jumped()) {
                    at.add(1);
                }
                track.add(at);
                last = point;
            }
        }
    }

    // ---- Inventare -----------------------------------------------------------------------------------

    static JsonArray moments(Connection connection, UUID player) throws SQLException {
        return list(
                connection,
                "SELECT id, at, kind, note, contents FROM inventory_snapshots WHERE player_uuid = ? AND data IS NOT NULL"
                        + " ORDER BY at DESC LIMIT 300",
                (row, json) -> {
                    json.addProperty("id", row.getLong("id"));
                    json.addProperty("at", row.getLong("at"));
                    json.addProperty("kind", row.getString("kind"));
                    json.addProperty("note", row.getString("note"));
                    json.addProperty("stacks", JsonParser.parseString(row.getString("contents")).getAsJsonArray().size());
                }, player);
    }

    /** Die gepackten Items einer Momentaufnahme, {@code null} wenn sie der Person nicht gehört. */
    static byte[] snapshot(Connection connection, UUID player, long id) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT data FROM inventory_snapshots WHERE id = ? AND player_uuid = ?")) {
            statement.setLong(1, id);
            statement.setString(2, player.toString());
            try (ResultSet row = statement.executeQuery()) {
                return row.next() ? row.getBytes(1) : null;
            }
        }
    }

    /** Wie groß das Protokoll ist, für die Seite "Aufzeichnung". */
    static JsonObject size(Connection connection) throws SQLException {
        JsonObject json = new JsonObject();
        for (String[] table : new String[][] {
                {"blocks", "block_log"}, {"containers", "container_log"}, {"entities", "entity_log"},
                {"chat", "chat_messages"}, {"commands", "commands"}, {"minutes", "position_blocks"},
                {"inventories", "inventory_snapshots"}}) {
            try (PreparedStatement statement = connection.prepareStatement(
                            // Zeilen zählen dauert bei Millionen zu lange, die höchste Nummer steht im Index.
                            table[0].equals("minutes")
                                    ? "SELECT COUNT(*) FROM position_blocks"
                                    : "SELECT COALESCE(MAX(id) - MIN(id) + 1, 0) FROM " + table[1]);
                    ResultSet row = statement.executeQuery()) {
                json.addProperty(table[0], row.next() ? row.getLong(1) : 0);
            }
        }
        return json;
    }
}
