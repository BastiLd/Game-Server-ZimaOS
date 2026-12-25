package net.eichenhain.vaultlog.watch;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogEntry.ContainerAction;
import net.eichenhain.vaultlog.log.Spot;
import org.bukkit.Location;
import org.bukkit.block.BlockState;
import org.bukkit.block.Container;
import org.bukkit.block.DoubleChest;
import org.bukkit.block.TileState;
import org.bukkit.entity.Entity;
import org.bukkit.entity.HumanEntity;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryCloseEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.event.inventory.InventoryOpenEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.Plugin;

/**
 * Wer hat was aus welcher Truhe genommen oder hineingelegt. Vor jedem Klick wird der Inhalt
 * festgehalten und danach verglichen. So stimmt die Zuordnung auch, wenn zwei Leute
 * gleichzeitig in derselben Truhe sind oder ein Trichter mitarbeitet. Was jemand nur
 * herausnimmt und zurücklegt, hebt sich auf. (Opus 5.6)
 */
public final class ContainerWatch implements Listener {

    /** Wer lange in einer Truhe bleibt, erscheint trotzdem nach spätestens 10 Sekunden. */
    private static final long HOLD_MS = 10_000;

    /** Eine Hälfte einer Truhe: erster Platz und Ort. */
    private record Part(int firstSlot, Spot spot) {}

    /** Was eine Person bei einer Item-Art unterm Strich verändert hat. */
    private static final class Net {
        int amount;
        int slot;
    }

    private static final class Hand {
        final Map<ItemStack, Net> changes = new LinkedHashMap<>();
        long since;
        long last;
    }

    private static final class Open {
        final Object key;
        final Inventory inventory;
        final String type;
        final Part[] parts;
        final Map<UUID, Hand> hands = new HashMap<>();
        ItemStack[] baseline;
        UUID clicking;
        int viewers;

        Open(Object key, Inventory inventory, String type, Part... parts) {
            this.key = key;
            this.inventory = inventory;
            this.type = type;
            this.parts = parts;
        }

        Part part(int slot) {
            return parts.length > 1 && slot >= parts[1].firstSlot() ? parts[1] : parts[0];
        }
    }

    private final Plugin plugin;
    private final Consumer<LogEntry> log;
    private final Map<Object, Open> open = new HashMap<>();
    private boolean scheduled;

