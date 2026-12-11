package net.eichenhain.vaultlog.storage;

/**
 * Der nächtliche Löschauftrag (Entscheidung 8): räumt Protokolle nach den Fristen aus
 * {@code retention.*} auf. Akten und alles, worauf sie zeigen, bleiben ({@code case-files},
 * gesperrt). Betrifft unter anderem {@code chat_messages}, {@code position_blocks},
 * {@code block_changes} und {@code inventory_snapshots}. (Opus 5.5)
 */
public final class RetentionJob {

    /**
     * Ein Durchlauf: löscht je Tabelle alles, was älter als seine Frist ist.
     *
     * @param nowAt Bezugszeit in Epoch-Millisekunden (UTC)
     * @return Anzahl der gelöschten Zeilen über alle Tabellen
     */
    public long sweep(long nowAt) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
