package net.eichenhain.vaultlog.rollback;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.function.Consumer;
import java.util.logging.Level;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogEntry.EntityAction;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.rollback.RollbackPlan.BlockStep;
import net.eichenhain.vaultlog.rollback.RollbackPlan.EntityStep;
import net.eichenhain.vaultlog.rollback.RollbackPlan.ItemStep;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Tag;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.TileState;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.Levelled;
import org.bukkit.block.data.MultipleFacing;
import org.bukkit.block.data.Waterlogged;
import org.bukkit.block.data.type.Chest;
import org.bukkit.block.data.type.RedstoneWire;
import org.bukkit.block.data.type.Stairs;
import org.bukkit.block.data.type.Wall;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.plugin.Plugin;
import org.bukkit.scheduler.BukkitTask;

/**
 * Führt einen {@link RollbackPlan} aus, in kleinen Stücken je Tick, damit der Server flüssig
 * bleibt: erst alle Blöcke und Truhen Chunk für Chunk, dann Wesen, zuletzt die Ränder. Jedes
 * Stück wird sofort als erledigt gemeldet. (Opus 5.6)
 */
final class RollbackTask implements Runnable {

    /** So lange darf ein Tick damit beschäftigt sein. */
    private static final long BUDGET_NANOS = 20_000_000;
    private static final int AHEAD = 8;
    /** Wesen lädt der Server getrennt vom Chunk; darauf wird höchstens so viele Ticks gewartet. */
    private static final int PATIENCE = 100;
    private static final BlockFace[] SIDES = {
        BlockFace.UP, BlockFace.DOWN, BlockFace.NORTH, BlockFace.SOUTH, BlockFace.EAST, BlockFace.WEST
    };

    /** Was am Ende herauskam. */
    record Result(int blocks, int items, int entities, int kept, int failed) {}

    private record Column(String world, int x, int z) {}

    private static final class Part {
        final World world;
        final Column column;
        final List<BlockStep> blocks = new ArrayList<>();
        final List<ItemStep> items = new ArrayList<>();
        int nextBlock;
        int nextItem;

        Part(World world, Column column) {
            this.world = world;
            this.column = column;
        }
    }

    private final Plugin plugin;
    private final RollbackPlan plan;
    private final long id;
    private final Consumer<LogEntry> log;
    private final Runnable around;
    private final Consumer<Result> done;
    private final Restorer restorer = new Restorer();
    private final Deque<Part> waiting = new ArrayDeque<>();
    private final Set<Column> loading = new HashSet<>();
    private final ConcurrentLinkedQueue<Part> ready = new ConcurrentLinkedQueue<>();
    private final Set<Column> held = new HashSet<>();
    private final Map<Spot, BlockStep> changed = new HashMap<>();
    private final Map<UUID, UUID> reborn = new HashMap<>();
    private final List<Long> doneBlocks = new ArrayList<>();
    private final List<Long> doneItems = new ArrayList<>();
    private final List<Integer> doneAmounts = new ArrayList<>();
    private final List<Long> doneEntities = new ArrayList<>();
    private List<BlockStep> edges;
    private BukkitTask task;
    private int nextEntity;
    private int waited;
    private int nextEdge;
    private int blocks;
    private int items;
    private int entities;
    private int kept;
    private int failed;

    /** @param around läuft vor und nach jedem Stück, damit offene Truhen den Stand übernehmen */
    RollbackTask(
            Plugin plugin, RollbackPlan plan, long id, Consumer<LogEntry> log, Runnable around,
            Consumer<Result> done) {
        this.plugin = plugin;
        this.plan = plan;
        this.id = id;
        this.log = log;
        this.around = around;
        this.done = done;
        this.kept = plan.kept();
        Map<Column, Part> parts = new LinkedHashMap<>();
        for (BlockStep step : plan.blocks()) {
            Part part = part(parts, step.spot());
            if (part != null) {
                part.blocks.add(step);
            }
        }
        for (ItemStep step : plan.items()) {
            Part part = part(parts, step.spot());
            if (part != null) {
                part.items.add(step);
            }
        }
        // Auch Chunks, in denen nur ein Wesen fehlt, müssen geladen sein.
        plan.entities().forEach(step -> part(parts, step.spot()));
        waiting.addAll(parts.values());
    }

