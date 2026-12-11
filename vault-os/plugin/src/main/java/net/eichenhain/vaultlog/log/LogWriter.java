package net.eichenhain.vaultlog.log;

import java.time.Duration;

/**
 * Die Warteschlange zwischen Spiel und Datenbank (Entscheidung 10). Der Haupt-Thread legt nur
 * ab, ein eigener Schreib-Thread speichert gebündelt über {@code storage/Database}. Beim
 * Ausschalten wird die Warteschlange noch geleert. Betrifft alle Protokolltabellen. (Opus 5.5)
 */
public final class LogWriter {

    /** Startet den Schreib-Thread. Wird erst mit der Logik aus {@code onEnable} aufgerufen. */
    public void start() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Legt einen Eintrag ab. Darf den Aufrufer nie blockieren.
     *
     * @param entry der Eintrag
     */
    public void enqueue(LogEntry entry) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Anzahl der Einträge, die noch nicht gespeichert sind, für den Task-Manager.
     *
     * @return Länge der Warteschlange
     */
    public int pending() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Schreibt alles Ausstehende und beendet den Schreib-Thread.
     *
     * @param timeout so lange wird höchstens gewartet
     * @return Anzahl der Einträge, die nicht mehr gespeichert werden konnten
     */
    public int drainAndStop(Duration timeout) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