    public ContainerWatch(Plugin plugin, Consumer<LogEntry> log) {
        this.plugin = plugin;
        this.log = log;
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onOpen(InventoryOpenEvent event) {
        Open found = describe(event.getInventory());
        if (found == null) {
            return;
        }
        Open box = open.computeIfAbsent(found.key, key -> found);
        settle(box);
        box.viewers++;
        log.accept(new LogEntry.Container(
                System.currentTimeMillis(), event.getPlayer().getUniqueId(), box.parts[0].spot(), box.type,
                ContainerAction.OPEN, null, null, 0, "player"));
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onClick(InventoryClickEvent event) {
        touch(event.getView().getTopInventory(), event.getWhoClicked());
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDrag(InventoryDragEvent event) {
        touch(event.getView().getTopInventory(), event.getWhoClicked());
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onClose(InventoryCloseEvent event) {
        Open box = find(event.getInventory());
        if (box == null) {
            return;
        }
        settle(box);
        write(box, event.getPlayer().getUniqueId());
        if (--box.viewers <= 0) {
            box.hands.keySet().stream().toList().forEach(player -> write(box, player));
            open.remove(box.key);
        }
    }

    private void touch(Inventory top, HumanEntity player) {
        if (open.isEmpty()) {
            return;
        }
        Open box = find(top);
        if (box == null) {
            return;
        }
        settle(box);
        box.clicking = player.getUniqueId();
        if (!scheduled && plugin.isEnabled()) {
            scheduled = true;
            plugin.getServer().getScheduler().runTask(plugin, this::flush);
        }
    }

    private void flush() {
        scheduled = false;
        for (Open box : open.values()) {
            if (box.clicking != null) {
                settle(box);
            }
        }
    }

    /**
     * Übernimmt den jetzigen Inhalt aller offenen Truhen. Aufgerufen, bevor und nachdem VaultLog
     * selbst etwas hineinlegt, damit das niemandem zugerechnet wird.
     */
    public void refresh() {
        open.values().forEach(this::settle);
    }

    /** Alle paar Sekunden: schreibt, was schon länger offen ist. */
    public void tick() {
        long now = System.currentTimeMillis();
        for (Open box : open.values()) {
            for (Map.Entry<UUID, Hand> hand : Map.copyOf(box.hands).entrySet()) {
                if (now - hand.getValue().since >= HOLD_MS) {
                    write(box, hand.getKey());
                }
            }
        }
    }

    /** Meldet alles sofort, auch aus Truhen, die noch jemand offen hat. */
    public void publish() {
        for (Open box : open.values()) {
            settle(box);
            Map.copyOf(box.hands).keySet().forEach(player -> write(box, player));
        }
    }

    /** Beim Ausschalten: nichts liegen lassen. */
    public void finish() {
        publish();
        open.clear();
    }

    /** Ordnet alles seit dem letzten Stand der klickenden Person zu und nimmt den neuen Stand auf. */
    private void settle(Open box) {
        ItemStack[] now = box.inventory.getContents();
        UUID player = box.clicking;
        box.clicking = null;
        if (box.baseline == null || box.baseline.length != now.length) {
            box.baseline = new ItemStack[now.length];
            player = null;
        }
        for (int slot = 0; slot < now.length; slot++) {
            ItemStack before = box.baseline[slot];
            ItemStack after = now[slot];
            boolean empty = after == null || after.isEmpty();
            if (before == null ? empty : !empty && before.equals(after)) {
                continue;
            }
            ItemStack kept = empty ? null : after.clone();
            if (player != null) {
                Hand hand = box.hands.computeIfAbsent(player, id -> new Hand());
                if (before != null) {
                    count(hand, before, -before.getAmount(), slot);
                }
                if (kept != null) {
                    count(hand, kept, kept.getAmount(), slot);
                }
            }
            box.baseline[slot] = kept;
        }
    }

    private static void count(Hand hand, ItemStack item, int amount, int slot) {
        hand.last = System.currentTimeMillis();
        if (hand.since == 0) {
            hand.since = hand.last;
        }
        Net net = hand.changes.computeIfAbsent(item.asOne(), key -> {
            Net fresh = new Net();
            fresh.slot = slot;
            return fresh;
        });
        net.amount += amount;
    }

    private void write(Open box, UUID player) {
        Hand hand = box.hands.remove(player);
        if (hand == null) {
            return;
        }
        hand.changes.forEach((item, net) -> {
            if (net.amount != 0) {
                Part part = box.part(net.slot);
                log.accept(new LogEntry.Container(
                        hand.last, player, part.spot(), box.type,
                        net.amount < 0 ? ContainerAction.TAKE : ContainerAction.PUT,
                        net.slot - part.firstSlot(), item, Math.abs(net.amount), "player"));
            }
        });
    }

    private Open find(Inventory inventory) {
        Open described = describe(inventory);
        return described == null ? null : open.get(described.key);
    }

    /** {@code null} für Werkbank, eigenes Inventar, Endertruhe und Menüs anderer Plugins. */
    private static Open describe(Inventory inventory) {
        InventoryHolder holder = inventory.getHolder(false);
        switch (holder) {
            case DoubleChest chest -> {
                Location left = location(chest.getLeftSide());
                Location right = location(chest.getRightSide());
                if (left == null || right == null) {
                    return null;
                }
                Spot first = Spot.of(left);
                return new Open(first, inventory, BlockWatch.name(left.getBlock().getType()),
                        new Part(0, first), new Part(inventory.getSize() / 2, Spot.of(right)));
            }
            case Container container -> {
                return ofBlock(container, inventory);
            }
            case TileState state -> {
                return ofBlock(state, inventory);
            }
            case HumanEntity ignored -> {
                return null;
            }
            case Entity entity -> {
                return new Open(entity.getUniqueId(), inventory, entity.getType().getKey().getKey(),
                        new Part(0, Spot.of(entity.getLocation())));
            }
            case null, default -> {
                return null;
            }
        }
    }

    private static Open ofBlock(BlockState state, Inventory inventory) {
        if (!state.isPlaced()) {
            return null;
        }
        Spot spot = Spot.of(state.getBlock());
        return new Open(spot, inventory, BlockWatch.name(state.getType()), new Part(0, spot));
    }

    private static Location location(InventoryHolder side) {
        return side instanceof BlockState state && state.isPlaced() ? state.getLocation() : null;
    }
}