    private Part part(Map<Column, Part> parts, Spot spot) {
        World world = plugin.getServer().getWorld(spot.world());
        if (world == null) {
            failed++;
            return null;
        }
        return parts.computeIfAbsent(
                new Column(spot.world(), spot.x() >> 4, spot.z() >> 4), column -> new Part(world, column));
    }

    void start() {
        task = plugin.getServer().getScheduler().runTaskTimer(plugin, this, 1, 1);
    }

    @Override
    public void run() {
        long deadline = System.nanoTime() + BUDGET_NANOS;
        around.run();
        boolean finished = false;
        try {
            finished = step(deadline);
        } catch (RuntimeException broken) {
            failed++;
            plugin.getLogger().log(Level.WARNING, "Beim Zurücksetzen ging etwas schief, der Rest läuft weiter.", broken);
        }
        around.run();
        report();
        if (finished) {
            stop();
            done.accept(new Result(blocks, items, entities, kept, failed));
        }
    }

    /** Beim Ausschalten: Was schon geschah, ist gemeldet; der Rest bleibt im Protokoll offen. */
    void stop() {
        task.cancel();
        for (Column column : held) {
            World world = plugin.getServer().getWorld(column.world());
            if (world != null) {
                world.removePluginChunkTicket(column.x(), column.z(), plugin);
            }
        }
        held.clear();
    }

    private boolean step(long deadline) {
        load();
        Part part;
        while ((part = ready.peek()) != null) {
            while (part.nextBlock < part.blocks.size()) {
                if (System.nanoTime() > deadline) {
                    return false;
                }
                block(part.world, part.blocks.get(part.nextBlock++));
            }
            while (part.nextItem < part.items.size()) {
                if (System.nanoTime() > deadline) {
                    return false;
                }
                item(part.world, part.items.get(part.nextItem++));
            }
            loading.remove(part.column);
            ready.poll();
        }
        if (!waiting.isEmpty() || !loading.isEmpty()) {
            return false;
        }
        while (nextEntity < plan.entities().size()) {
            EntityStep next = plan.entities().get(nextEntity);
            if (System.nanoTime() > deadline || !arrived(next.spot())) {
                return false;
            }
            nextEntity++;
            entity(next);
        }
        if (edges == null) {
            edges = List.copyOf(changed.values());
        }
        while (nextEdge < edges.size()) {
            if (System.nanoTime() > deadline) {
                return false;
            }
            edge(edges.get(nextEdge++));
        }
        rescue();
        return true;
    }

    private void load() {
        while (loading.size() < AHEAD && !waiting.isEmpty()) {
            Part part = waiting.poll();
            Column column = part.column;
            loading.add(column);
            held.add(column);
            part.world.addPluginChunkTicket(column.x(), column.z(), plugin);
            part.world.getChunkAtAsync(column.x(), column.z(), true).whenComplete((chunk, problem) -> ready.add(part));
        }
    }

    private void block(World world, BlockStep step) {
        Spot spot = step.spot();
        Block block = world.getBlockAt(spot.x(), spot.y(), spot.z());
        if (step.expect() != null) {
            // Kolben melden nicht jede Fahrt. Steht der Block inzwischen woanders, gäbe es ihn doppelt.
            BlockData expected = restorer.state(step.expect());
            if (expected == null || expected.getMaterial() != block.getType()) {
                kept++;
                return;
            }
        }
        BlockData before = block.getBlockData();
        if (!restorer.put(block, step)) {
            failed++;
            return;
        }
        changed.put(spot, step);
        blocks += before.equals(block.getBlockData()) && step.tile() == null ? 0 : 1;
        for (long row : step.rows()) {
            doneBlocks.add(row);
        }
    }

    private void item(World world, ItemStep step) {
        Spot spot = step.spot();
        Block block = world.getBlockAt(spot.x(), spot.y(), spot.z());
        int moved = switch (step.move()) {
            case ADD -> restorer.add(block, step);
            case REMOVE -> restorer.remove(block, step);
            case PICK_UP -> {
                if (!changed.containsKey(spot)) {
                    yield 0; // Die Truhe kam nicht zurück, also bleibt liegen, was darin war.
                }
                restorer.pickUp(world, step);
                yield step.amount();
            }
            case NOTHING -> step.amount();
        };
        if (moved <= 0) {
            failed++;
            return;
        }
        if (step.move() == RollbackPlan.ItemMove.ADD || step.move() == RollbackPlan.ItemMove.REMOVE) {
            items += moved;
        }
        doneItems.add(step.row());
        doneAmounts.add(moved);
    }

