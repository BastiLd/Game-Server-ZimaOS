package net.eichenhain.vaultlog.api;

import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.logging.Level;
import org.bukkit.ChunkSnapshot;
import org.bukkit.World;
import org.bukkit.plugin.Plugin;

/**
 * Die Landkarte von oben, Chunk für Chunk in denselben Farben wie eine Karte im Spiel. Im
 * Haupt-Thread entsteht nur ein Abbild je Chunk, wenige je Tick; gerechnet wird daneben. Neues
 * Gelände wird dafür nie erzeugt. (Opus 5.6)
 */
final class Terrain {

    static final int MOST = 64;
    private static final int PER_TICK = 6;
    private static final int KEPT = 8_192;
    private static final long FRESH_MS = 60_000;

    private record Place(String world, int x, int z) {}

    /** @param rgb 768 Bytes, zeilenweise von Nordwest; {@code null}, wenn es den Chunk nicht gibt */
    private record Tile(long at, byte[] rgb) {}

    private final Plugin plugin;
    private final Map<Place, Tile> tiles = new LinkedHashMap<>(256, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Place, Tile> eldest) {
            return size() > KEPT;
        }
    };

    Terrain(Plugin plugin) {
        this.plugin = plugin;
    }

    /** Farben als Base64 je Chunk {@code "x,z"}; fehlt einer, ist dort noch nichts erzeugt. */
    JsonObject read(World world, List<int[]> chunks) {
        long now = System.currentTimeMillis();
        List<Place> missing = new ArrayList<>();
        for (int[] chunk : chunks) {
            Place place = new Place(world.getName(), chunk[0], chunk[1]);
            Tile tile = get(place);
            if (tile == null || now - tile.at() > FRESH_MS) {
                missing.add(place);
            }
        }
        if (!missing.isEmpty()) {
            CompletableFuture<Void> done = new CompletableFuture<>();
            AtomicInteger open = new AtomicInteger(missing.size());
            plugin.getServer().getScheduler().runTask(plugin, () -> snap(world, missing, 0, open, done));
            try {
                done.get(8, TimeUnit.SECONDS);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            } catch (java.util.concurrent.ExecutionException | java.util.concurrent.TimeoutException late) {
                // Was bis hier fertig ist, geht mit; den Rest fragt die Seite noch einmal an.
            }
        }
        JsonObject json = new JsonObject();
        for (int[] chunk : chunks) {
            Tile tile = get(new Place(world.getName(), chunk[0], chunk[1]));
            if (tile != null) {
                json.addProperty(
                        chunk[0] + "," + chunk[1], tile.rgb() == null ? "" : Base64.getEncoder().encodeToString(tile.rgb()));
            }
        }
        return json;
    }

    private Tile get(Place place) {
        synchronized (tiles) {
            return tiles.get(place);
        }
    }

    private void put(Place place, byte[] rgb) {
        synchronized (tiles) {
            tiles.put(place, new Tile(System.currentTimeMillis(), rgb));
        }
    }

    private void snap(World world, List<Place> places, int from, AtomicInteger open, CompletableFuture<Void> done) {
        int to = Math.min(places.size(), from + PER_TICK);
        int floor = world.getMinHeight();
        boolean roofed = world.hasCeiling();
        for (Place place : places.subList(from, to)) {
            world.getChunkAtAsync(place.x(), place.z(), false)
                    .thenApply(chunk -> chunk == null ? null : chunk.getChunkSnapshot(true, false, false))
                    .thenAcceptAsync(image -> put(place, image == null ? null : paint(image, floor, roofed)))
                    .whenComplete((ignored, failed) -> {
                        if (failed != null) {
                            plugin.getLogger().log(Level.WARNING, "Karte: Chunk nicht lesbar", failed);
                        }
                        if (open.decrementAndGet() == 0) {
                            done.complete(null);
                        }
                    });
        }
        if (to < places.size()) {
            plugin.getServer().getScheduler().runTaskLater(plugin, () -> snap(world, places, to, open, done), 1);
        }
    }

    static byte[] paint(ChunkSnapshot image, int floor, boolean roofed) {
        int[][] height = new int[16][16];
        byte[] rgb = new byte[768];
        int[][] color = new int[16][16];
        int[][] depth = new int[16][16];
        for (int z = 0; z < 16; z++) {
            for (int x = 0; x < 16; x++) {
                int y = roofed ? underRoof(image, x, z, floor) : image.getHighestBlockYAt(x, z);
                int found = 0;
                while (y > floor && (found = image.getBlockData(x, y, z).getMapColor().asRGB()) == 0) {
                    y--;
                }
                height[z][x] = y;
                color[z][x] = found;
                while (y - depth[z][x] > floor && depth[z][x] < 12
                        && image.getBlockType(x, y - depth[z][x], z) == org.bukkit.Material.WATER) {
                    depth[z][x]++;
                }
            }
        }
        for (int z = 0; z < 16; z++) {
            for (int x = 0; x < 16; x++) {
                // Wie auf einer Karte im Spiel: heller, wo es nach Süden ansteigt, dunkler, wo es fällt.
                int step = z == 0 ? height[1][x] - height[0][x] : height[z][x] - height[z - 1][x];
                double light = depth[z][x] > 0 ? 1 - depth[z][x] * 0.035 : step > 0 ? 1 : step < 0 ? 0.71 : 0.86;
                int at = (z * 16 + x) * 3;
                rgb[at] = (byte) ((color[z][x] >> 16 & 0xff) * light);
                rgb[at + 1] = (byte) ((color[z][x] >> 8 & 0xff) * light);
                rgb[at + 2] = (byte) ((color[z][x] & 0xff) * light);
            }
        }
        return rgb;
    }

    /** Im Nether liegt über allem Grundgestein: von der Mitte aus der erste Boden unter Luft. */
    private static int underRoof(ChunkSnapshot image, int x, int z, int floor) {
        int y = 100;
        while (y > floor && !image.getBlockType(x, y, z).isAir()) {
            y--;
        }
        while (y > floor && image.getBlockType(x, y, z).isAir()) {
            y--;
        }
        return y;
    }
}
