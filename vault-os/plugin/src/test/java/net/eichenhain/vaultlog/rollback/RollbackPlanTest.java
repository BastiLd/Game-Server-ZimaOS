package net.eichenhain.vaultlog.rollback;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.EnumSet;
import java.util.List;
import java.util.UUID;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogEntry.BlockAction;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Kind;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.rollback.RollbackPlan.BlockStep;
import net.eichenhain.vaultlog.rollback.RollbackPlan.ItemMove;
import net.eichenhain.vaultlog.rollback.RollbackPlan.ItemStep;
import net.eichenhain.vaultlog.storage.Database;
import net.eichenhain.vaultlog.storage.ItemCodec;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Was zurückgesetzt würde, an einer echten SQLite-Datei und ohne Server. (Opus 5.6) */
class RollbackPlanTest {

    private static final long NOW = 1_800_000_000_000L;
    private static final UUID GRIEFER = new UUID(1, 1);
    private static final UUID ALEX = new UUID(2, 2);

    @TempDir
    Path folder;

    private Database database;

    @BeforeEach
    void open() throws SQLException {
        database = new Database(ItemCodec.PAPER);
        database.open(folder.resolve("test.db"));
        for (UUID id : List.of(GRIEFER, ALEX)) {
            database.writeBatch(List.of(new LogEntry.Join(
                    NOW - 9_000, id, id == ALEX ? "Alex" : "Griefer", false, "0".repeat(64), "1.21.4", null, 0, 0, 0)));
        }
        // Ein Item ohne Server gibt es nicht, darum steht die eine Zeile von Hand da.
        sql("INSERT INTO log_items (id, material, hash, data) VALUES (1, 'diamond', x'01', x'2a')");
    }

    @AfterEach
    void close() throws SQLException {
        database.close();
    }

    private void sql(String text) throws SQLException {
        database.transaction(() -> database.update(text));
    }

    private void block(int age, UUID who, int x, String before, String after, String source) throws SQLException {
        BlockAction action = after.equals("air") ? BlockAction.BREAK
                : before.split("\\[")[0].equals(after.split("\\[")[0]) ? BlockAction.STATE : BlockAction.PLACE;
        database.writeBatch(List.of(new LogEntry.BlockChange(
                NOW - age, who, new Spot("world", x, 64, 0), action, before, after, source, null, null)));
    }

    /** Welt, Kiste und Person bekommen ihre Nummer von einer Blockzeile an derselben Stelle. */
    private void items(int age, UUID who, int x, int action, int amount) throws SQLException {
        sql("INSERT INTO container_log (at, actor_id, world_id, x, y, z, type_id, action, slot, item_id, amount,"
                + " source_id) SELECT " + (NOW - age) + ", (SELECT id FROM log_actors WHERE uuid = '" + who + "'),"
                + " world_id, " + x + ", 64, 0, before_id, " + action + ", 0, 1, " + amount
                + ", source_id FROM block_log LIMIT 1");
    }

    private LogQuery by(String... who) {
        return new LogQuery(EnumSet.allOf(Kind.class), List.of(who), List.of(), List.of(), List.of(), null, 1, NOW);
    }

    private RollbackPlan plan(LogQuery query, boolean force) throws SQLException {
        try (Connection reader = database.openReader()) {
            return RollbackPlan.rollback(reader, query, force);
        }
    }

    private RollbackPlan undo(long id) throws SQLException {
        try (Connection reader = database.openReader()) {
            return RollbackPlan.undo(reader, id);
        }
    }

    /** Merkt vor, was der Server nach getaner Arbeit melden würde. */
    private void done(RollbackPlan plan, long id) throws SQLException {
        for (BlockStep step : plan.blocks()) {
            database.writeBatch(List.of(new LogEntry.Undone(NOW, 'b', step.rows(), null, id)));
        }
        for (ItemStep step : plan.items()) {
            database.writeBatch(List.of(new LogEntry.Undone(
                    NOW, 'c', new long[] {step.row()}, new int[] {step.amount()}, id)));
        }
    }

