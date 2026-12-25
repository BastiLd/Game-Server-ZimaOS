package net.eichenhain.vaultlog.rollback;

import io.papermc.paper.math.Position;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import net.eichenhain.vaultlog.commands.LookupService;
import net.eichenhain.vaultlog.commands.LookupService.Read;
import net.eichenhain.vaultlog.log.EventLog;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.rollback.RollbackPlan.BlockStep;
import net.eichenhain.vaultlog.text.Messages;
import net.eichenhain.vaultlog.watch.BlockWatch;
import net.eichenhain.vaultlog.watch.ContainerWatch;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.block.data.BlockData;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.plugin.Plugin;

/**
 * Zurücksetzen in zwei Schritten: Erst zeigt eine Vorschau nur der eigenen Person, wie es danach
 * aussähe, dann bestätigt sie. Jedes Zurücksetzen lässt sich mit {@code /vl undo} zurücknehmen.
 * (Opus 5.6)
 */
public final class RollbackService {

    private static final UUID CONSOLE = new UUID(0, 0);
    /** So viele Geisterblöcke zeigt die Vorschau höchstens, in dieser Entfernung. */
    private static final int GHOSTS = 30_000;
    private static final int SIGHT = 128;
    private static final long PATIENCE_TICKS = 2 * 60 * 20;

    /** @param undo Nummer des Zurücksetzens, das ungeschehen gemacht wird, sonst 0 */
    private record Request(String text, Read<RollbackPlan> plan, long undo) {}

    private static final class Preview {
        final Request request;
        final World world;
        final Map<Position, BlockData> ghosts = new HashMap<>();

        Preview(Request request, World world) {
            this.request = request;
            this.world = world;
        }
    }

    private final Plugin plugin;
    private final LookupService lookups;
    private final EventLog log;
    private final BlockWatch blocks;
    private final ContainerWatch containers;
    private final Map<UUID, Preview> previews = new HashMap<>();
    /** Sperrt ein zweites Zurücksetzen, solange eines rechnet oder läuft. */
    private boolean busy;
    private RollbackTask running;

    public RollbackService(
            Plugin plugin, LookupService lookups, EventLog log, BlockWatch blocks, ContainerWatch containers) {
        this.plugin = plugin;
        this.lookups = lookups;
        this.log = log;
        this.blocks = blocks;
        this.containers = containers;
    }

    /**
     * Rechnet aus, was sich ändern würde, und zeigt es.
     *
     * @param now Zeitpunkt des Befehls; endet die Suche dort, zählt bis zum Bestätigen auch Neues mit
     * @param back {@code false}, um Zurückgesetztes wiederherzustellen
     * @param text die Suche, wie sie eingetippt wurde
     */
    public void preview(CommandSender sender, LogQuery query, long now, boolean back, boolean force, String text) {
        preview(sender, new Request(
                (back ? "rollback " : "restore ") + text,
                connection -> {
                    LogQuery current = query.toAt() == now ? query.until(System.currentTimeMillis()) : query;
                    return back
                            ? RollbackPlan.rollback(connection, current, force)
                            : RollbackPlan.restore(connection, current, force);
                },
                0));
    }

    /** Vorschau für das letzte Zurücksetzen, das noch gilt. */
    public void undo(CommandSender sender) {
        if (isBusy(sender)) {
            return;
        }
        busy = true;
        settle();
        lookups.read(Duration.ofSeconds(30), connection -> {
            try (PreparedStatement statement = connection.prepareStatement(
                            // Nach einem Absturz steht keine Zahl da, erledigte Zeilen gibt es trotzdem.
                            "SELECT id, query FROM rollbacks r WHERE reverted = 0 AND (blocks + items + entities > 0"
                                    + " OR EXISTS (SELECT 1 FROM block_log WHERE undone <> 0 AND undone = r.id)"
                                    + " OR EXISTS (SELECT 1 FROM container_log WHERE undone <> 0 AND undone = r.id)"
                                    + " OR EXISTS (SELECT 1 FROM entity_log WHERE undone <> 0 AND undone = r.id))"
                                    + " ORDER BY id DESC LIMIT 1");
                    ResultSet row = statement.executeQuery()) {
                if (!row.next()) {
                    return null;
                }
                long id = row.getLong(1);
                return new Request("undo " + row.getString(2), reader -> RollbackPlan.undo(reader, id), id);
            }
        }, (request, problem) -> {
            busy = false;
            if (problem != null) {
                tell(sender, "failed");
            } else if (request == null) {
                tell(sender, "rollback.no-undo");
            } else {
                preview(sender, request);
            }
        });
    }

