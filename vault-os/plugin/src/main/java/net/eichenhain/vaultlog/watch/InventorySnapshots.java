package net.eichenhain.vaultlog.watch;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import net.eichenhain.vaultlog.log.LogEntry;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;

/**
 * Momentaufnahmen der Inventare: beim Beitritt, beim Verlassen, vor dem Tod und regelmäßig
 * dazwischen. Hat sich seit der letzten Aufnahme nichts geändert, entfällt sie. (Opus 5.6)
 */
public final class InventorySnapshots {

    /** 41 Plätze der Person, dahinter 27 der Endertruhe. */
    public static final int SIZE = 41 + 27;

    private final Consumer<LogEntry> log;
    private final boolean enabled;
    private final Map<UUID, ItemStack[]> last = new HashMap<>();

    public InventorySnapshots(Consumer<LogEntry> log, boolean enabled) {
        this.log = log;
        this.enabled = enabled;
    }

    public void take(Player player, String kind, String note) {
        if (!enabled) {
            return;
        }
        ItemStack[] items = of(player);
        if (kind.equals("interval") && Arrays.equals(items, last.get(player.getUniqueId()))) {
            return;
        }
        last.put(player.getUniqueId(), items);
        log.accept(new LogEntry.Inventory(System.currentTimeMillis(), player.getUniqueId(), kind, note, items));
    }

    /** Kopien von allem, was eine Person trägt und in der Endertruhe hat. */
    public static ItemStack[] of(Player player) {
        ItemStack[] items = new ItemStack[SIZE];
        copy(player.getInventory().getContents(), items, 0, 41);
        copy(player.getEnderChest().getContents(), items, 41, 27);
        return items;
    }

    public void forget(UUID player) {
        last.remove(player);
    }

    private static void copy(ItemStack[] from, ItemStack[] to, int offset, int size) {
        for (int i = 0; i < Math.min(from.length, size); i++) {
            to[offset + i] = from[i] == null || from[i].isEmpty() ? null : from[i].clone();
        }
    }
}