    private boolean arrived(Spot spot) {
        World world = plugin.getServer().getWorld(spot.world());
        if (world == null || world.getChunkAt(spot.x() >> 4, spot.z() >> 4).isEntitiesLoaded()) {
            return true;
        }
        return ++waited > PATIENCE;
    }

    private void entity(EntityStep step) {
        World world = plugin.getServer().getWorld(step.spot().world());
        if (world == null) {
            return; // Schon beim Verteilen als fehlgeschlagen gezählt.
        }
        UUID now = step.entity();
        while (reborn.containsKey(now)) {
            now = reborn.get(now);
        }
        Entity there = Restorer.find(now);
        int action = step.action();
        boolean gone = action == EntityAction.KILL.code || action == EntityAction.BREAK.code;
        boolean worked;
        if (gone == plan.back() && (gone || action == EntityAction.PLACE.code)) {
            worked = there == null && revive(world, step, now);
        } else if (gone || action == EntityAction.PLACE.code) {
            worked = there != null;
            if (worked) {
                there.remove();
            }
        } else {
            boolean on = (action == EntityAction.PUT.code) != plan.back();
            worked = Restorer.dress(there, Restorer.item(step.item()), on);
        }
        if (worked) {
            entities++;
            doneEntities.add(step.row());
        } else {
            failed++;
        }
    }

    private boolean revive(World world, EntityStep step, UUID before) {
        Entity entity = Restorer.revive(world, step);
        if (entity == null) {
            return false;
        }
        if (before != null) {
            reborn.put(before, entity.getUniqueId());
            log.accept(new LogEntry.Reborn(System.currentTimeMillis(), before, entity.getUniqueId()));
        }
        return true;
    }

    /**
     * Weckt die Nachbarn am Rand: Zäune schließen sich, Wasser fließt nach, Feuer geht aus.
     * Innen ist nichts zu tun, dort steht alles schon im Protokoll.
     */
    private void edge(BlockStep step) {
        Spot spot = step.spot();
        World world = plugin.getServer().getWorld(spot.world());
        Block block = world.getBlockAt(spot.x(), spot.y(), spot.z());
        if (step.fire() && plan.back()) {
            extinguish(block);
        }
        joinChests(block);
        boolean wake = isWet(block.getBlockData());
        for (BlockFace side : SIDES) {
            Spot next = spot.plus(side.getModX(), side.getModY(), side.getModZ());
            if (changed.containsKey(next) || !world.isChunkLoaded(next.x() >> 4, next.z() >> 4)) {
                continue;
            }
            Block neighbour = block.getRelative(side);
            BlockData data = neighbour.getBlockData();
            wake |= isWet(data) || data instanceof MultipleFacing || data instanceof Wall
                    || data instanceof Stairs || data instanceof RedstoneWire;
        }
        if (!wake || block.getState(false) instanceof TileState) {
            return;
        }
        BlockData data = block.getBlockData();
        block.setType(data.getMaterial() == Material.STONE ? Material.DIRT : Material.STONE, false);
        block.setBlockData(data, true);
    }

    /**
     * Doppeltruhen: Verliert eine ihre Hälfte, wird sie ohne Ereignis zur einzelnen Truhe und
     * umgekehrt. Darum richtet sich die stehen gebliebene Hälfte hier nach der zurückgekehrten.
     */
    private static void joinChests(Block block) {
        BlockData data = block.getBlockData();
        for (BlockFace side : List.of(BlockFace.NORTH, BlockFace.SOUTH, BlockFace.EAST, BlockFace.WEST)) {
            Block neighbour = block.getRelative(side);
            if (!neighbour.getWorld().isChunkLoaded(neighbour.getX() >> 4, neighbour.getZ() >> 4)
                    || !(neighbour.getBlockData() instanceof Chest other)) {
                continue;
            }
            boolean match = data instanceof Chest chest && data.getMaterial() == other.getMaterial()
                    && chest.getFacing() == other.getFacing() && partner(chest) == side;
            Chest.Type wanted = match
                    ? ((Chest) data).getType() == Chest.Type.LEFT ? Chest.Type.RIGHT : Chest.Type.LEFT
                    : partner(other) == side.getOppositeFace() ? Chest.Type.SINGLE : other.getType();
            if (wanted != other.getType()) {
                other.setType(wanted);
                neighbour.setBlockData(other, false);
            }
        }
    }

