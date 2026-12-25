package net.eichenhain.vaultlog.storage;

import java.sql.SQLException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import net.eichenhain.vaultlog.config.PluginSettings;
import net.eichenhain.vaultlog.log.LogWriter;

/**
 * Der nächtliche Löschauftrag (Entscheidung 8): räumt Protokolle nach den Fristen aus
 * {@code retention.*} auf, in der Reihenfolge aus {@code docs/DB-SCHEMA.md}. Zeilen, auf die
 * eine Akte zeigt, bleiben. Er läuft im Schreib-Thread in kleinen Schritten zwischen den
 * Stapeln, damit das Protokollieren nicht wartet. (Opus 5.6)
 */
public final class RetentionJob implements LogWriter.Job {

    private static final int CHUNK = 2_000;
    private static final long DAY = 86_400_000L;

    private record Step(String sql, Long before) {}

    private final Database database;
    private final Deque<Step> steps = new ArrayDeque<>();
    private long deleted;

    public RetentionJob(Database database, PluginSettings.Retention retention, long nowAt) {
        this.database = database;
        long chat = nowAt - retention.chatDays() * DAY;
        long movement = nowAt - retention.movementDays() * DAY;
        long inventory = nowAt - retention.inventorySnapshotDays() * DAY;
        long blocks = nowAt - retention.blockLogDays() * DAY;
        List<Step> plan = new ArrayList<>();
        plan.add(old("voice_events", "started_at", " AND case_id IS NULL", chat));
        plan.add(old("chat_messages", "at", " AND case_id IS NULL", chat));
        plan.add(old("commands", "at", "", chat));
        plan.add(old("position_blocks", "minute_at", "", movement));
        plan.add(old("vanish_events", "at", "", movement));
        plan.add(old("inventory_snapshots", "at", "", inventory));
        plan.add(old("block_log", "at", "", blocks));
        plan.add(old("container_log", "at", "", blocks));
        plan.add(old("entity_log", "at", "", blocks));
        plan.add(new Step(
                "DELETE FROM log_items WHERE id IN (SELECT i.id FROM log_items i"
                        + " WHERE NOT EXISTS (SELECT 1 FROM container_log c WHERE c.item_id = i.id)"
                        + " AND NOT EXISTS (SELECT 1 FROM entity_log e WHERE e.item_id = i.id)"
                        + " AND NOT EXISTS (SELECT 1 FROM block_log b WHERE b.before_item = i.id)"
                        + " AND NOT EXISTS (SELECT 1 FROM block_log b WHERE b.after_item = i.id)"
                        + " LIMIT " + CHUNK + ")",
                null));
        steps.addAll(plan);
    }

    private static Step old(String table, String time, String keep, long before) {
        return new Step(
                "DELETE FROM " + table + " WHERE rowid IN (SELECT rowid FROM " + table + " WHERE " + time + " < ?"
                        + keep + " LIMIT " + CHUNK + ")",
                before);
    }

    /** Ein kleiner Schritt. {@code true}, solange noch etwas zu tun ist. */
    @Override
    public boolean step() throws SQLException {
        Step step = steps.peek();
        if (step == null) {
            database.shrink(2_000);
            return false;
        }
        int gone = database.transaction(
                () -> step.before() == null ? database.update(step.sql()) : database.update(step.sql(), step.before()));
        deleted += gone;
        if (step.before() == null && gone > 0) {
            // Sofort vergessen: Der nächste Stapel darf kein gelöschtes Item verwenden.
            database.forgetItems();
        }
        if (gone < CHUNK) {
            steps.poll();
        }
        return true;
    }

    /**
     * Ein ganzer Durchlauf am Stück, für Tests und den Aufruf ohne Warteschlange.
     *
     * @return Anzahl der gelöschten Zeilen über alle Tabellen
     */
    public long sweep() throws SQLException {
        while (step()) {
            // weiter
        }
        return deleted;
    }
}
