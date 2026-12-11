package net.eichenhain.vaultlog;

import net.kyori.adventure.text.Component;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * Einstiegspunkt von VaultLog und die einzige Klasse mit Verhalten. Sie legt beim Start die
 * {@code config.yml} an und meldet sich im Log, mehr nicht: keine Listener, keine Aufgaben,
 * keine Datenbank und kein Port (PLAN 13.3).
 *
 * <p>(Opus 5.5) Der Befehl {@code /vaultlog} aus der {@code plugin.yml} landet ohne eigenen
 * Executor hier in {@link #onCommand} und antwortet mit einer Zeile. Das Gerüst für die
 * späteren Unterbefehle steht in {@code commands/VaultLogCommand}.
 */
public final class VaultLogPlugin extends JavaPlugin {

    /** Antwort von {@code /vaultlog}, solange das Plugin ein Skelett ist. */
    static final String SKELETON_REPLY = "Skelett, noch keine Funktion.";

    @Override
    public void onEnable() {
        saveDefaultConfig();
        getLogger().info("VaultLog 0.1.0, Skelett geladen, keine Funktion aktiv");
    }

    @Override
    public void onDisable() {
        // Nichts zu tun: Das Skelett hat nichts geöffnet, was geschlossen werden müsste.
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        sender.sendMessage(Component.text(SKELETON_REPLY));
        return true;
    }
}
