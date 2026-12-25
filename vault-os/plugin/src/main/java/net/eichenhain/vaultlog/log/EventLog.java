package net.eichenhain.vaultlog.log;

import java.util.function.Consumer;
import net.eichenhain.vaultlog.config.PluginSettings;

/**
 * Nimmt Ereignisse aus dem Spiel entgegen und reicht sie an den {@link LogWriter} weiter. Hier
 * entscheidet sich, was protokolliert wird ({@code logging.*}). Gelesen wird über
 * {@link LogQuery}. (Opus 5.6)
 */
public final class EventLog implements Consumer<LogEntry> {

    private final LogWriter writer;
    private final PluginSettings.Logging logging;

    public EventLog(LogWriter writer, PluginSettings.Logging logging) {
        this.writer = writer;
        this.logging = logging;
    }

    /**
     * Legt einen Eintrag in die Warteschlange, ohne auf die Datenbank zu warten.
     *
     * @param entry der Eintrag
     * @return {@code false}, wenn das zugehörige Protokoll in {@code logging.*} aus ist
     */
    public boolean record(LogEntry entry) {
        boolean wanted = switch (entry) {
            case LogEntry.BlockChange ignored -> logging.blockChanges();
            case LogEntry.EntityChange ignored -> logging.blockChanges();
            case LogEntry.Container ignored -> logging.containerAccess();
            case LogEntry.Chat ignored -> logging.chat();
            case LogEntry.CommandLine ignored -> logging.commands();
            case LogEntry.Movement ignored -> logging.movement();
            case LogEntry.Inventory ignored -> logging.inventorySnapshots();
            // Beitritte legen die Person an, auf die alle anderen Tabellen zeigen.
            case LogEntry.Join ignored -> true;
            case LogEntry.Leave ignored -> true;
            case LogEntry.Audit ignored -> true;
            case LogEntry.Rollback ignored -> true;
            case LogEntry.Undone ignored -> true;
            case LogEntry.Reborn ignored -> true;
        };
        if (wanted) {
            writer.enqueue(entry);
        }
        return wanted;
    }

    @Override
    public void accept(LogEntry entry) {
        record(entry);
    }
}
