package net.eichenhain.vaultlog.log;

import java.util.List;
import java.util.UUID;

/**
 * Nimmt Ereignisse aus dem Spiel entgegen und reicht sie als {@link LogEntry} an den
 * {@link LogWriter} weiter. Hier entscheidet sich, was protokolliert wird
 * ({@code logging.*}); die Tabellen sind {@code sessions}, {@code chat_messages},
 * {@code commands}, {@code block_changes}, {@code container_access} und
 * {@code inventory_snapshots}. (Opus 5.5)
 */
public final class EventLog {

    /**
     * Legt einen Eintrag in die Warteschlange, ohne auf die Datenbank zu warten.
     *
     * @param entry der Eintrag
     * @return {@code false}, wenn das zugehörige Protokoll in {@code logging.*} aus ist
     */
    public boolean record(LogEntry entry) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Liest Einträge einer Tabelle für einen Zeitraum, zum Beispiel für den Online-Tracker.
     *
     * @param table Tabelle
     * @param playerUuid nur diese Person, {@code null} für alle
     * @param fromAt Beginn in Epoch-Millisekunden (UTC), einschließlich
     * @param toAt Ende in Epoch-Millisekunden (UTC), ausschließlich
     * @return die Einträge nach Zeit sortiert
     */
    public List<LogEntry> query(String table, UUID playerUuid, long fromAt, long toAt) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
