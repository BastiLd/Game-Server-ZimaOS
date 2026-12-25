package net.eichenhain.vaultlog.storage;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.Spot;
import org.bukkit.inventory.ItemStack;

/**
 * Der Zugang zur Datenbank, eine SQLite-Datei im Plugin-Ordner. Es gibt genau eine Verbindung
 * zum Schreiben, die nur der Schreib-Thread des {@code LogWriter} benutzt, und eigene
 * Verbindungen zum Lesen ({@link #openReader()}). Im WAL-Modus stören sich beide nicht.
 * Den Treiber bringt der Server mit. (Opus 5.6)
 */
public final class Database {

    /** So viele Wörter und Items merkt sich der Schreib-Thread, um nicht jedes Mal zu suchen. */
    private static final int CACHE = 20_000;

    private final ItemCodec codec;
    private final Map<String, Long> words = lru();
    private final Map<UUID, Long> actors = lru();
    private final Map<ItemStack, Long> items = lru();
    private final Map<String, PreparedStatement> prepared = new HashMap<>();
    private Path file;
    private Connection write;

    public Database(ItemCodec codec) {
        this.codec = codec;
    }

    /**
     * Öffnet die Datenbank und spielt fehlende Migrationen ein.
     *
     * @param file Pfad der Datenbankdatei, zum Beispiel {@code plugins/VaultLog/vaultlog.db}
     */
    public void open(Path file) throws SQLException {
        this.file = file;
        write = connect(false);
        new Migrations(write).migrate();
        write.setAutoCommit(false);
    }

    /** Eine Verbindung nur zum Lesen, die der Aufrufer selbst schließt. */
    public Connection openReader() throws SQLException {
        return connect(true);
    }

    public Path file() {
        return file;
    }

    private Connection connect(boolean readOnly) throws SQLException {
        try {
            Class.forName("org.sqlite.JDBC");
        } catch (ClassNotFoundException missing) {
            throw new SQLException("Der Server bringt keinen SQLite-Treiber mit", missing);
        }
        Connection connection = DriverManager.getConnection("jdbc:sqlite:" + file.toAbsolutePath());
        try (Statement statement = connection.createStatement()) {
            statement.execute("PRAGMA busy_timeout = 5000");
            if (readOnly) {
                statement.execute("PRAGMA query_only = ON");
            } else {
                // Muss vor der ersten Tabelle stehen, sonst wirkt es nicht.
                statement.execute("PRAGMA auto_vacuum = INCREMENTAL");
                statement.execute("PRAGMA journal_mode = WAL");
                statement.execute("PRAGMA synchronous = NORMAL");
                statement.execute("PRAGMA foreign_keys = ON");
            }
            statement.execute("PRAGMA cache_size = -16000");
        } catch (SQLException failed) {
            connection.close();
            throw failed;
        }
        return connection;
    }

    /**
     * Schreibt einen Stapel Einträge in einer Transaktion, ganz oder gar nicht.
     *
     * @param entries Einträge aus der Warteschlange
     * @return Anzahl der geschriebenen Einträge
     */
    public int writeBatch(Collection<? extends LogEntry> entries) throws SQLException {
        return transaction(() -> {
            for (LogEntry entry : entries) {
                write(entry);
            }
            return entries.size();
        });
    }

    /** Arbeit auf der Schreib-Verbindung. Nur aus dem Schreib-Thread aufrufen. */
    public interface Work<T> {
        T run() throws SQLException;
    }

    public <T> T transaction(Work<T> work) throws SQLException {
        try {
            T result = work.run();
            write.commit();
            return result;
        } catch (SQLException | RuntimeException failed) {
            // Nummern aus der verworfenen Transaktion gibt es nicht mehr.
            words.clear();
            actors.clear();
            items.clear();
            try {
                write.rollback();
            } catch (SQLException rollback) {
                failed.addSuppressed(rollback);
            }
            throw failed;
        }
    }

