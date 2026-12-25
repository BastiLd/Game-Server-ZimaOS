package net.eichenhain.vaultlog.commands;

import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Area;
import net.eichenhain.vaultlog.log.LogQuery.Kind;
import net.eichenhain.vaultlog.log.Spot;
import org.bukkit.block.Block;
import org.bukkit.block.BlockState;
import org.bukkit.block.Chest;
import org.bukkit.block.Container;
import org.bukkit.block.DoubleChest;
import org.bukkit.entity.Player;
import org.bukkit.event.Event;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.inventory.EquipmentSlot;

/**
 * Nachsehen im Spiel: Wer den Modus anhat, verändert mit Klicks nichts, sondern sieht die
 * Geschichte des Blocks. (Opus 5.6)
 */
public final class Inspector implements Listener {

    private final LookupService lookups;
    private final Set<UUID> active = new HashSet<>();

    public Inspector(LookupService lookups) {
        this.lookups = lookups;
    }

    /** Schaltet um und sagt, ob es jetzt an ist. */
    public boolean toggle(Player player) {
        if (active.remove(player.getUniqueId())) {
            return false;
        }
        return active.add(player.getUniqueId());
    }

    @SuppressWarnings("deprecation") // isInteractable ist nur ungenau, für "Tür oder Wand?" genügt es.
    @EventHandler(priority = EventPriority.LOWEST)
    public void onClick(PlayerInteractEvent event) {
        Block block = event.getClickedBlock();
        if (block == null || !active.contains(event.getPlayer().getUniqueId())) {
            return;
        }
        if (event.getAction() == Action.PHYSICAL) {
            return;
        }
        event.setUseInteractedBlock(Event.Result.DENY);
        event.setUseItemInHand(Event.Result.DENY);
        event.setCancelled(true);
        if (event.getHand() != EquipmentSlot.HAND) {
            return;
        }
        long now = System.currentTimeMillis();
        if (event.getAction() == Action.LEFT_CLICK_BLOCK) {
            Set<Kind> kinds = EnumSet.copyOf(Kind.BLOCKS);
            kinds.addAll(Kind.ENTITIES);
            show(event.getPlayer(), kinds, Area.around(Spot.of(block), 0), Spot.of(block), now);
            return;
        }
        BlockState state = block.getState(false);
        if (state instanceof Container container) {
            show(event.getPlayer(), Kind.CONTAINERS, whole(container, block), Spot.of(block), now);
        } else if (block.getType().isInteractable()) {
            show(event.getPlayer(), Kind.BLOCKS, Area.around(Spot.of(block), 0), Spot.of(block), now);
        } else {
            Spot front = Spot.of(block.getRelative(event.getBlockFace()));
            Set<Kind> kinds = EnumSet.copyOf(Kind.BLOCKS);
            kinds.addAll(Kind.CONTAINERS);
            kinds.addAll(Kind.ENTITIES);
            show(event.getPlayer(), kinds, Area.around(front, 0), front, now);
        }
    }

    /** Bei einer Doppeltruhe beide Hälften. */
    private static Area whole(Container container, Block block) {
        if (container.getInventory().getHolder(false) instanceof DoubleChest pair
                && pair.getLeftSide() instanceof Chest left && pair.getRightSide() instanceof Chest right) {
            return Area.of(Spot.of(left.getBlock()), Spot.of(right.getBlock()));
        }
        return Area.around(Spot.of(block), 0);
    }

    private void show(Player player, Set<Kind> kinds, Area area, Spot spot, long now) {
        lookups.search(player, new LogQuery(
                kinds, List.of(), List.of(), List.of(), List.of(), area, 0, now + 1_000), spot);
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onBreak(BlockBreakEvent event) {
        if (active.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onPlace(BlockPlaceEvent event) {
        if (active.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        active.remove(event.getPlayer().getUniqueId());
        lookups.forget(event.getPlayer().getUniqueId());
    }
}
