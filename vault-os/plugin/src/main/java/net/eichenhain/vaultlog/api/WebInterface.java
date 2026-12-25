package net.eichenhain.vaultlog.api;

import java.io.File;
import java.io.IOException;
import java.nio.file.Path;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.logging.Level;
import net.eichenhain.vaultlog.config.PluginSettings;
import net.eichenhain.vaultlog.log.EventLog;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.rollback.RollbackService;
import net.eichenhain.vaultlog.security.AuditLog;
import net.eichenhain.vaultlog.security.SessionGuard;
import net.eichenhain.vaultlog.security.TwoFactorService;
import net.eichenhain.vaultlog.storage.Database;
import net.eichenhain.vaultlog.text.Messages;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import org.bukkit.OfflinePlayer;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.plugin.Plugin;
import org.bukkit.scheduler.BukkitScheduler;

/**
 * Hält die Weboberfläche zusammen: Webserver, Anmeldungen und laufende Messwerte. Klappt etwas
 * davon nicht, zeichnet das Plugin trotzdem weiter auf. (Opus 5.6)
 */
public final class WebInterface {

    private static final long RIGHTS_TICKS = 100;
    private static final long WEIGH_TICKS = 12_000;

    private final Plugin plugin;
    private final WebSettings settings;
    private final SessionGuard sessions;
    private final TwoFactorService pins;
    private final LiveView live;
    private final WebReader reader;
    private final ApiServer server;
    /** {@code null}, wenn Browser nur über den eigenen Port kommen. */
    private final GamePort door;

    private WebInterface(
            Plugin plugin, WebSettings settings, SessionGuard sessions, TwoFactorService pins, LiveView live,
            WebReader reader, ApiServer server, GamePort door) {
        this.plugin = plugin;
        this.settings = settings;
        this.sessions = sessions;
        this.pins = pins;
        this.live = live;
        this.reader = reader;
        this.server = server;
        this.door = door;
    }

    /**
     * Startet die Oberfläche.
     *
     * @param jar das Jar des Plugins, in dem die Dateien der Oberfläche liegen
     * @return {@code null}, wenn sie ausgeschaltet ist oder nicht starten konnte
     */
    public static WebInterface start(
            Plugin plugin, File jar, PluginSettings config, Database database, LogWriter writer, EventLog log,
            RollbackService rollbacks, Predicate<String> isMaterial, String salt) {
        WebSettings settings = WebSettings.read(plugin.getDataPath().resolve("web.yml"));
        if (!settings.enabled()) {
            return null;
        }
        PluginSettings.Security security = config.security();
        SessionGuard sessions =
                new SessionGuard(Duration.ofMinutes(security.sessionTimeoutMinutes()), System::currentTimeMillis);
        TwoFactorService pins = new TwoFactorService(database, writer, security, System::currentTimeMillis);
        LiveView live = new LiveView(plugin, writer, database, config.serverName());
        WebReader reader = new WebReader(database, writer);
        Api api = new Api(
                plugin, reader, live, sessions, pins, new AuditLog(log), rollbacks, isMaterial, security.pinLength(), salt);
        try {
            ApiServer server = ApiServer.create(plugin.getLogger(), jar, api::answer);
            server.start(settings.address(), settings.port());
            GamePort door = settings.gamePort() ? door(plugin, settings, server) : null;
            WebInterface web = new WebInterface(plugin, settings, sessions, pins, live, reader, server, door);
            web.keepUp();
            plugin.getLogger().info("Weboberfläche auf " + settings.address() + ":" + settings.port()
                    + (door == null ? "" : " und auf dem Port des Spiels") + ". Anmelden im Spiel: /vl web");
            return web;
        } catch (IOException | LinkageError failed) {
            // LinkageError: ein beschnittenes Java ohne das Modul jdk.httpserver.
            reader.close();
            plugin.getLogger().log(Level.WARNING, "Die Weboberfläche startet nicht (Port " + settings.port()
                    + " schon belegt?). Aufgezeichnet wird trotzdem. Grund: " + failed);
            return null;
        }
    }

    private static GamePort door(Plugin plugin, WebSettings settings, ApiServer server) {
        GamePort door = new GamePort(settings.inside());
        try {
            door.open();
            server.guests(door::guest);
            return door;
        } catch (ReflectiveOperationException | LinkageError unknown) {
            plugin.getLogger().log(Level.WARNING, "game-port geht mit dieser Server-Version nicht. In der web.yml"
                    + " stattdessen address: 0.0.0.0 setzen und Port " + settings.port() + " freigeben. Grund: " + unknown);
            return null;
        }
    }

    private void keepUp() {
        BukkitScheduler timer = plugin.getServer().getScheduler();
        timer.runTaskTimer(plugin, live::measure, 20, LiveView.STEP_MS / 50);
        timer.runTaskTimer(plugin, this::refreshRights, RIGHTS_TICKS, RIGHTS_TICKS);
        timer.runTaskTimer(plugin, () -> {
            Map<String, Path> worlds = new HashMap<>();
            for (World world : plugin.getServer().getWorlds()) {
                worlds.put(world.getName(), world.getWorldFolder().toPath());
            }
            timer.runTaskAsynchronously(plugin, () -> live.weigh(worlds));
        }, 60, WEIGH_TICKS);
    }

    /** Wer im Spiel sein Recht verliert oder gebannt wird, ist wenige Sekunden später auch hier draußen. */
    private void refreshRights() {
        for (UUID person : sessions.people()) {
            Player player = plugin.getServer().getPlayer(person);
            if (player != null) {
                if (player.hasPermission(Api.WEB)) {
                    sessions.refresh(Api.staff(player));
                } else {
                    sessions.closeAll(person);
                }
            } else if (plugin.getServer().getOfflinePlayer(person).isBanned()) {
                sessions.closeAll(person);
            }
        }
    }

    /** Schickt einer Person ihren Link. Er gilt fünf Minuten und nur einmal. */
    public void invite(Player player) {
        Messages messages = Messages.of(player);
        if (!server.complete()) {
            player.sendMessage(messages.get("prefix").append(messages.get("web.no-files")));
            return;
        }
        // Hinter dem # bleibt der Schlüssel im Browser und landet in keinem Protokoll eines Proxys.
        String link = settings.base(player.getVirtualHost()) + "/#login=" + sessions.invite(Api.staff(player));
        player.sendMessage(messages.get("prefix").append(messages.get("web.link")
                .clickEvent(ClickEvent.openUrl(link))
                .hoverEvent(HoverEvent.showText(messages.get("web.hover")))));
        player.sendMessage(messages.get("web.once"));
        if (settings.publicUrl().isEmpty() && settings.local()) {
            player.sendMessage(messages.get("web.local"));
        }
    }

    /** Vergisst die PIN einer Person und wirft sie hinaus. Nur für die Konsole. */
    public void reset(String name) {
        pins.forget(name);
        OfflinePlayer person = plugin.getServer().getOfflinePlayerIfCached(name);
        if (person != null) {
            sessions.closeAll(person.getUniqueId());
        }
    }

    public void stop() {
        if (door != null) {
            door.close();
        }
        server.stop();
        reader.close();
    }
}
