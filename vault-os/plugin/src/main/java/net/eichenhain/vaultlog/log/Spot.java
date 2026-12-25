package net.eichenhain.vaultlog.log;

import org.bukkit.Location;
import org.bukkit.block.Block;

/**
 * Ein Block in einer Welt, als Schlüssel für Merklisten und als Ort eines Eintrags. (Opus 5.6)
 *
 * @param world Weltname
 * @param x Blockkoordinate x
 * @param y Blockkoordinate y
 * @param z Blockkoordinate z
 */
public record Spot(String world, int x, int y, int z) {

    public static Spot of(Block block) {
        return new Spot(block.getWorld().getName(), block.getX(), block.getY(), block.getZ());
    }

    public static Spot of(Location at) {
        return new Spot(at.getWorld().getName(), at.getBlockX(), at.getBlockY(), at.getBlockZ());
    }

    public Spot plus(int dx, int dy, int dz) {
        return new Spot(world, x + dx, y + dy, z + dz);
    }
}