    /** Wo die andere Hälfte steht, {@code null} bei einer einzelnen Truhe. */
    private static BlockFace partner(Chest chest) {
        BlockFace right = switch (chest.getFacing()) {
            case NORTH -> BlockFace.EAST;
            case EAST -> BlockFace.SOUTH;
            case SOUTH -> BlockFace.WEST;
            default -> BlockFace.NORTH;
        };
        return switch (chest.getType()) {
            case SINGLE -> null;
            case LEFT -> right;
            case RIGHT -> right.getOppositeFace();
        };
    }

    /**
     * Löscht das Feuer rund um eine verbrannte Stelle, sonst brennt gleich wieder alles. Es springt
     * bis zu vier Blöcke hoch und steht nicht im Protokoll. Kamine auf Netherrack bleiben an.
     */
    private void extinguish(Block start) {
        Deque<Block> open = new ArrayDeque<>(List.of(start));
        for (int count = 0; count < 1_000 && !open.isEmpty(); count++) {
            Block middle = open.poll();
            for (int x = -1; x <= 1; x++) {
                for (int y = -1; y <= 4; y++) {
                    for (int z = -1; z <= 1; z++) {
                        Block near = middle.getRelative(x, y, z);
                        if (near.getType() == Material.FIRE
                                && !Tag.INFINIBURN_OVERWORLD.isTagged(near.getRelative(BlockFace.DOWN).getType())) {
                            near.setType(Material.AIR, false);
                            open.add(near);
                        }
                    }
                }
            }
        }
    }

    private static boolean isWet(BlockData data) {
        return data instanceof Levelled && (data.getMaterial() == Material.WATER || data.getMaterial() == Material.LAVA)
                || data instanceof Waterlogged logged && logged.isWaterlogged();
    }

    /** Niemand soll in einer zurückgekehrten Wand ersticken. */
    private void rescue() {
        for (Player player : plugin.getServer().getOnlinePlayers()) {
            Location feet = player.getLocation();
            Spot spot = Spot.of(feet);
            if (!changed.containsKey(spot) && !changed.containsKey(spot.plus(0, 1, 0))) {
                continue;
            }
            Block block = feet.getBlock();
            if (isFree(block) || player.isFlying() && isFree(block.getRelative(BlockFace.UP))) {
                continue;
            }
            int top = feet.getWorld().getMaxHeight();
            while (block.getY() < top && !isFree(block)) {
                block = block.getRelative(BlockFace.UP);
            }
            Location safe = block.getLocation().add(0.5, 0, 0.5);
            safe.setYaw(feet.getYaw());
            safe.setPitch(feet.getPitch());
            player.teleport(safe);
        }
    }

    private static boolean isFree(Block feet) {
        return feet.isPassable() && feet.getRelative(BlockFace.UP).isPassable();
    }

    /** Meldet, was dieses Stück erledigt hat. */
    private void report() {
        long number = plan.back() ? id : 0;
        long now = System.currentTimeMillis();
        if (!doneBlocks.isEmpty()) {
            log.accept(new LogEntry.Undone(now, 'b', longs(doneBlocks), null, number));
            doneBlocks.clear();
        }
        if (!doneItems.isEmpty()) {
            log.accept(new LogEntry.Undone(
                    now, 'c', longs(doneItems), doneAmounts.stream().mapToInt(Integer::intValue).toArray(), number));
            doneItems.clear();
            doneAmounts.clear();
        }
        if (!doneEntities.isEmpty()) {
            log.accept(new LogEntry.Undone(now, 'e', longs(doneEntities), null, number));
            doneEntities.clear();
        }
    }

    private static long[] longs(List<Long> numbers) {
        return numbers.stream().mapToLong(Long::longValue).toArray();
    }
}
