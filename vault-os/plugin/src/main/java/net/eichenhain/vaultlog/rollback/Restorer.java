package net.eichenhain.vaultlog.rollback;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.rollback.RollbackPlan.BlockStep;
import net.eichenhain.vaultlog.rollback.RollbackPlan.EntityStep;
import net.eichenhain.vaultlog.rollback.RollbackPlan.ItemStep;
import net.eichenhain.vaultlog.storage.ItemCodec;
import net.eichenhain.vaultlog.watch.EntityForm;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Tag;
import org.bukkit.World;
import org.bukkit.block.Banner;
import org.bukkit.block.Block;
import org.bukkit.block.BlockState;
import org.bukkit.block.Chest;
import org.bukkit.block.Container;
import org.bukkit.block.Skull;
import org.bukkit.block.data.BlockData;
import org.bukkit.entity.ArmorStand;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Item;
import org.bukkit.entity.ItemFrame;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.BannerMeta;
import org.bukkit.inventory.meta.BlockStateMeta;
import org.bukkit.inventory.meta.SkullMeta;

/**
 * Die einzelnen Handgriffe in der Welt: einen Block, einen Truheninhalt oder ein Wesen auf den
 * Stand aus dem Protokoll bringen. Gegenstück zu {@code TileData}. Nur im Haupt-Thread.
 * (Opus 5.6)
 */
final class Restorer {

    private final Map<String, BlockData> states = new HashMap<>();

    /** Zustand aus dem Text im Protokoll; {@code null}, wenn diese Spielversion ihn nicht kennt. */
    BlockData state(String text) {
        return states.computeIfAbsent(text, key -> {
            try {
                return Bukkit.createBlockData("minecraft:" + key);
            } catch (IllegalArgumentException unknown) {
                return null;
            }
        });
    }

    /** Was wirklich gesetzt wird: Feuer kommt nie zurück, sonst brennt alles gleich wieder. */
    BlockData target(BlockStep step) {
        BlockData data = state(step.target());
        return data != null && Tag.FIRE.isTagged(data.getMaterial()) ? state("air") : data;
    }

    /** Setzt den Block ohne Nachbarn zu wecken. {@code false}, wenn das nicht ging. */
    boolean put(Block block, BlockStep step) {
        BlockData data = target(step);
        if (data == null) {
            return false;
        }
        if (!block.getBlockData().equals(data)) {
            block.setBlockData(data, false);
        }
        if (step.tile() != null) {
            fill(block, data, ItemStack.deserializeBytes(step.tile()), step.swapped());
        }
        return true;
    }

    private static void fill(Block block, BlockData data, ItemStack form, boolean swapped) {
        switch (form.getItemMeta()) {
            case BannerMeta meta when block.getState() instanceof Banner banner -> {
                banner.setPatterns(meta.getPatterns());
                banner.customName(meta.customName());
                banner.update(true, false);
            }
            case SkullMeta meta when block.getState() instanceof Skull skull -> {
                if (meta.getPlayerProfile() != null) {
                    skull.setPlayerProfile(meta.getPlayerProfile());
                }
                skull.setNoteBlockSound(meta.getNoteBlockSound());
                skull.update(true, false);
            }
            case BlockStateMeta meta when meta.hasBlockState() -> {
                if (!swapped && block.getState(false) instanceof Container) {
                    return; // Dieselbe Truhe wie vorher: Ihren Inhalt regeln die Einträge einzeln.
                }
                BlockState state = meta.getBlockState().copy(block.getLocation());
                state.setBlockData(data);
                state.update(true, false);
            }
            case null, default -> { }
        }
    }

    /**
     * Legt Items in einen Behälter. Was nicht passt, fällt daneben auf den Boden, damit nichts
     * verschwindet.
     *
     * @return wie viele untergebracht wurden, {@code -1} ohne Behälter
     */
    int add(Block block, ItemStep step) {
        Inventory box = half(block);
        if (box == null) {
            return -1;
        }
        ItemStack item = ItemStack.deserializeBytes(step.item());
        int left = step.amount();
        int slot = step.slot();
        if (slot >= 0 && slot < box.getSize()) {
            ItemStack there = box.getItem(slot);
            if (there == null || there.isEmpty()) {
                int part = Math.min(left, item.getMaxStackSize());
                box.setItem(slot, item.asQuantity(part));
                left -= part;
            }
        }
        while (left > 0) {
            int part = Math.min(left, item.getMaxStackSize());
            int rest = box.addItem(item.asQuantity(part)).values().stream().mapToInt(ItemStack::getAmount).sum();
            left -= part;
            if (rest > 0) {
                block.getWorld().dropItem(block.getLocation().add(0.5, 1.1, 0.5), item.asQuantity(rest));
            }
        }
        return step.amount();
    }