    @Test
    void theOldestStateWinsAndUndoTakesTheNewest() throws SQLException {
        block(500, GRIEFER, 1, "oak_planks", "air", "player");
        block(400, GRIEFER, 1, "air", "dirt", "player");
        block(300, GRIEFER, 1, "dirt", "tnt", "player");
        RollbackPlan plan = plan(by("griefer"), false);
        assertEquals("oak_planks", plan.blocks().getFirst().target());
        assertEquals(3, plan.blocks().getFirst().rows().length);
        done(plan, NOW);
        assertTrue(plan(by("griefer"), false).isEmpty());
        assertEquals("tnt", undo(NOW).blocks().getFirst().target());
        done(undo(NOW), 0);
        assertEquals("oak_planks", plan(by("griefer"), false).blocks().getFirst().target());
    }

    @Test
    void whatOthersBuiltLaterStaysUnlessForced() throws SQLException {
        block(500, GRIEFER, 1, "oak_planks", "air", "player");
        block(400, ALEX, 1, "air", "gold_block", "player");
        block(500, GRIEFER, 2, "oak_door[open=false]", "air", "player");
        block(400, GRIEFER, 2, "air", "oak_door[open=false]", "player");
        block(300, ALEX, 2, "oak_door[open=false]", "oak_door[open=true]", "player"); // zählt nicht als Bauen
        RollbackPlan plan = plan(by("Griefer"), false);
        assertEquals(1, plan.kept());
        assertEquals(List.of(2), plan.blocks().stream().map(step -> step.spot().x()).toList());

        RollbackPlan forced = plan(by("Griefer"), true);
        assertEquals(0, forced.kept());
        done(forced, NOW);
        // Danach gilt wieder das Gold von Alex, nicht die Luft davor.
        assertEquals("gold_block", undo(NOW).blocks().stream()
                .filter(step -> step.spot().x() == 1).findFirst().orElseThrow().target());
    }

    @Test
    void naturalChangesInBetweenAreTakenAlong() throws SQLException {
        block(500, GRIEFER, 1, "air", "dirt", "player");
        block(400, null, 1, "dirt", "grass_block[snowy=false]", "growth");
        RollbackPlan plan = plan(by("Griefer"), false);
        assertEquals("air", plan.blocks().getFirst().target());
        assertEquals(2, plan.blocks().getFirst().rows().length);
        done(plan, NOW);
        assertEquals("grass_block[snowy=false]", undo(NOW).blocks().getFirst().target());
    }

    @Test
    void laterWorkOfTheSamePersonStaysWhenTheTimeEndsEarlier() throws SQLException {
        block(500, GRIEFER, 1, "stone", "air", "player");
        block(100, GRIEFER, 1, "air", "bricks", "player");
        LogQuery early = new LogQuery(
                EnumSet.allOf(Kind.class), List.of("Griefer"), List.of(), List.of(), List.of(), null, 1, NOW - 300);
        assertEquals(1, plan(early, false).kept());
        assertEquals("stone", plan(early, true).blocks().getFirst().target());
    }

    @Test
    void repairsBySomeoneWhoSetOffTheTntStay() throws SQLException {
        block(500, ALEX, 1, "stone", "air", "tnt");
        block(500, ALEX, 2, "stone", "air", "tnt");
        block(100, ALEX, 1, "air", "bricks", "player");
        LogQuery tnt = new LogQuery(
                EnumSet.allOf(Kind.class), List.of(), List.of("tnt"), List.of(), List.of(), null, 1, NOW);
        assertEquals(1, plan(tnt, false).kept());
        assertEquals(2, plan(tnt, false).blocks().getFirst().spot().x());
    }

