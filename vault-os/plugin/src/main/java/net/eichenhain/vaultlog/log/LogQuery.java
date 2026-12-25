package net.eichenhain.vaultlog.log;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Eine Suche im Protokoll. Alle Tabellen liefern dieselben Spalten, damit Blöcke, Truhen, Chat
 * und Beitritte in einer Liste nach Zeit stehen können. Jede Tabelle wird für sich über ihren
 * Zeit-Index gelesen und liefert höchstens so viele Zeilen, wie die Seite braucht. (Opus 5.6)
 *
 * @param kinds was gesucht wird
 * @param players Spielernamen, leer für alle; {@link #ANYONE} heißt „irgendeine Person, nicht die Natur“
 * @param sources Auslöser ohne Person wie {@code tnt} oder {@code creeper}, leer für alle
 * @param materials Blöcke oder Items als Schlüssel, leer für alle
 * @param without Blöcke, Items, Auslöser oder Namen, die fehlen sollen
 * @param area Gebiet, {@code null} für überall
 * @param fromAt Beginn in Epoch-Millisekunden, einschließlich
 * @param toAt Ende in Epoch-Millisekunden, einschließlich
 */
public record LogQuery(
        Set<Kind> kinds, List<String> players, List<String> sources, List<String> materials, List<String> without,
        Area area, long fromAt, long toAt) {

    /** Steht statt eines Namens in {@code u:*} und lässt Waldbrände, Laubfall und Ähnliches weg. */
    public static final String ANYONE = "*";

    /** Womit sich eingrenzen lässt, was passiert ist. */
    public enum Kind {
        BREAK, PLACE, STATE, EXPLOSION, OPEN, TAKE, PUT, SPILL, KILL, ENTITY, CHAT, COMMAND, SESSION;

        public static final Set<Kind> BLOCKS = EnumSet.of(BREAK, PLACE, STATE, EXPLOSION);
        public static final Set<Kind> CONTAINERS = EnumSet.of(OPEN, TAKE, PUT, SPILL);
        public static final Set<Kind> ENTITIES = EnumSet.of(KILL, ENTITY);
    }

    /** Ein Kasten in einer Welt, Grenzen eingeschlossen. */
    public record Area(String world, int minX, int minY, int minZ, int maxX, int maxY, int maxZ) {

        public static Area around(Spot spot, int radius) {
            return new Area(
                    spot.world(), spot.x() - radius, spot.y() - radius, spot.z() - radius,
                    spot.x() + radius, spot.y() + radius, spot.z() + radius);
        }

        public static Area of(Spot a, Spot b) {
            return new Area(
                    a.world(), Math.min(a.x(), b.x()), Math.min(a.y(), b.y()), Math.min(a.z(), b.z()),
                    Math.max(a.x(), b.x()), Math.max(a.y(), b.y()), Math.max(a.z(), b.z()));
        }
    }

    /**
     * Ein Treffer.
     *
     * @param table {@code b} Block, {@code c} Behälter, {@code e} Wesen, {@code t} Chat,
     *     {@code k} Befehl, {@code s} Sitzung
     * @param action Zahl aus der Spalte {@code action}
     * @param player Name oder {@code null}
     * @param source Auslöser
     * @param before Block vorher, Wesen, Behälter oder {@code null}
     * @param after Block nachher oder {@code null}
     * @param text Chat, Befehl, Name des Wesens oder Grund des Verlassens
     */
    public record Row(
            char table, long id, long at, int action, String player, String source, Spot spot, String before,
            String after, String item, int amount, String text, boolean undone) {}

    /** Eine Seite. {@code more} sagt, ob danach noch etwas kommt. */
    public record Page(List<Row> rows, boolean more) {}

    public Page run(Connection connection, int offset, int size) throws SQLException {
        List<String> parts = new ArrayList<>();
        List<Object> values = new ArrayList<>();
        int reach = offset + size + 1;
        if (kinds.stream().anyMatch(Kind.BLOCKS::contains)) {
            blocks(parts, values, reach);
        }
        if (kinds.stream().anyMatch(Kind.CONTAINERS::contains)) {
            containers(parts, values, reach);
        }
        if (kinds.stream().anyMatch(Kind.ENTITIES::contains)) {
            entities(parts, values, reach);
        }
        // Chat, Befehle und Sitzungen haben keinen Block und kein Item.
        if (materials.isEmpty() && sources.isEmpty()) {
            if (area == null && kinds.contains(Kind.CHAT)) {
                talk(parts, values, reach, 't', "chat_messages", "text");
            }
            if (area == null && kinds.contains(Kind.COMMAND)) {
                talk(parts, values, reach, 'k', "commands", "command_line");
            }
            if (kinds.contains(Kind.SESSION)) {
                sessions(parts, values, reach);
            }
        }
        if (parts.isEmpty()) {
            return new Page(List.of(), false);
        }
        String sql = "SELECT * FROM (" + String.join(" UNION ALL ", parts) + ") ORDER BY at DESC, id DESC LIMIT "
                + (size + 1) + " OFFSET " + offset;
        List<Row> rows = new ArrayList<>();
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < values.size(); i++) {
                statement.setObject(i + 1, values.get(i));
            }
            try (ResultSet row = statement.executeQuery()) {
                while (row.next()) {
                    String world = row.getString("world");
                    rows.add(new Row(
                            row.getString("kind").charAt(0), row.getLong("id"), row.getLong("at"), row.getInt("action"),
                            row.getString("player"), row.getString("source"),
                            world == null ? null : new Spot(world, row.getInt("x"), row.getInt("y"), row.getInt("z")),
                            row.getString("before"), row.getString("after"), row.getString("item"),
                            row.getInt("amount"), row.getString("text"), row.getInt("undone") != 0));
                }
            }
        }
        boolean more = rows.size() > size;
        return new Page(more ? List.copyOf(rows.subList(0, size)) : List.copyOf(rows), more);
    }

    /** Ist weder ein Gebiet noch ein bestimmter Verursacher genannt, also der ganze Server gemeint? */
    public boolean everywhere() {
        return area == null && sources.isEmpty() && (players.isEmpty() || players.contains(ANYONE));
    }

    /** Dieselbe Suche mit einem anderen Ende. */
    public LogQuery until(long at) {
        return new LogQuery(kinds, players, sources, materials, without, area, fromAt, at);
    }

    /** Eine Auswahl von Zeilen einer Tabelle als Unterabfrage {@code SELECT id …}. */
    public record Selection(String sql, List<Object> values) {}

    /**
     * Alle passenden Zeilen einer Tabelle, ohne Seiten.
     *
     * @param table {@code b}, {@code c} oder {@code e} wie in {@link Row#table}
     * @return {@code null}, wenn die Suche diese Tabelle ausschließt
     */
    public Selection select(char table) {
        List<String> parts = new ArrayList<>();
        List<Object> values = new ArrayList<>();
        Set<Kind> wanted = switch (table) {
            case 'b' -> Kind.BLOCKS;
            case 'c' -> Kind.CONTAINERS;
            default -> Kind.ENTITIES;
        };
        if (kinds.stream().noneMatch(wanted::contains)) {
            return null;
        }
        switch (table) {
            case 'b' -> blocks(parts, values, -1);
            case 'c' -> containers(parts, values, -1);
            default -> entities(parts, values, -1);
        }
        return new Selection("SELECT id FROM (" + parts.getFirst() + ")", values);
    }

    private void blocks(List<String> parts, List<Object> values, int reach) {
        StringBuilder sql = new StringBuilder(
                "SELECT 'b' AS kind, l.id, l.at, l.action, p.name AS player, s.word AS source, w.word AS world, l.x,"
                        + " l.y, l.z, b.word AS before, a.word AS after, NULL AS item, 0 AS amount, NULL AS text, l.undone"
                        + " FROM block_log l JOIN log_words w ON w.id = l.world_id JOIN log_words b ON b.id = l.before_id"
                        + " JOIN log_words a ON a.id = l.after_id" + PEOPLE + " WHERE l.at BETWEEN ? AND ?");
        values.add(fromAt);
        values.add(toAt);
        actions(sql, values, 1, Kind.BREAK, Kind.PLACE, Kind.STATE, Kind.EXPLOSION);
        who(sql, values);
        where(sql, values);
        if (!materials.isEmpty()) {
            String ids = wordsLike(values, materials);
            sql.append(" AND (l.before_id IN (").append(ids).append(") OR l.after_id IN (")
                    .append(wordsLike(values, materials)).append("))");
        }
        if (!without.isEmpty()) {
            // Fehlen soll, was gesetzt oder abgebaut wurde; Luft auf der anderen Seite zählt nicht.
            sql.append(" AND l.before_id NOT IN (").append(wordsLike(values, without)).append(") AND l.after_id NOT IN (")
                    .append(wordsLike(values, without)).append(")");
        }
        close(parts, sql, reach);
    }

    private void containers(List<String> parts, List<Object> values, int reach) {
        StringBuilder sql = new StringBuilder(
                "SELECT 'c' AS kind, l.id, l.at, l.action, p.name AS player, s.word AS source, w.word AS world, l.x,"
                        + " l.y, l.z, t.word AS before, NULL AS after, i.material AS item, l.amount, NULL AS text, l.undone"
                        + " FROM container_log l JOIN log_words w ON w.id = l.world_id JOIN log_words t ON t.id = l.type_id"
                        + PEOPLE + " LEFT JOIN log_items i ON i.id = l.item_id WHERE l.at BETWEEN ? AND ?");
        values.add(fromAt);
        values.add(toAt);
        actions(sql, values, 1, Kind.OPEN, Kind.TAKE, Kind.PUT, Kind.SPILL);
        who(sql, values);
        where(sql, values);
        items(sql, values, "t.word");
        close(parts, sql, reach);
    }

    private void entities(List<String> parts, List<Object> values, int reach) {
        StringBuilder sql = new StringBuilder(
                "SELECT 'e' AS kind, l.id, l.at, l.action, p.name AS player, s.word AS source, w.word AS world, l.x,"
                        + " l.y, l.z, t.word AS before, NULL AS after, i.material AS item, 1 AS amount, l.name AS text,"
                        + " l.undone FROM entity_log l JOIN log_words w ON w.id = l.world_id"
                        + " JOIN log_words t ON t.id = l.type_id" + PEOPLE
                        + " LEFT JOIN log_items i ON i.id = l.item_id WHERE l.at BETWEEN ? AND ?");
        values.add(fromAt);
        values.add(toAt);
        if (!kinds.contains(Kind.KILL)) {
            sql.append(" AND l.action <> 1");
        } else if (!kinds.contains(Kind.ENTITY)) {
            sql.append(" AND l.action = 1");
        }
        who(sql, values);
        where(sql, values);
        items(sql, values, "t.word");
        close(parts, sql, reach);
    }

    private void talk(List<String> parts, List<Object> values, int reach, char kind, String table, String column) {
        StringBuilder sql = new StringBuilder("SELECT '" + kind + "' AS kind, l.id, l.at, 0 AS action, p.name AS player,"
                + " NULL AS source, NULL AS world, 0 AS x, 0 AS y, 0 AS z, NULL AS before, NULL AS after, NULL AS item,"
                + " 0 AS amount, l." + column + " AS text, 0 AS undone FROM " + table
                + " l LEFT JOIN players p ON p.uuid = l.player_uuid WHERE l.at BETWEEN ? AND ?");
        values.add(fromAt);
        values.add(toAt);
        names(sql, values, "l.player_uuid");
        close(parts, sql, reach);
    }

    private void sessions(List<String> parts, List<Object> values, int reach) {
        for (int action = 1; action <= 2; action++) {
            int before = values.size();
            String time = action == 1 ? "l.joined_at" : "l.left_at";
            StringBuilder sql = new StringBuilder("SELECT 's' AS kind, l.id, " + time + " AS at, " + action
                    + " AS action, p.name AS player, NULL AS source, "
                    + (action == 1
                            ? "l.world AS world, CAST(floor(l.spawn_x) AS INTEGER) AS x,"
                                    + " CAST(floor(l.spawn_y) AS INTEGER) AS y, CAST(floor(l.spawn_z) AS INTEGER) AS z"
                            : "NULL AS world, 0 AS x, 0 AS y, 0 AS z")
                    + ", NULL AS before, NULL AS after, NULL AS item, 0 AS amount, "
                    + (action == 1 ? "l.client_version" : "l.leave_reason") + " AS text, 0 AS undone"
                    + " FROM sessions l JOIN players p ON p.uuid = l.player_uuid WHERE " + time + " BETWEEN ? AND ?");
            values.add(fromAt);
            values.add(toAt);
            names(sql, values, "l.player_uuid");
            if (area != null) {
                if (action == 2) {
                    values.subList(before, values.size()).clear();
                    continue; // Wo jemand ging, steht in der Bewegungsspur, nicht hier.
                }
                sql.append(" AND l.world = ? AND l.spawn_x >= ? AND l.spawn_x < ? AND l.spawn_y >= ? AND l.spawn_y < ?"
                        + " AND l.spawn_z >= ? AND l.spawn_z < ?");
                values.addAll(List.of(
                        area.world(), area.minX(), area.maxX() + 1, area.minY(), area.maxY() + 1, area.minZ(),
                        area.maxZ() + 1));
            }
            close(parts, sql, reach);
        }
    }

    private static final String PEOPLE = " JOIN log_words s ON s.id = l.source_id"
            + " LEFT JOIN log_actors r ON r.id = l.actor_id LEFT JOIN players p ON p.uuid = r.uuid";

    private void actions(StringBuilder sql, List<Object> values, int first, Kind... order) {
        List<String> wanted = new ArrayList<>();
        for (int i = 0; i < order.length; i++) {
            if (kinds.contains(order[i])) {
                wanted.add(String.valueOf(first + i));
            }
        }
        if (wanted.size() < order.length) {
            sql.append(" AND l.action IN (").append(String.join(",", wanted)).append(")");
        }
    }

    private void who(StringBuilder sql, List<Object> values) {
        if (players.contains(ANYONE)) {
            sql.append(" AND l.actor_id IS NOT NULL");
        } else if (!players.isEmpty()) {
            sql.append(" AND l.actor_id IN (SELECT r2.id FROM log_actors r2 JOIN players p2 ON p2.uuid = r2.uuid"
                    + " WHERE p2.name COLLATE NOCASE IN (").append(marks(players.size())).append("))");
            values.addAll(players);
        }
        if (!sources.isEmpty()) {
            sql.append(" AND l.source_id IN (SELECT id FROM log_words WHERE word IN (").append(marks(sources.size()))
                    .append("))");
            values.addAll(sources);
        }
        if (!without.isEmpty()) {
            sql.append(" AND s.word NOT IN (").append(marks(without.size()))
                    .append(") AND COALESCE(p.name, '') COLLATE NOCASE NOT IN (").append(marks(without.size())).append(")");
            values.addAll(without);
            values.addAll(without);
        }
    }

    private void names(StringBuilder sql, List<Object> values, String column) {
        if (!players.isEmpty() && !players.contains(ANYONE)) {
            sql.append(" AND ").append(column).append(" IN (SELECT uuid FROM players WHERE name COLLATE NOCASE IN (")
                    .append(marks(players.size())).append("))");
            values.addAll(players);
        }
    }

    private void where(StringBuilder sql, List<Object> values) {
        if (area == null) {
            return;
        }
        sql.append(" AND l.world_id = (SELECT id FROM log_words WHERE word = ?) AND l.x BETWEEN ? AND ?"
                + " AND l.z BETWEEN ? AND ? AND l.y BETWEEN ? AND ?");
        values.addAll(List.of(
                area.world(), area.minX(), area.maxX(), area.minZ(), area.maxZ(), area.minY(), area.maxY()));
    }

    private void items(StringBuilder sql, List<Object> values, String type) {
        if (!materials.isEmpty()) {
            sql.append(" AND (").append(type).append(" IN (").append(marks(materials.size())).append(") OR l.item_id IN")
                    .append(" (SELECT id FROM log_items WHERE material IN (").append(marks(materials.size()))
                    .append(")))");
            values.addAll(materials);
            values.addAll(materials);
        }
        if (!without.isEmpty()) {
            sql.append(" AND COALESCE(i.material, '') NOT IN (").append(marks(without.size())).append(") AND ")
                    .append(type).append(" NOT IN (").append(marks(without.size())).append(")");
            values.addAll(without);
            values.addAll(without);
        }
    }

    /** Alle Zustände eines Blocks: {@code oak_log} findet auch {@code oak_log[axis=x]}. */
    private static String wordsLike(List<Object> values, List<String> materials) {
        List<String> tests = new ArrayList<>();
        for (String material : materials) {
            tests.add("word = ? OR (word >= ? AND word < ?)");
            values.add(material);
            values.add(material + "[");
            values.add(material + "\\"); // Das Zeichen gleich nach der Klammer.
        }
        return "SELECT id FROM log_words WHERE " + String.join(" OR ", tests);
    }

    private static String marks(int count) {
        return String.join(",", java.util.Collections.nCopies(count, "?"));
    }

    private static void close(List<String> parts, StringBuilder sql, int reach) {
        if (reach < 0) {
            parts.add(sql.toString());
            return;
        }
        parts.add("SELECT * FROM (" + sql + " ORDER BY 3 DESC, 2 DESC LIMIT " + reach + ")");
    }

    /** Kurztext für das Audit-Log, in der Schreibweise der Suche: {@code u:Alex a:break,place}. */
    public String describe() {
        List<String> parts = new ArrayList<>();
        List<String> who = new ArrayList<>(players);
        sources.forEach(source -> who.add("#" + source));
        add(parts, "u:", who);
        if (kinds.size() < Kind.values().length) {
            add(parts, "a:", kinds.stream().map(kind -> kind.name().toLowerCase(Locale.ROOT)).toList());
        }
        add(parts, "i:", materials);
        add(parts, "e:", without);
        if (area != null) {
            String from = area.minX() + "/" + area.minY() + "/" + area.minZ();
            String to = area.maxX() + "/" + area.maxY() + "/" + area.maxZ();
            parts.add(area.world() + " " + (from.equals(to) ? from : from + " bis " + to));
        }
        return parts.isEmpty() ? "*" : String.join(" ", parts);
    }

    private static void add(List<String> parts, String key, List<String> values) {
        if (!values.isEmpty()) {
            parts.add(key + String.join(",", values));
        }
    }
}