    /** Nimmt Items heraus. Gibt zurück, wie viele noch da waren, {@code -1} ohne Behälter. */
    int remove(Block block, ItemStep step) {
        Inventory box = half(block);
        if (box == null) {
            return -1;
        }
        ItemStack item = ItemStack.deserializeBytes(step.item());
        int left = step.amount();
        int slot = step.slot();
        if (slot >= 0 && slot < box.getSize()) {
            ItemStack there = box.getItem(slot);
            if (there != null && there.isSimilar(item)) {
                int part = Math.min(left, there.getAmount());
                box.setItem(slot, there.getAmount() == part ? null : there.asQuantity(there.getAmount() - part));
                left -= part;
            }
        }
        left = take(box, item, left);
        if (left > 0 && block.getState(false) instanceof Container whole) {
            left = take(whole.getInventory(), item, left); // Andere Hälfte der Doppeltruhe.
        }
        return step.amount() - left;
    }

    private static int take(Inventory box, ItemStack item, int amount) {
        return amount <= 0 ? 0
                : box.removeItem(item.asQuantity(amount)).values().stream().mapToInt(ItemStack::getAmount).sum();
    }

    private static Inventory half(Block block) {
        return switch (block.getState(false)) {
            case Chest chest -> chest.getBlockInventory();
            case Container container -> container.getInventory();
            default -> null;
        };
    }

    /** Hebt auf, was aus einer zerstörten Truhe fiel und noch daneben liegt, sonst gäbe es alles doppelt. */
    void pickUp(World world, ItemStep step) {
        Spot spot = step.spot();
        ItemStack item = ItemStack.deserializeBytes(step.item());
        int left = step.amount();
        Location middle = new Location(world, spot.x() + 0.5, spot.y() + 0.5, spot.z() + 0.5);
        for (Item lying : world.getNearbyEntitiesByType(Item.class, middle, 12)) {
            ItemStack stack = lying.getItemStack();
            if (left <= 0) {
                return;
            }
            if (!lying.isValid() || !stack.isSimilar(item)) {
                continue;
            }
            int part = Math.min(left, stack.getAmount());
            left -= part;
            if (part == stack.getAmount()) {
                lying.remove();
            } else {
                lying.setItemStack(stack.asQuantity(stack.getAmount() - part));
            }
        }
    }

    /** Holt ein Wesen aus seinem Abbild zurück; {@code null}, wenn das nicht geht. */
    static Entity revive(World world, EntityStep step) {
        return step.data() == null ? null : EntityForm.spawn(
                world, step.spot(), step.type(), new String(ItemCodec.inflate(step.data()), StandardCharsets.UTF_8),
                item(step.item()));
    }

    /** Hängt ein Item in einen Rahmen oder an einen Ständer ({@code on}) oder nimmt es ab. */
    static boolean dress(Entity entity, ItemStack item, boolean on) {
        if (item == null) {
            return false;
        }
        if (entity instanceof ItemFrame frame) {
            if (!on && !frame.getItem().isSimilar(item)) {
                return false;
            }
            frame.setItem(on ? item.asOne() : ItemStack.of(Material.AIR), false);
            return true;
        }
        if (entity instanceof ArmorStand stand) {
            var slot = item.getType().getEquipmentSlot();
            if (!on && !stand.getItem(slot).isSimilar(item)) {
                return false;
            }
            stand.setItem(slot, on ? item : ItemStack.of(Material.AIR));
            return true;
        }
        return false;
    }

    static ItemStack item(byte[] data) {
        return data == null ? null : ItemStack.deserializeBytes(data);
    }

    static Entity find(UUID id) {
        Entity entity = id == null ? null : Bukkit.getEntity(id);
        return entity != null && entity.isValid() ? entity : null;
    }
}
