package net.eichenhain.vaultlog.api;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.sun.management.OperatingSystemMXBean;
import java.io.IOException;
import java.lang.management.ManagementFactory;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayDeque;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.storage.Database;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.Server;
import org.bukkit.World;
import org.bukkit.enchantments.Enchantment;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.Damageable;
import org.bukkit.inventory.meta.EnchantmentStorageMeta;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.plugin.Plugin;

/**
 * Was gerade auf dem Server los ist: Auslastung, wer da ist, was jemand bei sich trägt. Alles aus
 * dem Spiel wird im Haupt-Thread gelesen, {@link #onMain} holt es von dort. (Opus 5.6)
 */
final class LiveView {

    static final int STEP_MS = 2_000;
    private static final int POINTS = 120;

    private record Metric(
            long at, double cpu, double ramMb, double tps, double mspt, int players, int chunks, int entities) {}

    private final Plugin plugin;
    private final Server server;
    private final LogWriter writer;
    private final Database database;
    private final String name;
    private final ArrayDeque<Metric> metrics = new ArrayDeque<>();
    private final Map<String, Long> worldSizes = new ConcurrentHashMap<>();
    private final long startedAt = ManagementFactory.getRuntimeMXBean().getStartTime();

    LiveView(Plugin plugin, LogWriter writer, Database database, String name) {
        this.plugin = plugin;
        this.server = plugin.getServer();
        this.writer = writer;
        this.database = database;
        this.name = nameOf(name, PlainTextComponentSerializer.plainText().serialize(server.motd()));
    }

    /** Wer {@code server-name} nie geändert hat, sieht nicht den Beispielnamen, sondern den aus der Serverliste. */
    static String nameOf(String configured, String motd) {
        if (!configured.isBlank() && !configured.equals("EICHENHAIN")) {
            return configured;
        }
        String first = motd.strip().lines().findFirst().orElse("").strip();
        return first.isEmpty() ? "Minecraft-Server" : first.length() > 40 ? first.substring(0, 40).strip() + "…" : first;
    }

    /** Führt etwas im Haupt-Thread aus und wartet kurz darauf. Nie aus dem Haupt-Thread aufrufen. */
    <T> T onMain(Callable<T> work) {
        if (!plugin.isEnabled()) {
            throw new ApiError(503, "busy");
        }
        try {
            return server.getScheduler().callSyncMethod(plugin, work).get(5, TimeUnit.SECONDS);
        } catch (ExecutionException failed) {
            if (failed.getCause() instanceof ApiError known) {
                throw known;
            }
            throw new IllegalStateException(failed.getCause());
        } catch (InterruptedException | TimeoutException late) {
            throw new ApiError(503, "busy");
        }
    }

    /** Alle zwei Sekunden im Haupt-Thread. */
    void measure() {
        double load = ManagementFactory.getOperatingSystemMXBean() instanceof OperatingSystemMXBean system
                ? Math.max(0, system.getProcessCpuLoad()) : 0;
        Runtime java = Runtime.getRuntime();
        int chunks = 0;
        int entities = 0;
        for (World world : server.getWorlds()) {
            chunks += world.getChunkCount();
            entities += world.getEntityCount();
        }
        Metric metric = new Metric(
                System.currentTimeMillis(), load * 100, (java.totalMemory() - java.freeMemory()) / 1_048_576.0,
                Math.min(20, server.getTPS()[0]), server.getAverageTickTime(), server.getOnlinePlayers().size(), chunks,
                entities);
        synchronized (metrics) {
            metrics.add(metric);
            if (metrics.size() > POINTS) {
                metrics.removeFirst();
            }
        }
    }

    /** Größe der Welten auf der Platte. Dauert, darum nur neben dem Spiel und selten. */
    void weigh(Map<String, Path> worlds) {
        worlds.forEach((world, folder) -> {
            long[] sum = {0};
            try {
                Files.walkFileTree(folder, new SimpleFileVisitor<>() {
                    @Override
                    public FileVisitResult visitFile(Path file, BasicFileAttributes attributes) {
                        sum[0] += attributes.size();
                        return FileVisitResult.CONTINUE;
                    }

                    @Override
                    public FileVisitResult visitFileFailed(Path file, IOException gone) {
                        return FileVisitResult.CONTINUE;
                    }
                });
                worldSizes.put(world, sum[0]);
            } catch (IOException unreadable) {
                // Dann steht dort eben keine Größe.
            }
        });
    }