    private void preview(CommandSender sender, Request request) {
        if (isBusy(sender)) {
            return;
        }
        cancel(sender, false);
        busy = true;
        tell(sender, "rollback.counting");
        settle();
        lookups.read(Duration.ofSeconds(30), request.plan(), (plan, problem) -> {
            busy = false;
            if (problem != null) {
                tell(sender, problem instanceof RollbackPlan.TooMuch ? "rollback.too-much" : "failed");
                return;
            }
            Messages messages = Messages.of(sender);
            if (plan.isEmpty()) {
                tell(sender, plan.kept() > 0 ? "rollback.only-kept" : "nothing", number("kept", plan.kept()));
                return;
            }
            Player player = sender instanceof Player person && person.isOnline() ? person : null;
            Preview preview = new Preview(request, player == null ? null : player.getWorld());
            previews.put(id(sender), preview);
            if (player != null) {
                haunt(player, plan, preview);
            }
            plugin.getServer().getScheduler().runTaskLater(plugin, () -> {
                if (previews.get(id(sender)) == preview) {
                    cancel(sender, false);
                    tell(sender, "rollback.expired");
                }
            }, PATIENCE_TICKS);

            sender.sendMessage(messages.get("prefix").append(messages.get(
                    request.undo() != 0 ? "rollback.preview.undo" : plan.back() ? "rollback.preview" : "rollback.preview.restore",
                    number("blocks", plan.blocks().size()), number("items", plan.moved()),
                    number("entities", plan.entities().size()))));
            if (plan.kept() > 0) {
                sender.sendMessage(messages.get(
                        request.undo() != 0 ? "rollback.kept.undo" : "rollback.kept", number("kept", plan.kept())));
            }
            if (!preview.ghosts.isEmpty()) {
                sender.sendMessage(messages.get("rollback.ghosts"));
            }
            sender.sendMessage(button(messages, "rollback.confirm", "/vaultlog confirm")
                    .append(Component.text("  ")).append(button(messages, "rollback.cancel", "/vaultlog cancel")));
        });
    }

    /** Zeigt nur dieser Person die Blöcke, wie sie danach wären. Die Welt bleibt unberührt. */
    private void haunt(Player player, RollbackPlan plan, Preview preview) {
        Restorer restorer = new Restorer();
        Location eye = player.getLocation();
        String world = preview.world.getName();
        for (BlockStep step : plan.blocks()) {
            Spot spot = step.spot();
            if (preview.ghosts.size() >= GHOSTS) {
                break;
            }
            if (!spot.world().equals(world) || Math.abs(spot.x() - eye.getBlockX()) > SIGHT
                    || Math.abs(spot.z() - eye.getBlockZ()) > SIGHT) {
                continue;
            }
            BlockData data = restorer.target(step);
            if (data != null) {
                preview.ghosts.put(Position.block(spot.x(), spot.y(), spot.z()), data);
            }
        }
        if (!preview.ghosts.isEmpty()) {
            player.sendMultiBlockChange(preview.ghosts);
        }
    }

