package net.eichenhain.vaultlog;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.logging.Level;
import java.util.stream.Collectors;
import net.eichenhain.vaultlog.api.WebInterface;
import net.eichenhain.vaultlog.commands.Inspector;
import net.eichenhain.vaultlog.commands.LookupService;
import net.eichenhain.vaultlog.commands.VaultLogCommand;
import net.eichenhain.vaultlog.config.PluginSettings;
import net.eichenhain.vaultlog.log.EventLog;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.replay.MovementSampler;
import net.eichenhain.vaultlog.rollback.InventoryService;
import net.eichenhain.vaultlog.rollback.RollbackService;
import net.eichenhain.vaultlog.storage.Database;
import net.eichenhain.vaultlog.storage.ItemCodec;
import net.eichenhain.vaultlog.storage.RetentionJob;
import net.eichenhain.vaultlog.watch.BlockListener;
import net.eichenhain.vaultlog.watch.BlockWatch;
import net.eichenhain.vaultlog.watch.CauseTracker;
import net.eichenhain.vaultlog.watch.ContainerWatch;
import net.eichenhain.vaultlog.watch.EntityListener;
import net.eichenhain.vaultlog.watch.InventorySnapshots;
import net.eichenhain.vaultlog.watch.PlayerListener;
import net.eichenhain.vaultlog.watch.TileData;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.event.Listener;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.scheduler.BukkitScheduler;

/**
 * Einstiegspunkt von VaultLog: öffnet die Datenbank, hängt die Beobachter ein und räumt beim
 * Ausschalten geordnet auf. (Opus 5.6)
 */
public final class VaultLogPlugin extends JavaPlugin {

    private static final int QUEUE_LIMIT = 1_000_000;
    private static final long HOUR = 3_600_000L;
    private static final List<String> HIDDEN = List.of(
            "login", "l", "log", "register", "reg", "changepassword", "changepass", "cp", "unregister", "2fa", "totp",
            "auth", "pin", "premium");

    private Database database;
    private LogWriter writer;
    private LookupService lookups;
    private MovementSampler movement;
    private BlockWatch blocks;
    private ContainerWatch containers;
    private PlayerListener people;
    private RollbackService rollbacks;
    private WebInterface web;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        PluginSettings settings = PluginSettings.fromMap(tree(getConfig()));
        String salt;
        Set<String> hidden;
        try {
            salt = salt(getDataPath().resolve("salt.txt"));
            hidden = hiddenCommands(getDataPath().resolve("hidden-commands.txt"));
            if (!Files.exists(getDataPath().resolve("web.yml"))) {
                saveResource("web.yml", false);
            }
            database = new Database(ItemCodec.PAPER);
            database.open(getDataPath().resolve("vaultlog.db"));
            closeOldSessions();
        } catch (IOException | SQLException failed) {
            getLogger().log(Level.SEVERE, "VaultLog kann nicht starten und zeichnet NICHT auf.", failed);
            getServer().getPluginManager().disablePlugin(this);
            return;
        }

        writer = new LogWriter(database, getLogger(), QUEUE_LIMIT);
        writer.start();
        EventLog log = new EventLog(writer, settings.logging());
        CauseTracker causes = new CauseTracker(getServer()::getCurrentTick);
        blocks = new BlockWatch(this, log);
        containers = new ContainerWatch(this, log);
        movement = new MovementSampler(log, settings.replay().sampleIntervalMs());
        InventorySnapshots inventories = new InventorySnapshots(log, settings.logging().inventorySnapshots());
        people = new PlayerListener(log, settings.logging(), inventories, movement, hidden, salt);
        lookups = new LookupService(this, database, writer, log);
        Inspector inspector = new Inspector(lookups);
        rollbacks = new RollbackService(this, lookups, log, blocks, containers);
        InventoryService saved = new InventoryService(this, lookups, log, inventories);

        listen(people);
        listen(inspector);
        listen(saved);
        if (settings.logging().blockChanges()) {
            TileData.prepare();
            BlockListener listener = new BlockListener(blocks, causes);
            listen(listener);
            listen(new EntityListener(log, listener, causes));
        }
        if (settings.logging().containerAccess()) {
            listen(containers);
        }
        web = WebInterface.start(
                this, getFile(), settings, database, writer, log, rollbacks, VaultLogCommand::exists, salt);
        VaultLogCommand command = new VaultLogCommand(
                this, lookups, inspector, rollbacks, saved, writer, database, web);
        getCommand("vaultlog").setExecutor(command);
        getCommand("vaultlog").setTabCompleter(command);