    /** Führt eine Anweisung mit Werten aus und sagt, wie viele Zeilen betroffen waren. */
    public int update(String sql, Object... values) throws SQLException {
        PreparedStatement statement = prepared.get(sql);
        if (statement == null) {
            statement = write.prepareStatement(sql);
            prepared.put(sql, statement);
        }
        for (int i = 0; i < values.length; i++) {
            Object value = values[i];
            switch (value) {
                case null -> statement.setNull(i + 1, Types.NULL);
                case Long number -> statement.setLong(i + 1, number);
                case Integer number -> statement.setInt(i + 1, number);
                case Double number -> statement.setDouble(i + 1, number);
                case Boolean flag -> statement.setInt(i + 1, flag ? 1 : 0);
                case byte[] bytes -> statement.setBytes(i + 1, bytes);
                case UUID uuid -> statement.setString(i + 1, uuid.toString());
                default -> statement.setString(i + 1, value.toString());
            }
        }
        return statement.executeUpdate();
    }

    /** Macht aus einer Zeile einen Wert. */
    public interface Mapper<T> {
        T from(ResultSet row) throws SQLException;
    }

    /** Die erste Zeile einer Abfrage auf der Schreib-Verbindung, {@code null} wenn es keine gibt. */
    public <T> T row(String sql, Mapper<T> mapper, Object... values) throws SQLException {
        try (PreparedStatement statement = write.prepareStatement(sql)) {
            for (int i = 0; i < values.length; i++) {
                statement.setObject(i + 1, values[i] instanceof UUID uuid ? uuid.toString() : values[i]);
            }
            try (ResultSet row = statement.executeQuery()) {
                return row.next() ? mapper.from(row) : null;
            }
        }
    }

