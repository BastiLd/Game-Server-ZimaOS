package net.eichenhain.vaultlog.watch;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Consumer;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogEntry.BlockAction;
import net.eichenhain.vaultlog.log.LogEntry.ContainerAction;
import net.eichenhain.vaultlog.log.Spot;
import org.bukkit.Material;
import org.bukkit.block.Block;
import org.bukkit.block.BlockState;
import org.bukkit.block.Container;
import org.bukkit.block.ShulkerBox;
import org.bukkit.block.data.BlockData;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.Plugin;

/**
 * Vergleicht Blöcke vor und nach einem Ereignis. Ein Ereignis sagt nur, was der Server vorhat;
 * was wirklich daraus wurde (Wasser statt Luft, zweite Türhälfte, abgebrochen durch ein anderes
 * Plugin), steht erst danach in der Welt. Darum wird das Vorher sofort festgehalten und das
 * Nachher am Anfang des nächsten Ticks gelesen. Nur was sich geändert hat, wird protokolliert.
 * Nur im Haupt-Thread. (Opus 5.6)
 */
public final class BlockWatch {

    private static final int TEXT_CACHE = 20_000;

    private record Pending(
            Block block, BlockData before, ItemStack tile, ItemStack[] contents, String container,
            BlockAction action, UUID player, String source, long at) {}

    private final Plugin plugin;
    private final Consumer<LogEntry> log;
    private final Map<Spot, Pending> pending = new LinkedHashMap<>();
    private final Map<BlockData, String> texts = new HashMap<>();
    private boolean scheduled;

    public BlockWatch(Plugin plugin, Consumer<LogEntry> log) {
        this.plugin = plugin;
        this.log = log;
    }

    /** Dieser Block ändert sich gleich; das Vorher steht noch in der Welt. */
    public void expect(Block block, BlockAction action, UUID player, String source) {
        expect(block, block.getBlockData(), null, action, player, source);
    }

    /** Dieser Block hat sich gerade geändert; {@code before} ist sein alter Zustand. */
    public void changed(BlockState before, BlockAction action, UUID player, String source) {
        expect(before.getBlock(), before.getBlockData(), before, action, player, source);
    }

    /** Wie {@link #expect}, aber das Nachher steht erst nach einigen Ticks fest (Kolben). */
    public void later(Block block, BlockAction action, UUID player, String source, int ticks) {
        Pending change = new Pending(
                block, block.getBlockData(), TileData.capture(block), null, null, action, player, source,
                System.currentTimeMillis());
        plugin.getServer().getScheduler().runTaskLater(plugin, () -> finish(
                Spot.of(block), change, block.getBlockData(), TileData.capture(block)), ticks);
    }

    private void expect(
            Block block, BlockData before, BlockState state, BlockAction action, UUID player, String source) {
        Spot spot = Spot.of(block);
        Pending earlier = pending.get(spot);
        if (earlier != null) {
            if (earlier.before().equals(before)) {
                // Dasselbe Geschehen, zweimal gemeldet. Die erste Meldung gilt, außer die zweite weiß
                // mehr: Aus "klickte TNT an" wird "zündete es", aus "unbekannt" wird eine Person.
                boolean knowsMore = earlier.player() == null
                        ? player != null
                        : player != null && earlier.action() == BlockAction.STATE && action != BlockAction.STATE;
                if (!knowsMore) {
                    return;
                }
                pending.remove(spot);
            } else {
                pending.remove(spot);
                finish(spot, earlier, before, null);
            }
        }
        ItemStack tile = state == null ? TileData.capture(block) : TileData.capture(state);
        ItemStack[] contents = null;
        String container = null;
        if (tile != null && action != BlockAction.STATE) {
            BlockState full = state == null ? block.getState() : state;
            if (full instanceof Container box && !(full instanceof ShulkerBox)) {
                contents = box.getSnapshotInventory().getContents();
                container = name(before.getMaterial());
            }
        }
        pending.put(spot, new Pending(
                block, before, tile, contents, container, action, player, source, System.currentTimeMillis()));
        if (!scheduled && plugin.isEnabled()) {
            scheduled = true;
            plugin.getServer().getScheduler().runTask(plugin, this::flush);
        }
    }

    /** Liest das Nachher aller offenen Blöcke. */
    public void flush() {
        scheduled = false;
        if (pending.isEmpty()) {
            return;
        }
        Map<Spot, Pending> done = new LinkedHashMap<>(pending);
        pending.clear();
        done.forEach((spot, change) ->
                finish(spot, change, change.block().getBlockData(), TileData.capture(change.block())));
    }

    private void finish(Spot spot, Pending change, BlockData after, ItemStack tileAfter) {
        if (change.before().equals(after) && Objects.equals(change.tile(), tileAfter)) {
            return;
        }
        log.accept(new LogEntry.BlockChange(
                change.at(), change.player(), spot, change.action(), text(change.before()), text(after),
                change.source(), change.tile(), tileAfter));
        if (change.contents() != null && after.getMaterial() != change.before().getMaterial()) {
            for (int slot = 0; slot < change.contents().length; slot++) {
                ItemStack item = change.contents()[slot];
                if (item != null && !item.isEmpty()) {
                    log.accept(new LogEntry.Container(
                            change.at(), change.player(), spot, change.container(), ContainerAction.SPILL, slot,
                            item.clone(), item.getAmount(), change.source()));
                }
            }
        }
    }

    /** Zustand als Text ohne den Vorsatz {@code minecraft:}. */
    String text(BlockData data) {
        String known = texts.get(data);
        if (known == null) {
            known = data.getAsString();
            if (known.startsWith("minecraft:")) {
                known = known.substring("minecraft:".length());
            }
            if (texts.size() >= TEXT_CACHE) {
                texts.clear();
            }
            texts.put(data.clone(), known);
        }
        return known;
    }

    static String name(Material material) {
        return material.getKey().getKey();
    }
}