    /** Führt die Vorschau dieser Person aus. Gerechnet wird neu, falls inzwischen jemand baute. */
    public void confirm(CommandSender sender) {
        Preview preview = previews.get(id(sender));
        if (preview == null) {
            tell(sender, "rollback.no-preview");
            return;
        }
        if (isBusy(sender)) {
            return;
        }
        cancel(sender, false);
        Request request = preview.request;
        busy = true;
        settle();
        lookups.read(Duration.ofSeconds(30), request.plan(), (plan, problem) -> {
            if (problem != null) {
                busy = false;
                tell(sender, "failed");
                return;
            }
            long start = System.currentTimeMillis();
            UUID actor = sender instanceof Player player ? player.getUniqueId() : null;
            String text = request.text().length() > 240 ? request.text().substring(0, 240) : request.text();
            log.record(new LogEntry.Audit(start, actor, "log.rollback", cut(text), true));
            if (plan.back()) {
                log.record(new LogEntry.Rollback(start, actor, text, 0, 0, 0, false));
            }
            running = new RollbackTask(plugin, plan, start, log, containers::refresh, result -> {
                running = null;
                busy = false;
                if (plan.back()) {
                    log.record(new LogEntry.Rollback(
                            start, actor, text, result.blocks(), result.items(), result.entities(), false));
                } else if (request.undo() != 0) {
                    log.record(new LogEntry.Rollback(
                            request.undo(), actor, text, result.blocks(), result.items(), result.entities(), true));
                }
                tell(sender, "rollback.done",
                        number("blocks", result.blocks()), number("items", result.items()),
                        number("entities", result.entities()),
                        Placeholder.unparsed("seconds", String.format(
                                java.util.Locale.ROOT, "%.1f", (System.currentTimeMillis() - start) / 1000.0)));
                Messages messages = Messages.of(sender);
                if (result.kept() > 0) {
                    sender.sendMessage(messages.get("rollback.stayed", number("kept", result.kept())));
                }
                if (result.failed() > 0) {
                    sender.sendMessage(messages.get("rollback.missed", number("failed", result.failed())));
                }
                if (plan.back()) {
                    sender.sendMessage(button(messages, "rollback.undo", "/vaultlog undo"));
                }
            });
            running.start();
        });
    }

    /** Verwirft die Vorschau und zeigt wieder die echte Welt. */
    public void cancel(CommandSender sender, boolean aloud) {
        Preview preview = previews.remove(id(sender));
        if (preview != null && sender instanceof Player player && player.isOnline()
                && player.getWorld().equals(preview.world)) {
            Map<Position, BlockData> real = new HashMap<>();
            for (Position at : preview.ghosts.keySet()) {
                if (preview.world.isChunkLoaded(at.blockX() >> 4, at.blockZ() >> 4)) {
                    real.put(at, preview.world.getBlockData(at.blockX(), at.blockY(), at.blockZ()));
                }
            }
            if (!real.isEmpty()) {
                player.sendMultiBlockChange(real);
            }
        }
        if (aloud) {
            tell(sender, preview == null ? "rollback.no-preview" : "rollback.cancelled");
        }
    }

    /** Für die Weboberfläche: woran eine Person gerade ist. */
    public enum State { IDLE, COUNTING, WAITING, RUNNING }

    public State state(UUID player) {
        return running != null ? State.RUNNING : previews.containsKey(player) ? State.WAITING
                : busy ? State.COUNTING : State.IDLE;
    }

    public void forget(UUID player) {
        previews.remove(player);
    }

    /** Beim Ausschalten: hält an der nächsten sauberen Stelle an. */
    public void close() {
        if (running != null) {
            running.stop();
            plugin.getLogger().warning("Ein Zurücksetzen wurde unterbrochen. Derselbe Befehl erledigt den Rest.");
        }
    }

    /** Was in diesem Tick geschah, soll schon in der Warteschlange liegen. */
    private void settle() {
        blocks.flush();
        containers.publish();
    }

    private boolean isBusy(CommandSender sender) {
        if (busy) {
            tell(sender, "rollback.busy");
        }
        return busy;
    }

    private static Component button(Messages messages, String key, String command) {
        return messages.get(key).clickEvent(ClickEvent.runCommand(command))
                .hoverEvent(HoverEvent.showText(Component.text(command)));
    }

    private static TagResolver number(String name, int value) {
        return Placeholder.unparsed(name, String.format(java.util.Locale.GERMANY, "%,d", value));
    }

    private static void tell(CommandSender sender, String key, TagResolver... values) {
        Messages messages = Messages.of(sender);
        sender.sendMessage(messages.get("prefix").append(messages.get(key, values)));
    }

    private static UUID id(CommandSender sender) {
        return sender instanceof Player player ? player.getUniqueId() : CONSOLE;
    }

    private static String cut(String text) {
        return text.length() <= 160 ? text : text.substring(0, 160);
    }
}
