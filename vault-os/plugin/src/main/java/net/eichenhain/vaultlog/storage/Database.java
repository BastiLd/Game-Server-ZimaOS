package net.eichenhain.vaultlog.storage;

import java.nio.file.Path;
import java.util.List;
import net.eichenhain.vaultlog.log.LogEntry;

/**
 * Der Zugang zur Datenbank. Startsystem ist SQLite, eine Datei im Plugin-Ordner; das Schema
 * steht in {@code docs/DB-SCHEMA.md} und {@code db/V001__init.sql}. Nur der Schreib-Thread des
 * {@code LogWriter} und Abfragen außerhalb des Haupt-Threads dürfen hier hinein
 * (Entscheidung 10). Der Treiber kommt erst mit der Logik. (Opus 5.5)
 */
public final class Database {

    /**
     * Öffnet die Datenbank und spielt fehlende Migrationen ein.
     *
     * @param file Pfad der Datenbankdatei, zum Beispiel {@code plugins/VaultLog/vaultlog.db}
     */
    public void open(Path file) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Schreibt einen Stapel Einträge in einer Transaktion.
     *
     * @param entries Einträge aus der Warteschlange
     * @return Anzahl der geschriebenen Zeilen
     */
    public int writeBatch(List<LogEntry> entries) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Löscht Zeilen einer Tabelle, deren Zeitspalte vor einer Grenze liegt.
     *
     * @param table Tabelle
     * @param timeColumn Zeitspalte, endet auf {@code _at}
     * @param beforeAt Grenze in Epoch-Millisekunden (UTC)
     * @return Anzahl der gelöschten Zeilen
     */
    public int deleteOlderThan(String table, String timeColumn, long beforeAt) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /** Schließt die Datenbank, nachdem der Schreib-Thread geleert ist. */
    public void close() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
