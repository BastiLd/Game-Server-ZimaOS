package net.eichenhain.vaultlog.storage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.logging.Logger;
import net.eichenhain.vaultlog.config.PluginSettings;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogEntry.BlockAction;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Area;
import net.eichenhain.vaultlog.log.LogQuery.Kind;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.log.Spot;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Datenbank, Warteschlange, Suche und Löschauftrag an einer echten SQLite-Datei. (Opus 5.6) */
class DatabaseTest {

    private static final long NOW = 1_800_000_000_000L;
    private static final UUID STEVE = new UUID(1, 1);
    private static final UUID ALEX = new UUID(2, 2);

    @TempDir
    Path folder;

    private Database database;

    @BeforeEach
    void open() throws SQLException {
        database = new Database(ItemCodec.PAPER);
        database.open(folder.resolve("test.db"));
        database.writeBatch(List.of(join(STEVE, "Steve"), join(ALEX, "Alex")));
    }

    @AfterEach
    void close() throws SQLException {
        database.close();
    }

    private static LogEntry.Join join(UUID id, String name) {
        return new LogEntry.Join(NOW - 1_000, id, name, false, "0".repeat(64), "1.21.4", "world", 0.5, 64, -0.5);
    }

    private static LogEntry.BlockChange block(long at, UUID who, int x, String before, String after) {
        return new LogEntry.BlockChange(
                at, who, new Spot("world", x, 64, 0), after.equals("air") ? BlockAction.BREAK : BlockAction.PLACE,
                before, after, "player", null, null);
    }

    private LogQuery.Page find(
            EnumSet<Kind> kinds, List<String> who, List<String> what, List<String> without, Area area)
            throws SQLException {
        try (Connection reader = database.openReader()) {
            return new LogQuery(kinds, who, List.of(), what, without, area, 0, NOW + 1).run(reader, 0, 10);
        }
    }

    private long count(String table) throws SQLException {
        try (Connection reader = database.openReader();
                Statement statement = reader.createStatement();
                ResultSet row = statement.executeQuery("SELECT COUNT(*) FROM " + table)) {
            row.next();
            return row.getLong(1);
        }
    }

    @Test
    void everyFilterWorksTogether() throws SQLException {
        database.writeBatch(List.of(
                block(NOW - 50, STEVE, 1, "oak_log[axis=x]", "air"),
                block(NOW - 40, ALEX, 2, "air", "stone"),
                block(NOW - 30, null, 3, "dirt", "air"),
                new LogEntry.Chat(NOW - 20, ALEX, "global", "hallo"),
                new LogEntry.CommandLine(NOW - 10, null, "/stop")));
        assertEquals(7, find(EnumSet.allOf(Kind.class), List.of(), List.of(), List.of(), null).rows().size());
        assertEquals(
                List.of("oak_log[axis=x]"),
                find(EnumSet.allOf(Kind.class), List.of(), List.of("oak_log"), List.of(), null).rows().stream()
                        .map(LogQuery.Row::before).toList());
        assertEquals(1, find(EnumSet.of(Kind.PLACE), List.of("alex"), List.of(), List.of(), null).rows().size());
        assertEquals(1, find(EnumSet.copyOf(Kind.BLOCKS), List.of(), List.of(), List.of("stone", "dirt"), null).rows().size());
        Area here = Area.around(new Spot("world", 3, 64, 0), 1);
        assertEquals(2, find(EnumSet.copyOf(Kind.BLOCKS), List.of(), List.of(), List.of(), here).rows().size());
        // Ein Gebiet schließt Chat aus und findet Beitritte dort, wo sie waren.
        Area spawn = Area.around(new Spot("world", 0, 64, -1), 0);
        assertEquals(2, find(EnumSet.allOf(Kind.class), List.of(), List.of(), List.of(), spawn).rows().size());
        // "u:*" lässt nur weg, was die Natur tat, auch zusammen mit einem Gebiet.
        List<String> anyone = List.of(LogQuery.ANYONE);
        assertEquals(6, find(EnumSet.allOf(Kind.class), anyone, List.of(), List.of(), null).rows().size());
        assertEquals(1, find(EnumSet.copyOf(Kind.BLOCKS), anyone, List.of(), List.of(), here).rows().size());
        assertEquals(2, find(EnumSet.allOf(Kind.class), anyone, List.of(), List.of(), spawn).rows().size());
    }

    @Test
    void withoutJoinLeaveThePersonIsKnownButNotTheSession() throws SQLException {
        UUID third = new UUID(3, 3);
        database.writeBatch(List.of(
                new LogEntry.Join(NOW, third, "Mia", false, "0".repeat(64), "1.21.4", null, 0, 0, 0),
                block(NOW, third, 1, "stone", "air")));
        assertEquals(2, count("sessions"));
        assertEquals(3, count("players"));
        assertEquals(1, count("block_log"));
    }

    @Test
    void pagesDoNotOverlap() throws SQLException {
        for (int i = 0; i < 25; i++) {
            database.writeBatch(List.of(block(NOW - i, STEVE, i, "stone", "air")));
        }
        LogQuery query = new LogQuery(
                EnumSet.of(Kind.BREAK), List.of(), List.of(), List.of(), List.of(), null, 0, NOW);
        try (Connection reader = database.openReader()) {
            assertEquals(0, query.run(reader, 0, 10).rows().getFirst().spot().x());
            assertEquals(10, query.run(reader, 10, 10).rows().getFirst().spot().x());
            assertTrue(query.run(reader, 10, 10).more());
            assertEquals(5, query.run(reader, 20, 10).rows().size());
            assertFalse(query.run(reader, 20, 10).more());
        }
    }

