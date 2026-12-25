package net.eichenhain.vaultlog.watch;

import io.papermc.paper.event.player.AsyncChatEvent;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;
import java.util.function.Consumer;
import java.util.regex.Pattern;
import net.eichenhain.vaultlog.config.PluginSettings;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.replay.MovementSampler;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.command.ConsoleCommandSender;
import org.bukkit.command.RemoteConsoleCommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerCommandPreprocessEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerRespawnEvent;
import org.bukkit.event.player.PlayerTeleportEvent;
import org.bukkit.event.server.ServerCommandEvent;

/** Beitritt, Verlassen, Chat und Befehle. (Opus 5.6) */
public final class PlayerListener implements Listener {

    private static final Pattern OWN = Pattern.compile("/(vaultlog:)?(vl|vaultlog)\\b", Pattern.CASE_INSENSITIVE);

    private final Consumer<LogEntry> log;
    private final PluginSettings.Logging logging;
    private final InventorySnapshots inventories;
    private final MovementSampler movement;
    private final Set<String> hiddenCommands;
    private final String salt;

    /**
     * @param hiddenCommands Befehle ohne Schrägstrich, deren Rest nie gespeichert wird (Passwörter)
     * @param salt Salz des Servers für die Hashes der IP-Adressen
     */
    public PlayerListener(
            Consumer<LogEntry> log, PluginSettings.Logging logging, InventorySnapshots inventories,
            MovementSampler movement, Set<String> hiddenCommands, String salt) {
        this.log = log;
        this.logging = logging;
        this.inventories = inventories;
        this.movement = movement;
        this.hiddenCommands = hiddenCommands;
        this.salt = salt;
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onJoin(PlayerJoinEvent event) {
        arrive(event.getPlayer());
    }

    /** Auch nach einem Neuladen des Plugins für alle, die schon da sind. */
    public void arrive(Player player) {
        Location at = player.getLocation();
        String address = player.getAddress() == null ? "" : player.getAddress().getAddress().getHostAddress();
        // Der Eintrag legt die Person in der Datenbank an, darum immer; die Sitzung nur, wenn erlaubt.
        log.accept(new LogEntry.Join(
                System.currentTimeMillis(), player.getUniqueId(), player.getName(),
                player.hasPermission("vaultlog.use"), hash(salt, address), version(player),
                logging.joinLeave() ? at.getWorld().getName() : null, at.getX(), at.getY(), at.getZ()));
        inventories.take(player, "join", null);
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onQuit(PlayerQuitEvent event) {
        String reason = switch (event.getReason()) {
            case KICKED -> "kick";
            case TIMED_OUT -> "timeout";
            default -> "quit";
        };
        leave(event.getPlayer(), reason);
    }

    public void leave(Player player, String reason) {
        movement.finish(player.getUniqueId());
        inventories.take(player, "leave", null);
        inventories.forget(player.getUniqueId());
        log.accept(new LogEntry.Leave(
                System.currentTimeMillis(), player.getUniqueId(), reason, cut(player.getClientBrandName(), 64)));
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onTeleport(PlayerTeleportEvent event) {
        // Kleine Rucke sind Korrekturen des Servers, kein Teleport.
        if (event.getFrom().getWorld() == event.getTo().getWorld()
                && event.getFrom().distanceSquared(event.getTo()) >= 16) {
            movement.jump(event.getPlayer().getUniqueId());
        }
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onRespawn(PlayerRespawnEvent event) {
        movement.jump(event.getPlayer().getUniqueId());
    }

    @EventHandler(priority = EventPriority.HIGHEST, ignoreCancelled = true)
    public void onDeath(PlayerDeathEvent event) {
        // Vor MONITOR, damit das Inventar noch da ist, wenn ein anderes Plugin es dann leert.
        inventories.take(event.getPlayer(), "event", "death");
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onChat(AsyncChatEvent event) {
        if (logging.chat()) {
            log.accept(new LogEntry.Chat(
                    System.currentTimeMillis(), event.getPlayer().getUniqueId(), "global",
                    PlainTextComponentSerializer.plainText().serialize(event.message())));
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onCommand(PlayerCommandPreprocessEvent event) {
        // Eigene Suchen stehen schon im Audit-Log.
        if (logging.commands() && !OWN.matcher(event.getMessage()).lookingAt()) {
            log.accept(new LogEntry.CommandLine(
                    System.currentTimeMillis(), event.getPlayer().getUniqueId(), hide(event.getMessage())));
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onConsole(ServerCommandEvent event) {
        boolean console = event.getSender() instanceof ConsoleCommandSender
                || event.getSender() instanceof RemoteConsoleCommandSender;
        if (logging.commands() && console) {
            log.accept(new LogEntry.CommandLine(System.currentTimeMillis(), null, hide("/" + event.getCommand())));
        }
    }

    /** Aus {@code /login geheim} wird {@code /login ***}. */
    String hide(String line) {
        return hide(line, hiddenCommands);
    }

    static String hide(String line, Set<String> hidden) {
        int space = line.indexOf(' ');
        if (space < 0) {
            return line;
        }
        String name = line.substring(0, space).replaceFirst("^/+", "").toLowerCase(Locale.ROOT);
        String bare = name.substring(name.indexOf(':') + 1);
        return hidden.contains(bare) ? line.substring(0, space) + " ***" : line;
    }

    /** SHA-256 mit Salz: Zwei Anmeldungen lassen sich vergleichen, die Adresse nicht zurückrechnen. */
    public static String hash(String salt, String address) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest((salt + address).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    @SuppressWarnings("deprecation")
    private static String version(Player player) {
        int client = player.getProtocolVersion();
        int server = Bukkit.getUnsafe().getProtocolVersion();
        return client <= 0 || client == server ? cut(Bukkit.getMinecraftVersion(), 16) : "protocol " + client;
    }

    private static String cut(String text, int length) {
        return text == null || text.length() <= length ? text : text.substring(0, length);
    }
}