    @Test
    void theftFromAStandingChestIsPutBackItemByItem() throws SQLException {
        block(900, GRIEFER, 9, "chest", "air", "player");
        items(500, GRIEFER, 1, 2, 5);
        items(400, GRIEFER, 1, 3, 2);
        items(300, ALEX, 1, 2, 1);
        List<ItemStep> steps = plan(by("Griefer"), false).items();
        assertEquals(List.of(ItemMove.REMOVE, ItemMove.ADD), steps.stream().map(ItemStep::move).toList());
        assertEquals(List.of(2, 5), steps.stream().map(ItemStep::amount).toList());
        assertArrayEquals(new byte[] {42}, steps.getFirst().item());
    }

    @Test
    void aBrokenChestBringsItsContentAndEarlierTheftIsAdded() throws SQLException {
        items0(1);
        items(500, GRIEFER, 1, 2, 5);
        block(400, GRIEFER, 1, "chest", "air", "player");
        items(400, GRIEFER, 1, 4, 3);
        block(300, GRIEFER, 1, "air", "chest", "player");
        items(200, GRIEFER, 1, 3, 9);
        List<ItemStep> steps = plan(by("Griefer"), false).items();
        // Rückwärts: Einlage in die neue Truhe (hinfällig), Herausgefallenes, der Diebstahl davor.
        assertEquals(
                List.of(ItemMove.NOTHING, ItemMove.PICK_UP, ItemMove.ADD), steps.stream().map(ItemStep::move).toList());
        assertEquals(5, plan(by("Griefer"), false).moved());
    }

    /** Eine unbeteiligte Zeile, damit es die Nummern für Welt und Truhe gibt. */
    private void items0(int away) throws SQLException {
        block(5_000, GRIEFER, 100 + away, "chest", "chest", "player");
        sql("UPDATE block_log SET undone = 5");
    }

    @Test
    void aChestWithThingsOfOthersIsNotRemoved() throws SQLException {
        block(500, GRIEFER, 1, "air", "chest", "player");
        block(500, ALEX, 50, "air", "stone", "player");
        sql("UPDATE block_log SET after_item = 1 WHERE x = 1");
        items(300, ALEX, 1, 3, 4);
        assertEquals(1, plan(by("Griefer"), false).kept());
        assertTrue(plan(by("Griefer"), false).isEmpty());
        assertEquals("air", plan(by("Griefer"), true).blocks().getFirst().target());
    }

    @Test
    void pistonsOnlyWhenTheBlockIsStillThere() throws SQLException {
        block(500, GRIEFER, 1, "gold_block", "air", "piston");
        block(400, GRIEFER, 2, "stone", "air", "player");
        List<BlockStep> steps = plan(by("Griefer"), false).blocks();
        assertEquals("air", steps.stream().filter(step -> step.spot().x() == 1).findFirst().orElseThrow().expect());
        assertNull(steps.stream().filter(step -> step.spot().x() == 2).findFirst().orElseThrow().expect());
    }

    @Test
    void openingADoorIsNoSwap() throws SQLException {
        block(500, GRIEFER, 1, "oak_door[open=false]", "oak_door[open=true]", "player");
        BlockStep step = plan(by("Griefer"), false).blocks().getFirst();
        assertFalse(step.swapped());
        assertEquals("oak_door[open=false]", step.target());
    }

    @Test
    void aHundredThousandPlacesTakeSeconds() throws SQLException {
        List<LogEntry> many = new java.util.ArrayList<>();
        for (int i = 0; i < 100_000; i++) {
            many.add(new LogEntry.BlockChange(
                    NOW - 1_000, GRIEFER, new Spot("world", i % 100, i / 10_000, i / 100 % 100), BlockAction.EXPLOSION,
                    "stone", "air", "tnt", null, null));
        }
        database.writeBatch(many);
        long start = System.nanoTime();
        assertEquals(100_000, plan(by("Griefer"), false).blocks().size());
        double seconds = (System.nanoTime() - start) / 1e9;
        System.out.println("100.000 Stellen in " + seconds + " s");
        assertTrue(seconds < 10, seconds + " s");
    }
}
