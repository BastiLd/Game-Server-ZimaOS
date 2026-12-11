package net.eichenhain.vaultlog.commands;

import java.util.List;
import org.bukkit.command.CommandSender;

/**
 * Die Unterbefehle von {@code /vaultlog} (Kurzform {@code /vl}), das Gegenstück zur Konsole
 * des Dashboards. Rechte aus der {@code plugin.yml}: {@code vaultlog.use}, {@code .radar},
 * {@code .replay}, {@code .lockdown}, {@code .vanish}, {@code .admin}. Solange das Plugin ein
 * Skelett ist, antwortet {@code VaultLogPlugin} selbst mit einer Zeile. (Opus 5.5)
 */
public final class VaultLogCommand {

    /**
     * Führt einen Unterbefehl aus, zum Beispiel {@code radar}, {@code lockdown <name>},
     * {@code vanish} oder {@code auth <code>}.
     *
     * @param sender wer den Befehl eingibt
     * @param args Unterbefehl und Argumente
     * @return {@code true}, wenn der Befehl erkannt wurde
     */
    public boolean execute(CommandSender sender, String[] args) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Vorschläge für die Tab-Vervollständigung.
     *
     * @param sender wer tippt
     * @param args bisher eingegebene Argumente
     * @return passende Vorschläge
     */
    public List<String> complete(CommandSender sender, String[] args) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