    private void write(LogEntry entry) throws SQLException {
        switch (entry) {
            case LogEntry.BlockChange e -> {
                Spot s = e.spot();
                update(
                        "INSERT INTO block_log (at, actor_id, world_id, x, y, z, action, before_id, after_id,"
                                + " source_id, before_item, after_item) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        e.at(), actor(e.actor()), word(s.world()), s.x(), s.y(), s.z(), e.action().code,
                        word(e.before()), word(e.after()), word(e.source()), item(e.beforeTile()), item(e.afterTile()));
            }
            case LogEntry.Container e -> {
                Spot s = e.spot();
                update(
                        "INSERT INTO container_log (at, actor_id, world_id, x, y, z, type_id, action, slot, item_id,"
                                + " amount, source_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        e.at(), actor(e.actor()), word(s.world()), s.x(), s.y(), s.z(), word(e.type()),
                        e.action().code, e.slot(), item(e.item()), e.amount(), word(e.source()));
            }
            case LogEntry.EntityChange e -> {
                Spot s = e.spot();
                byte[] data = e.data() == null ? null : ItemCodec.deflate(e.data().getBytes(StandardCharsets.UTF_8));
                update(
                        "INSERT INTO entity_log (at, actor_id, world_id, x, y, z, action, type_id, name, item_id,"
                                + " source_id, data, entity_uuid) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        e.at(), actor(e.actor()), word(s.world()), s.x(), s.y(), s.z(), e.action().code,
                        word(e.type()), e.name(), item(e.item()), word(e.source()), data, e.entity());
            }
            case LogEntry.Chat e -> update(
                    "INSERT INTO chat_messages (at, player_uuid, channel, text) VALUES (?,?,?,?)",
                    e.at(), e.player(), e.channel(), e.text());
            case LogEntry.CommandLine e -> update(
                    "INSERT INTO commands (at, player_uuid, command_line) VALUES (?,?,?)",
                    e.at(), e.player(), e.line());
            case LogEntry.Join e -> {
                update(
                        "INSERT INTO players (uuid, name, role, first_seen_at, last_seen_at) VALUES (?,?,?,?,?)"
                                + " ON CONFLICT (uuid) DO UPDATE SET name = excluded.name, role = excluded.role,"
                                + " last_seen_at = excluded.last_seen_at",
                        e.player(), e.name(), e.staff() ? "staff" : "player", e.at(), e.at());
                if (e.world() == null) {
                    return;
                }
                update(
                        "INSERT INTO sessions (player_uuid, joined_at, ip_hash, client_version, world, spawn_x,"
                                + " spawn_y, spawn_z) VALUES (?,?,?,?,?,?,?,?)",
                        e.player(), e.at(), e.ipHash(), e.clientVersion(), e.world(), e.x(), e.y(), e.z());
            }
            case LogEntry.Leave e -> {
                update(
                        "UPDATE sessions SET left_at = ?, leave_reason = ?, client_brand = ?"
                                + " WHERE player_uuid = ? AND left_at IS NULL",
                        e.at(), e.reason(), e.clientBrand(), e.player());
                update("UPDATE players SET last_seen_at = ? WHERE uuid = ?", e.at(), e.player());
            }
            case LogEntry.Movement e -> update(
                    "INSERT OR REPLACE INTO position_blocks (player_uuid, minute_at, world, interval_ms,"
                            + " sample_count, payload) VALUES (?,?,?,?,?,?)",
                    e.player(), e.at(), e.world(), e.intervalMs(), e.samples(), e.payload());
            case LogEntry.Inventory e -> update(
                    "INSERT INTO inventory_snapshots (at, player_uuid, kind, note, contents, data) VALUES (?,?,?,?,?,?)",
                    e.at(), e.player(), e.kind(), e.note(), summary(e.items()),
                    ItemCodec.deflate(codec.many(e.items())));
            case LogEntry.Rollback e -> update(
                    "INSERT INTO rollbacks (id, actor_uuid, query, blocks, items, entities, reverted)"
                            + " VALUES (?,?,?,?,?,?,?) ON CONFLICT (id) DO UPDATE SET blocks = excluded.blocks,"
                            + " items = excluded.items, entities = excluded.entities, reverted = excluded.reverted",
                    e.at(), e.actor(), e.query(), e.blocks(), e.items(), e.entities(), e.reverted());
            case LogEntry.Undone e -> {
                String sql = switch (e.table()) {
                    case 'b' -> "UPDATE block_log SET undone = ? WHERE id = ?";
                    case 'c' -> "UPDATE container_log SET undone = ?, undone_amount = ? WHERE id = ?";
                    default -> "UPDATE entity_log SET undone = ? WHERE id = ?";
                };
                for (int i = 0; i < e.rows().length; i++) {
                    if (e.table() == 'c') {
                        update(sql, e.rollback(), e.rollback() == 0 ? null : e.amounts()[i], e.rows()[i]);
                    } else {
                        update(sql, e.rollback(), e.rows()[i]);
                    }
                }
            }
            case LogEntry.Reborn e -> update(
                    "UPDATE entity_log SET entity_uuid = ? WHERE entity_uuid = ?", e.after(), e.before());
            case LogEntry.Audit e -> update(
                    "INSERT INTO audit_log (at, actor_uuid, action, target, ok, ip_hash) VALUES (?,?,?,?,?,?)",
                    e.at(), e.actor(), e.action(), e.target(), e.ok(), e.ipHash());
        }
    }

    private String summary(ItemStack[] contents) {
        StringBuilder json = new StringBuilder("[");
        for (int slot = 0; slot < contents.length; slot++) {
            ItemStack item = contents[slot];
            if (item == null || item.isEmpty()) {
                continue;
            }
            json.append(json.length() > 1 ? "," : "").append("{\"slot\":").append(slot).append(",\"material\":\"")
                    .append(codec.material(item)).append("\",\"amount\":").append(item.getAmount()).append('}');
        }
        return json.append(']').toString();
    }