        BukkitScheduler timer = getServer().getScheduler();
        timer.runTaskTimer(this, () -> {
            causes.sweep();
            containers.tick();
        }, 100, 100);
        if (settings.logging().movement()) {
            long ticks = Math.max(1, Math.round(settings.replay().sampleIntervalMs() / 50.0));
            timer.runTaskTimer(this, () -> {
                long now = System.currentTimeMillis();
                getServer().getOnlinePlayers().forEach(player -> movement.sample(player, now));
            }, ticks, ticks);
        }
        if (settings.logging().inventorySnapshots()) {
            long ticks = settings.logging().inventorySnapshotIntervalMinutes() * 1_200L;
            timer.runTaskTimer(this, () -> getServer().getOnlinePlayers()
                    .forEach(player -> inventories.take(player, "interval", null)), ticks, ticks);
        }
        timer.runTaskTimer(this, this::heartbeat, 600, 600);
        timer.runTaskTimer(this, () -> cleanUp(settings.retention()), 6_000, 72_000);

        getServer().getOnlinePlayers().forEach(people::arrive);
        getLogger().info("Zeichnet auf in " + database.file().getFileName() + ". Im Spiel: /vl");
    }

    @Override
    public void onDisable() {
        if (writer == null) {
            return;
        }
        if (web != null) {
            web.stop();
        }
        rollbacks.close();
        blocks.flush();
        containers.finish();
        for (Player player : getServer().getOnlinePlayers()) {
            people.leave(player, "quit");
        }
        lookups.close();
        int lost = writer.drainAndStop(Duration.ofSeconds(30));
        if (lost > 0) {
            getLogger().severe(lost + " Einträge konnten nicht mehr gespeichert werden.");
        }
        try {
            database.close();
        } catch (SQLException failed) {
            getLogger().log(Level.WARNING, "Datenbank nicht sauber geschlossen", failed);
        }
    }

    private void listen(Listener listener) {
        getServer().getPluginManager().registerEvents(listener, this);
    }

    /** Nach einem Absturz: Offene Sitzungen enden beim letzten Lebenszeichen, nicht irgendwann. */
    private void closeOldSessions() throws SQLException {
        String alive = database.meta("last_alive");
        long until = alive == null ? 0 : Long.parseLong(alive);
        database.transaction(() -> database.update(
                "UPDATE sessions SET left_at = MAX(joined_at, ?) WHERE left_at IS NULL", until));
    }

    private void heartbeat() {
        long now = System.currentTimeMillis();
        writer.submit(() -> {
            database.transaction(() -> {
                database.meta("last_alive", String.valueOf(now));
                return null;
            });
            return false;
        });
    }

    /** Einmal am Tag, am liebsten nachts um vier; lief der Server da nicht, sobald es geht. */
    private void cleanUp(PluginSettings.Retention retention) {
        long now = System.currentTimeMillis();
        boolean night = LocalTime.now().getHour() == 4;
        writer.submit(() -> {
            String last = database.meta("last_cleanup");
            long since = last == null ? Long.MAX_VALUE : now - Long.parseLong(last);
            if (since > 26 * HOUR || (night && since > 2 * HOUR)) {
                database.transaction(() -> {
                    database.meta("last_cleanup", String.valueOf(now));
                    return null;
                });
                writer.submit(new RetentionJob(database, retention, now));
            }
            return false;
        });
    }

    private static String salt(Path file) throws IOException {
        if (!Files.exists(file)) {
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            Files.writeString(file, HexFormat.of().formatHex(random));
        }
        return Files.readString(file).strip();
    }

    private static Set<String> hiddenCommands(Path file) throws IOException {
        if (!Files.exists(file)) {
            Files.write(file, List.of(
                    "# Von diesen Befehlen wird nur der Name gespeichert, nie der Rest (Passwörter).",
                    "# Only the name of these commands is stored, never the rest (passwords)."), StandardCharsets.UTF_8);
            Files.write(file, HIDDEN, StandardCharsets.UTF_8, java.nio.file.StandardOpenOption.APPEND);
        }
        return Files.readAllLines(file, StandardCharsets.UTF_8).stream()
                .map(line -> line.strip().toLowerCase(Locale.ROOT))
                .filter(line -> !line.isEmpty() && !line.startsWith("#"))
                .map(line -> line.startsWith("/") ? line.substring(1) : line)
                .collect(Collectors.toUnmodifiableSet());
    }

    private static Map<String, Object> tree(ConfigurationSection section) {
        Map<String, Object> values = new TreeMap<>();
        for (String key : section.getKeys(false)) {
            Object value = section.get(key);
            values.put(key, value instanceof ConfigurationSection inner ? tree(inner) : value);
        }
        return values;
    }
}