    @Test
    void viewsKeepTheNamesFromTheFirstSchema() throws SQLException {
        database.writeBatch(List.of(block(NOW, STEVE, 7, "stone", "air")));
        try (Connection reader = database.openReader();
                Statement statement = reader.createStatement();
                ResultSet row = statement.executeQuery("SELECT * FROM block_changes")) {
            assertTrue(row.next());
            assertEquals(STEVE.toString(), row.getString("player_uuid"));
            assertEquals("world", row.getString("world"));
            assertEquals("break", row.getString("action"));
            assertEquals("stone", row.getString("material_before"));
        }
    }

    @Test
    void brokenEntryDoesNotStopTheOthers() throws SQLException {
        LogWriter writer = new LogWriter(database, Logger.getAnonymousLogger(), 100);
        writer.start();
        writer.enqueue(block(NOW, STEVE, 1, "stone", "air"));
        writer.enqueue(new LogEntry.Chat(NOW, new UUID(9, 9), "global", "Diese Person gibt es nicht"));
        writer.enqueue(block(NOW, STEVE, 2, "stone", "air"));
        assertEquals(0, writer.drainAndStop(Duration.ofSeconds(5)));
        assertEquals(2, count("block_log"));
        assertEquals(0, count("chat_messages"));
    }

    @Test
    void lockedDatabaseLosesNothing() throws Exception {
        LogWriter writer = new LogWriter(database, Logger.getAnonymousLogger(), 100);
        try (Connection other = java.sql.DriverManager.getConnection("jdbc:sqlite:" + database.file());
                Statement statement = other.createStatement()) {
            statement.execute("BEGIN IMMEDIATE");
            writer.start();
            writer.enqueue(block(NOW, STEVE, 1, "stone", "air"));
            Thread.sleep(5_500); // länger als busy_timeout, damit der Schreiber es wirklich merkt
            assertEquals(1, writer.pending());
            assertTrue(writer.trouble() != null);
            statement.execute("ROLLBACK");
        }
        writer.settle(Duration.ofSeconds(10));
        assertEquals(0, writer.drainAndStop(Duration.ofSeconds(10)));
        assertNull(writer.trouble());
        assertEquals(1, count("block_log"));
    }

    @Test
    void fullQueueDropsInsteadOfGrowing() {
        LogWriter writer = new LogWriter(database, Logger.getAnonymousLogger(), 2);
        for (int i = 0; i < 5; i++) {
            writer.enqueue(block(NOW, STEVE, i, "stone", "air"));
        }
        assertEquals(2, writer.pending());
        assertEquals(3, writer.dropped());
    }

    @Test
    void retentionDeletesOnlyWhatIsOld() throws SQLException {
        long day = 86_400_000L;
        database.writeBatch(List.of(
                block(NOW - 91 * day, STEVE, 1, "stone", "air"), block(NOW - 89 * day, STEVE, 2, "stone", "air"),
                new LogEntry.Chat(NOW - 181 * day, STEVE, "global", "alt"),
                new LogEntry.Chat(NOW - 179 * day, STEVE, "global", "neu"),
                new LogEntry.Movement(NOW - 31 * day, STEVE, "world", 250, 1, new byte[] {1}),
                new LogEntry.Movement(NOW - 29 * day, STEVE, "world", 250, 1, new byte[] {1})));
        PluginSettings.Retention standard = PluginSettings.fromMap(Map.of()).retention();
        assertEquals(3, new RetentionJob(database, standard, NOW).sweep());
        assertEquals(1, count("block_log"));
        assertEquals(1, count("chat_messages"));
        assertEquals(1, count("position_blocks"));
        assertEquals(2, count("sessions"));
    }

    @Test
    void freedSpaceGoesBackToTheDisk() throws SQLException {
        List<LogEntry> many = new java.util.ArrayList<>();
        for (int i = 0; i < 20_000; i++) {
            many.add(block(1_000 + i, STEVE, i, "stone", "air"));
        }
        database.writeBatch(many);
        long before = pages();
        new RetentionJob(database, PluginSettings.fromMap(Map.of()).retention(), NOW).sweep();
        assertTrue(pages() < before / 3, before + " -> " + pages());
    }

    private long pages() throws SQLException {
        try (Connection reader = database.openReader();
                Statement statement = reader.createStatement();
                ResultSet row = statement.executeQuery("PRAGMA page_count")) {
            row.next();
            return row.getLong(1);
        }
    }

    @Test
    void reopeningKeepsDataAndNewerSchemaIsRefused() throws SQLException {
        database.writeBatch(List.of(block(NOW, STEVE, 1, "stone", "air")));
        database.close();
        database = new Database(ItemCodec.PAPER);
        database.open(folder.resolve("test.db"));
        database.writeBatch(List.of(block(NOW, STEVE, 2, "stone", "air")));
        assertEquals(2, count("block_log"));
        database.close();
        try (Connection raw = java.sql.DriverManager.getConnection("jdbc:sqlite:" + folder.resolve("test.db"));
                Statement statement = raw.createStatement()) {
            statement.execute("PRAGMA user_version = 99");
        }
        database = new Database(ItemCodec.PAPER);
        assertThrows(SQLException.class, () -> database.open(folder.resolve("test.db")));
    }
}
