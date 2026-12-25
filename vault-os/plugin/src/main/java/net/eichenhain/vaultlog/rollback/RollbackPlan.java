package net.eichenhain.vaultlog.rollback;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Selection;
import net.eichenhain.vaultlog.log.Spot;

/**
 * Was beim Zurücksetzen zu tun ist, ausgerechnet aus dem Protokoll und ohne die Welt anzufassen.
 * Je Block zählt nur der Zustand vor der ältesten passenden Änderung. Hat danach jemand anderes
 * an derselben Stelle weitergebaut, bleibt sie stehen. (Opus 5.6)
 *
 * @param back {@code true} zum Zurücksetzen, {@code false} um es wieder rückgängig zu machen
 * @param blocks ein Eintrag je Stelle
 * @param items Entnahmen und Einlagen in der Reihenfolge, in der sie rückwärts laufen
 * @param entities Wesen in derselben Reihenfolge
 * @param kept Stellen, an denen andere später gebaut haben
 */
public record RollbackPlan(
        boolean back, List<BlockStep> blocks, List<ItemStep> items, List<EntityStep> entities, int kept) {

    /** Mehr Zeilen auf einmal wären ein Backup, kein Zurücksetzen. */
    public static final int MAX_ROWS = 1_000_000;

    /**
     * @param target Zustand als Text wie im Protokoll
     * @param tile Inhalt, Schildtext oder Muster, sonst {@code null}
     * @param rows Nummern aller Zeilen, die damit erledigt sind
     * @param swapped {@code false}, wenn nur derselbe Block seinen Zustand wechselte (Tür, Truhenform)
     * @param fire {@code true}, wenn Feuer beteiligt war
     * @param expect was dort jetzt stehen muss, sonst bleibt die Stelle; {@code null} für egal
     */
    public record BlockStep(
            Spot spot, String target, byte[] tile, long[] rows, boolean swapped, boolean fire, String expect) {}

    /** Was mit einer Zeile aus {@code container_log} geschieht. */
    public enum ItemMove {
        /** Hineinlegen. */
        ADD,
        /** Herausnehmen. */
        REMOVE,
        /** Lag auf dem Boden und kommt mit dem Behälter zurück. */
        PICK_UP,
        /** Steckt schon im wiederhergestellten Inhalt. */
        NOTHING
    }

    public record ItemStep(long row, Spot spot, ItemMove move, int slot, byte[] item, int amount) {}

    /** @param action Zahl aus {@code entity_log.action} */
    public record EntityStep(
            long row, Spot spot, int action, String type, UUID entity, byte[] data, byte[] item) {}

    /** Zu viele Zeilen für einen Durchgang. */
    public static final class TooMuch extends SQLException {
        private static final long serialVersionUID = 1L;
    }

    public boolean isEmpty() {
        return blocks.isEmpty() && items.isEmpty() && entities.isEmpty();
    }

    /** Summe der Items, die in Behälter zurückkehren oder verschwinden. */
    public int moved() {
        return items.stream()
                .filter(step -> step.move() == ItemMove.ADD || step.move() == ItemMove.REMOVE)
                .mapToInt(ItemStep::amount).sum();
    }

    /**
     * Setzt zurück, was zu einer Suche passt.
     *
     * @param force auch Stellen, an denen später jemand anderes gebaut hat
     */
    public static RollbackPlan rollback(Connection connection, LogQuery query, boolean force) throws SQLException {
        return new Builder(connection, query, true, force, "l.undone = 0")
                .build(query.select('b'), query.select('c'), query.select('e'));
    }

    /** Stellt wieder her, was zu einer Suche passt und schon zurückgesetzt wurde. */
    public static RollbackPlan restore(Connection connection, LogQuery query, boolean force) throws SQLException {
        return new Builder(connection, query, false, force, "l.undone <> 0")
                .build(query.select('b'), query.select('c'), query.select('e'));
    }

    /** Macht genau ein Zurücksetzen ungeschehen. */
    public static RollbackPlan undo(Connection connection, long rollback) throws SQLException {
        // "undone <> 0" steht dabei, damit SQLite den kleinen Index benutzt.
        return new Builder(connection, null, false, false, "l.undone <> 0 AND l.undone = " + rollback)
                .build(all("block_log", rollback), all("container_log", rollback), all("entity_log", rollback));
    }

    private static Selection all(String table, long rollback) {
        return new Selection(
                "SELECT id FROM " + table + " WHERE undone <> 0 AND undone = " + rollback, List.of());
    }

    /** Alles über eine Stelle, während die Zeilen gelesen werden. */
    private static final class Place {
        final List<Long> rows = new ArrayList<>();
        long world;
        String target;
        Long tile;
        /** Älteste und neueste passende Zeile. */
        long oldest = Long.MAX_VALUE;
        long newest;
        long oldestAt = Long.MAX_VALUE;
        long newestAt;
        /** Was vor dem Zurücksetzen dort steht. */
        String present;
        boolean presentTile;
        boolean swapped;
        boolean fire;
        boolean piston;
        boolean kept;
    }

    private static final class Builder {
        private final Connection connection;
        private final LogQuery query;
        private final boolean back;
        private final boolean force;
        private final String state;
        private final Map<Long, String> words = new HashMap<>();
        private final Map<Long, byte[]> packed = new HashMap<>();
        private final Set<Long> actors = new HashSet<>();
        private int count;

        Builder(Connection connection, LogQuery query, boolean back, boolean force, String state) {
            this.connection = connection;
            this.query = query;
            this.back = back;
            this.force = force;
            this.state = state;
        }

        RollbackPlan build(Selection blockRows, Selection itemRows, Selection entityRows) throws SQLException {
            // Rückwärts gelesen gewinnt das älteste Vorher, vorwärts das neueste Nachher.
            Map<Spot, Place> places = blockRows == null ? Map.of() : places(blockRows);
            int kept = judge(places);
            List<BlockStep> blocks = new ArrayList<>(places.size());
            for (Map.Entry<Spot, Place> entry : places.entrySet()) {
                Place place = entry.getValue();
                if (!place.kept) {
                    blocks.add(new BlockStep(
                            entry.getKey(), place.target, item(place.tile),
                            place.rows.stream().mapToLong(Long::longValue).toArray(), place.swapped, place.fire,
                            place.piston ? place.present : null));
                }
            }
            List<ItemStep> items = itemRows == null ? List.of() : items(itemRows, places);
            List<EntityStep> entities = entityRows == null ? List.of() : entities(entityRows);
            return new RollbackPlan(back, blocks, items, entities, kept);
        }

        private Map<Spot, Place> places(Selection selection) throws SQLException {
            Map<Spot, Place> places = new LinkedHashMap<>();
            try (PreparedStatement statement = prepare(
                            "SELECT l.id, l.actor_id, l.world_id, l.x, l.y, l.z, l.before_id, l.before_item, l.after_id,"
                                    + " l.after_item, l.source_id, l.at FROM block_log l WHERE " + state
                                    + " AND l.id IN (" + selection.sql() + ")" + order(),
                            selection.values());
                    ResultSet row = statement.executeQuery()) {
                while (row.next()) {
                    more();
                    long id = row.getLong(1);
                    person(row);
                    Place place = places.computeIfAbsent(spot(row, 3), key -> new Place());
                    place.world = row.getLong(3);
                    place.rows.add(id);
                    String before = word(row.getLong(7));
                    String after = word(row.getLong(9));
                    Long beforeTile = id(row, 8);
                    Long afterTile = id(row, 10);
                    place.target = back ? before : after;
                    place.tile = back ? beforeTile : afterTile;
                    if (place.present == null) {
                        place.present = back ? after : before;
                        place.presentTile = (back ? afterTile : beforeTile) != null;
                    }
                    place.oldest = Math.min(place.oldest, id);
                    place.newest = Math.max(place.newest, id);
                    place.oldestAt = Math.min(place.oldestAt, row.getLong(12));
                    place.newestAt = Math.max(place.newestAt, row.getLong(12));
                    String source = word(row.getLong(11));
                    place.fire |= source.equals("fire");
                    place.piston |= source.equals("piston");
                    place.swapped |= !name(before).equals(name(after));
                }
            }
            return places;
        }

        /** Entscheidet, welche Stellen stehen bleiben, und nimmt überholte Zeilen mit. */
        private int judge(Map<Spot, Place> places) throws SQLException {
            int kept = 0;
            String where = " WHERE world_id = ? AND x = ? AND z = ? AND y = ? AND undone = 0";
            try (PreparedStatement later = connection.prepareStatement(
                            "SELECT id, actor_id, action, at, source_id, after_id, after_item, before_id FROM block_log"
                                    + where + " AND id > ? ORDER BY id");
                    PreparedStatement stored = connection.prepareStatement(
                            "SELECT actor_id FROM container_log" + where + " AND at > ? AND action = 3")) {
                for (Map.Entry<Spot, Place> entry : places.entrySet()) {
                    Place place = entry.getValue();
                    bind(later, place, entry.getKey(), place.oldest);
                    Set<Long> own = new HashSet<>(place.rows);
                    try (ResultSet row = later.executeQuery()) {
                        while (row.next()) {
                            long id = row.getLong(1);
                            if (own.contains(id)) {
                                continue;
                            }
                            if (!force && id > place.newest && builtLater(row)) {
                                place.kept = true;
                                break;
                            }
                            if (back) {
                                // Gras, das über die Stelle wuchs, oder die eigene zweite Änderung: mit erledigt.
                                place.rows.add(id);
                                place.swapped |= !name(word(row.getLong(6))).equals(name(word(row.getLong(8))));
                                if (id > place.newest) {
                                    place.present = word(row.getLong(6));
                                    place.presentTile = id(row, 7) != null;
                                }
                            }
                        }
                    }
                    // Verschwindet eine Truhe, in die jemand anderes etwas gelegt hat, bleibt sie stehen.
                    if (!force && !place.kept && place.swapped && place.presentTile) {
                        bind(stored, place, entry.getKey(), back ? place.newestAt : since(place));
                        try (ResultSet row = stored.executeQuery()) {
                            while (row.next() && !place.kept) {
                                long actor = row.getLong(1);
                                place.kept = !row.wasNull() && !(back && actors.contains(actor));
                            }
                        }
                    }
                    kept += place.kept ? 1 : 0;
                }
            }
            return kept;
        }

        /** Hat hier später ein Mensch gebaut, der nicht gemeint ist? Türen öffnen zählt nicht. */
        private boolean builtLater(ResultSet row) throws SQLException {
            long actor = row.getLong(2);
            if (row.wasNull() || row.getInt(3) == 3) {
                return false;
            }
            if (!back || !actors.contains(actor)) {
                return true;
            }
            // Dieselbe Person: Es zählt nur, was sie selbst baute, nicht was ihr Feuer noch verbrannte.
            // Und "u:#tnt" meint die Explosion, nicht was sie danach wieder aufgebaut hat.
            return word(row.getLong(5)).equals("player")
                    && (row.getLong(4) > query.toAt() || query.players().isEmpty() && !query.sources().isEmpty());
        }

        /** Beim Wiederherstellen zählt, was seit dem Zurücksetzen in die Truhe kam. */
        private long since(Place place) throws SQLException {
            try (PreparedStatement statement =
                            connection.prepareStatement("SELECT undone FROM block_log WHERE id = " + place.newest);
                    ResultSet row = statement.executeQuery()) {
                return row.next() ? row.getLong(1) : place.newestAt;
            }
        }

        private List<ItemStep> items(Selection selection, Map<Spot, Place> places) throws SQLException {
            List<ItemStep> steps = new ArrayList<>();
            try (PreparedStatement statement = prepare(
                            "SELECT l.id, l.actor_id, l.world_id, l.x, l.y, l.z, l.action, l.slot, l.item_id, "
                                    + (back ? "l.amount" : "COALESCE(l.undone_amount, l.amount)") + ", l.at"
                                    + " FROM container_log l WHERE " + state
                                    + " AND l.action <> 1 AND l.item_id IS NOT NULL AND l.id IN (" + selection.sql()
                                    + ")" + order(),
                            selection.values());
                    ResultSet row = statement.executeQuery()) {
                while (row.next()) {
                    more();
                    Spot spot = spot(row, 3);
                    Place place = places.get(spot);
                    long at = row.getLong(11);
                    int action = row.getInt(7);
                    ItemMove move = (action == 2) == back ? ItemMove.ADD : ItemMove.REMOVE;
                    if (place != null && place.swapped) {
                        if (place.kept) {
                            continue; // Die Truhe von damals steht dort nicht mehr.
                        }
                        // Der Inhalt kommt samt Truhe zurück. Was erst danach geschah, steckt nicht darin.
                        if (back ? at > place.oldestAt : at <= place.newestAt) {
                            move = ItemMove.NOTHING;
                        }
                    }
                    if (action == 4) {
                        move = back ? ItemMove.PICK_UP : ItemMove.NOTHING;
                    }
                    steps.add(new ItemStep(
                            row.getLong(1), spot, move, row.getInt(8), item(row.getLong(9)), row.getInt(10)));
                }
            }
            return steps;
        }

        private List<EntityStep> entities(Selection selection) throws SQLException {
            List<EntityStep> steps = new ArrayList<>();
            try (PreparedStatement statement = prepare(
                            "SELECT l.id, l.actor_id, l.world_id, l.x, l.y, l.z, l.action, l.type_id, l.entity_uuid,"
                                    + " l.data, l.item_id FROM entity_log l WHERE " + state + " AND l.id IN ("
                                    + selection.sql() + ")" + order(),
                            selection.values());
                    ResultSet row = statement.executeQuery()) {
                while (row.next()) {
                    String type = word(row.getLong(8));
                    int action = row.getInt(7);
                    if (type.equals("player") || action == 6) {
                        continue; // Wer gestorben ist, kommt von selbst wieder. Drehen ist egal.
                    }
                    more();
                    String uuid = row.getString(9);
                    steps.add(new EntityStep(
                            row.getLong(1), spot(row, 3), action, type, uuid == null ? null : UUID.fromString(uuid),
                            row.getBytes(10), item(id(row, 11))));
                }
            }
            return steps;
        }

        private String order() {
            return back ? " ORDER BY l.id DESC" : " ORDER BY l.id";
        }

        private void more() throws TooMuch {
            if (++count > MAX_ROWS) {
                throw new TooMuch();
            }
        }

        private void person(ResultSet row) throws SQLException {
            Long actor = id(row, 2);
            if (actor != null) {
                actors.add(actor);
            }
        }

        private Spot spot(ResultSet row, int first) throws SQLException {
            return new Spot(word(row.getLong(first)), row.getInt(first + 1), row.getInt(first + 2), row.getInt(first + 3));
        }

        private static Long id(ResultSet row, int column) throws SQLException {
            long id = row.getLong(column);
            return row.wasNull() ? null : id;
        }

        private static void bind(PreparedStatement statement, Place place, Spot spot, long after) throws SQLException {
            statement.setLong(1, place.world);
            statement.setInt(2, spot.x());
            statement.setInt(3, spot.z());
            statement.setInt(4, spot.y());
            statement.setLong(5, after);
        }

        private PreparedStatement prepare(String sql, List<Object> values) throws SQLException {
            PreparedStatement statement = connection.prepareStatement(sql);
            for (int i = 0; i < values.size(); i++) {
                statement.setObject(i + 1, values.get(i));
            }
            return statement;
        }

        private String word(long id) throws SQLException {
            String word = words.get(id);
            if (word == null) {
                try (PreparedStatement statement = connection.prepareStatement("SELECT word FROM log_words WHERE id = " + id);
                        ResultSet row = statement.executeQuery()) {
                    row.next();
                    word = row.getString(1);
                }
                words.put(id, word);
            }
            return word;
        }

        private byte[] item(Long id) throws SQLException {
            if (id == null) {
                return null;
            }
            byte[] data = packed.get(id);
            if (data == null) {
                try (PreparedStatement statement = connection.prepareStatement("SELECT data FROM log_items WHERE id = " + id);
                        ResultSet row = statement.executeQuery()) {
                    row.next();
                    data = row.getBytes(1);
                }
                packed.put(id, data);
            }
            return data;
        }

        private static String name(String state) {
            int bracket = state.indexOf('[');
            return bracket < 0 ? state : state.substring(0, bracket);
        }
    }
}
