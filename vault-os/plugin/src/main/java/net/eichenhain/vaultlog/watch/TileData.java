package net.eichenhain.vaultlog.watch;

import org.bukkit.Material;
import org.bukkit.block.Banner;
import org.bukkit.block.Block;
import org.bukkit.block.BlockState;
import org.bukkit.block.Skull;
import org.bukkit.block.TileState;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.BannerMeta;
import org.bukkit.inventory.meta.BlockStateMeta;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.inventory.meta.SkullMeta;

/**
 * Hält fest, was ein Block über seinen Zustand hinaus trägt: Schildtext, Truheninhalt, Muster,
 * Köpfe. Als Form dient das Item des Blocks samt Blockdaten, denn das kann Paper verlustfrei
 * speichern und wieder zu einem Block machen. (Opus 5.6)
 */
public final class TileData {

    private TileData() {}

    /** Füllt die Tabelle beim Start, sonst ruckelt der erste Block mit Inhalt spürbar. */
    public static void prepare() {
        hasTile(Material.CHEST);
    }

    /** {@code null}, wenn der Block nichts Zusätzliches trägt. */
    public static ItemStack capture(Block block) {
        return hasTile(block.getType()) ? capture(block.getState()) : null;
    }

    public static ItemStack capture(BlockState state) {
        if (!(state instanceof TileState)) {
            return null;
        }
        Material form = state.getBlockData().getPlacementMaterial();
        if (!form.isItem() || form.isAir()) {
            return null;
        }
        ItemStack item = ItemStack.of(form);
        ItemMeta meta = item.getItemMeta();
        if (state instanceof Banner banner && meta instanceof BannerMeta bannerMeta) {
            bannerMeta.setPatterns(banner.getPatterns());
            bannerMeta.customName(banner.customName());
        } else if (state instanceof Skull skull && meta instanceof SkullMeta skullMeta) {
            if (skull.getPlayerProfile() != null) {
                skullMeta.setPlayerProfile(skull.getPlayerProfile());
            }
            skullMeta.setNoteBlockSound(skull.getNoteBlockSound());
        } else if (meta instanceof BlockStateMeta blockMeta) {
            blockMeta.setBlockState(state);
        } else {
            return null;
        }
        item.setItemMeta(meta);
        return item;
    }

    /** Schnelle Vorprüfung, damit für Stein und Erde kein Zustand kopiert wird. */
    private static boolean hasTile(Material material) {
        return TILES[material.ordinal()];
    }

    private static final boolean[] TILES = new boolean[Material.values().length];

    static {
        for (Material material : Material.values()) {
            if (!material.isLegacy() && material.isBlock()) {
                TILES[material.ordinal()] = material.createBlockData().createBlockState() instanceof TileState;
            }
        }
    }
}