    private Long word(String word) throws SQLException {
        Long known = words.get(word);
        if (known == null) {
            known = number("SELECT id FROM log_words WHERE word = ?", word);
            if (known == null) {
                update("INSERT INTO log_words (word) VALUES (?)", word);
                known = lastId();
            }
            words.put(word, known);
        }
        return known;
    }

    private Long actor(UUID uuid) throws SQLException {
        if (uuid == null) {
            return null;
        }
        Long known = actors.get(uuid);
        if (known == null) {
            known = number("SELECT id FROM log_actors WHERE uuid = ?", uuid.toString());
            if (known == null) {
                update("INSERT INTO log_actors (uuid) VALUES (?)", uuid);
                known = lastId();
            }
            actors.put(uuid, known);
        }
        return known;
    }

    private Long item(ItemStack item) throws SQLException {
        if (item == null) {
            return null;
        }
        ItemStack one = item.asOne();
        Long known = items.get(one);
        if (known == null) {
            byte[] raw = codec.one(one);
            byte[] hash = sha256(raw);
            known = number("SELECT id FROM log_items WHERE hash = ?", hash);
            if (known == null) {
                update(
                        "INSERT INTO log_items (material, hash, data) VALUES (?,?,?)",
                        codec.material(one), hash, raw);
                known = lastId();
            }
            items.put(one, known);
        }
        return known;
    }

    /** Vergisst gemerkte Items, nachdem der Löschauftrag unbenutzte entfernt hat. */
    void forgetItems() {
        items.clear();
    }

    private Long lastId() throws SQLException {
        return number("SELECT last_insert_rowid()", (Object) null);
    }

    private Long number(String sql, Object value) throws SQLException {
        PreparedStatement statement = prepared.get(sql);
        if (statement == null) {
            statement = write.prepareStatement(sql);
            prepared.put(sql, statement);
        }
        if (value instanceof byte[] bytes) {
            statement.setBytes(1, bytes);
        } else if (value != null) {
            statement.setString(1, value.toString());
        }
        try (ResultSet row = statement.executeQuery()) {
            return row.next() ? row.getLong(1) : null;
        }
    }

    /** Ein gemerkter Wert aus {@code meta}, {@code null} wenn es ihn nicht gibt. */
    public String meta(String name) throws SQLException {
        try (PreparedStatement statement = write.prepareStatement("SELECT value FROM meta WHERE name = ?")) {
            statement.setString(1, name);
            try (ResultSet row = statement.executeQuery()) {
                return row.next() ? row.getString(1) : null;
            }
        }
    }

    public void meta(String name, String value) throws SQLException {
        update("INSERT INTO meta (name, value) VALUES (?,?) ON CONFLICT (name) DO UPDATE SET value = excluded.value", name, value);
    }

    /** Gibt frei gewordenen Platz an das Dateisystem zurück, höchstens {@code pages} Seiten. */
    public void shrink(int pages) throws SQLException {
        write.commit();
        write.setAutoCommit(true);
        try (Statement statement = write.createStatement()) {
            // Als Update, weil der Treiber nur dort alle Schritte ausführt; jeder gibt eine Seite frei.
            statement.executeUpdate("PRAGMA incremental_vacuum(" + pages + ")");
        } finally {
            write.setAutoCommit(false);
        }
    }

    /** Schließt die Datenbank, nachdem der Schreib-Thread geleert ist. */
    public void close() throws SQLException {
        if (write == null) {
            return;
        }
        List<PreparedStatement> open = new ArrayList<>(prepared.values());
        prepared.clear();
        for (PreparedStatement statement : open) {
            statement.close();
        }
        write.close();
        write = null;
    }

    static byte[] sha256(byte[] raw) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(raw);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static <K> Map<K, Long> lru() {
        return new LinkedHashMap<>(256, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, Long> eldest) {
                return size() > CACHE;
            }
        };
    }
}