    JsonObject server(boolean history) {
        JsonObject json = onMain(() -> {
            JsonObject live = new JsonObject();
            live.addProperty("name", name);
            live.addProperty("version", server.getName() + " " + server.getMinecraftVersion());
            live.addProperty("slots", server.getMaxPlayers());
            JsonArray worlds = new JsonArray();
            for (World world : server.getWorlds()) {
                JsonObject one = new JsonObject();
                one.addProperty("name", world.getName());
                one.addProperty("kind", world.getEnvironment().name().toLowerCase(java.util.Locale.ROOT));
                one.addProperty("chunks", world.getChunkCount());
                one.addProperty("entities", world.getEntityCount());
                one.addProperty("players", world.getPlayerCount());
                one.addProperty("bytes", worldSizes.get(world.getName()));
                Location spawn = world.getSpawnLocation();
                JsonArray at = new JsonArray(3);
                at.add(spawn.getBlockX());
                at.add(spawn.getBlockY());
                at.add(spawn.getBlockZ());
                one.add("spawn", at);
                one.addProperty("minY", world.getMinHeight());
                one.addProperty("maxY", world.getMaxHeight() - 1);
                worlds.add(one);
            }
            live.add("worlds", worlds);
            JsonArray online = new JsonArray();
            server.getOnlinePlayers().forEach(player -> online.add(player.getName()));
            live.add("online", online);
            return live;
        });
        json.addProperty("plugin", plugin.getPluginMeta().getVersion());
        json.addProperty("now", System.currentTimeMillis());
        json.addProperty("startedAt", startedAt);
        json.addProperty("ramMaxMb", Runtime.getRuntime().maxMemory() / 1_048_576);
        JsonObject recorder = new JsonObject();
        recorder.addProperty("pending", writer.pending());
        recorder.addProperty("written", writer.written());
        recorder.addProperty("dropped", writer.dropped());
        recorder.addProperty("lastBatchMs", writer.lastBatchMs());
        recorder.addProperty("trouble", writer.trouble() != null);
        recorder.addProperty("bytes", size(database.file()) + size(Path.of(database.file() + "-wal")));
        json.add("recorder", recorder);
        JsonArray points = new JsonArray();
        synchronized (metrics) {
            for (Metric metric : metrics) {
                if (!history && metric != metrics.getLast()) {
                    continue;
                }
                JsonObject point = new JsonObject();
                point.addProperty("at", metric.at());
                point.addProperty("cpu", metric.cpu());
                point.addProperty("ramMb", metric.ramMb());
                point.addProperty("tps", metric.tps());
                point.addProperty("mspt", metric.mspt());
                point.addProperty("players", metric.players());
                point.addProperty("chunks", metric.chunks());
                point.addProperty("entities", metric.entities());
                points.add(point);
            }
        }
        json.add("metrics", points);
        return json;
    }

    private static long size(Path file) {
        try {
            return Files.size(file);
        } catch (IOException missing) {
            return 0;
        }
    }

    JsonObject online() {
        return onMain(() -> {
            JsonObject json = new JsonObject();
            JsonArray players = new JsonArray();
            for (Player player : server.getOnlinePlayers()) {
                JsonObject one = new JsonObject();
                Location at = player.getLocation();
                one.addProperty("uuid", player.getUniqueId().toString());
                one.addProperty("name", player.getName());
                one.addProperty("since", player.getLastLogin());
                one.addProperty("gamemode", player.getGameMode().name());
                one.addProperty("world", at.getWorld().getName());
                one.addProperty("x", at.getBlockX());
                one.addProperty("y", at.getBlockY());
                one.addProperty("z", at.getBlockZ());
                one.addProperty("ping", player.getPing());
                players.add(one);
            }
            json.add("players", players);
            json.addProperty("slots", server.getMaxPlayers());
            return json;
        });
    }

    /** Was die Person jetzt bei sich trägt, {@code null} wenn sie nicht da ist. */
    JsonArray carried(UUID uuid) {
        ItemStack[] items = onMain(() -> {
            Player player = server.getPlayer(uuid);
            return player == null ? null : net.eichenhain.vaultlog.watch.InventorySnapshots.of(player);
        });
        return items == null ? null : items(items);
    }

    /** Items in der Reihenfolge der Momentaufnahme: 41 Plätze der Person, dann 27 der Endertruhe. */
    static JsonArray items(ItemStack[] items) {
        JsonArray list = new JsonArray();
        for (ItemStack item : items) {
            if (item == null || item.isEmpty()) {
                list.add(com.google.gson.JsonNull.INSTANCE);
                continue;
            }
            JsonObject json = new JsonObject();
            json.addProperty("type", item.getType().getKey().getKey());
            json.addProperty("count", item.getAmount());
            ItemMeta meta = item.hasItemMeta() ? item.getItemMeta() : null;
            if (meta != null && meta.hasDisplayName()) {
                json.addProperty("name", PlainTextComponentSerializer.plainText().serialize(meta.displayName()));
            }
            Map<Enchantment, Integer> enchantments = meta instanceof EnchantmentStorageMeta book
                    ? book.getStoredEnchants() : item.getEnchantments();
            if (!enchantments.isEmpty()) {
                JsonArray spells = new JsonArray();
                enchantments.forEach((enchantment, level) -> {
                    NamespacedKey key = enchantment.getKey();
                    spells.add(key.getKey() + " " + level);
                });
                json.add("enchantments", spells);
            }
            if (meta instanceof Damageable damage && item.getType().getMaxDurability() > 0) {
                int most = damage.hasMaxDamage() ? damage.getMaxDamage() : item.getType().getMaxDurability();
                json.addProperty("maxDurability", most);
                json.addProperty("durability", most - damage.getDamage());
            } else if (item.getType().getMaxDurability() > 0) {
                json.addProperty("maxDurability", item.getType().getMaxDurability());
                json.addProperty("durability", item.getType().getMaxDurability());
            }
            list.add(json);
        }
        return list;
    }
}
