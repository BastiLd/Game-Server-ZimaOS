package net.eichenhain.vaultlog.rollback;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import net.eichenhain.vaultlog.commands.LookupService;
import net.eichenhain.vaultlog.log.EventLog;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.storage.ItemCodec;
import net.eichenhain.vaultlog.text.Messages;
import net.eichenhain.vaultlog.text.RowText;
import net.eichenhain.vaultlog.watch.InventorySnapshots;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.format.TextDecoration;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;
import org.bukkit.Material;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.PlayerInventory;
import org.bukkit.plugin.Plugin;

/**
 * Frühere Inventare einer Person ansehen und zurückgeben, zum Beispiel nach einem Tod durch
 * einen Fehler. Zurückgeben löscht nie etwas: Was schon da ist, bleibt, und was nicht passt,
 * liegt vor den Füßen. (Opus 5.6)
 */
public final class InventoryService implements Listener {

    private static final int PAGE = 8;
    private static final int OWN = 41;
    private static final int CHEST_BUTTON = 52;
    private static final int GIVE_BUTTON = 53;

    private record Entry(long id, long at, String kind, String note, int stacks) {}

    private record Saved(long id, long at, UUID player, String name, ItemStack[] items) {}

    /** Ein Fenster, aus dem sich nichts herausnehmen lässt. */
    private static final class View implements InventoryHolder {
        final Saved saved;
        final boolean ender;
        Inventory inventory;

        View(Saved saved, boolean ender) {
            this.saved = saved;
            this.ender = ender;
        }

        @Override
        public Inventory getInventory() {
            return inventory;
        }
    }

    private final Plugin plugin;
    private final LookupService lookups;
    private final EventLog log;
    private final InventorySnapshots snapshots;

    public InventoryService(Plugin plugin, LookupService lookups, EventLog log, InventorySnapshots snapshots) {
        this.plugin = plugin;
        this.lookups = lookups;
        this.log = log;
        this.snapshots = snapshots;
    }

    /** Listet die Momentaufnahmen einer Person, neueste zuerst. */
    public void list(CommandSender sender, String name, int page) {
        lookups.read(Duration.ofSeconds(2), connection -> {
            List<Entry> found = new ArrayList<>();
            try (PreparedStatement statement = connection.prepareStatement(
                    "SELECT s.id, s.at, s.kind, s.note, json_array_length(s.contents) FROM inventory_snapshots s"
                            + " JOIN players p ON p.uuid = s.player_uuid WHERE p.name = ? COLLATE NOCASE"
                            + " AND s.data IS NOT NULL ORDER BY s.at DESC LIMIT ? OFFSET ?")) {
                statement.setString(1, name);
                statement.setInt(2, PAGE + 1);
                statement.setInt(3, (page - 1) * PAGE);
                try (ResultSet row = statement.executeQuery()) {
                    while (row.next()) {
                        found.add(new Entry(
                                row.getLong(1), row.getLong(2), row.getString(3), row.getString(4), row.getInt(5)));
                    }
                }
            }
            return found;
        }, (found, problem) -> {
            Messages messages = Messages.of(sender);
            if (problem != null || found.isEmpty()) {
                tell(sender, problem != null ? "failed" : "inventory.none", Placeholder.unparsed("name", name));
                return;
            }
            sender.sendMessage(messages.get("header", Placeholder.component("title", messages.get(
                    "inventory.title", Placeholder.unparsed("name", name),
                    Placeholder.unparsed("page", String.valueOf(page))))));
            RowText text = new RowText(messages, System.currentTimeMillis());
            for (Entry entry : found.subList(0, Math.min(PAGE, found.size()))) {
                String reason = "inventory.kind." + (entry.note() == null ? entry.kind() : entry.note());
                sender.sendMessage(Component.textOfChildren(
                        text.time(entry.at()), Component.space(),
                        messages.has(reason) ? messages.get(reason) : Component.text(String.valueOf(entry.note())),
                        Component.space(),
                        messages.get("inventory.stacks", Placeholder.unparsed("n", String.valueOf(entry.stacks()))),
                        Component.space(), button(messages, "inventory.view", "/vaultlog inv view " + entry.id()),
                        Component.space(), button(messages, "inventory.give", "/vaultlog inv give " + entry.id())));
            }
            Component links = Component.empty();
            if (page > 1) {
                links = links.append(button(messages, "newer", "/vaultlog inv " + name + " " + (page - 1)))
                        .append(Component.text("  "));
            }
            if (found.size() > PAGE) {
                links = links.append(button(messages, "older", "/vaultlog inv " + name + " " + (page + 1)));
            }
            if (page > 1 || found.size() > PAGE) {
                sender.sendMessage(links);
            }
        });
    }

    public void view(Player viewer, long id) {
        load(viewer, id, saved -> show(viewer, saved, false));
    }

    /** Gibt zurück, was die Person damals bei sich hatte, ohne Endertruhe. */
    public void give(CommandSender sender, long id) {
        load(sender, id, saved -> give(sender, saved));
    }

    private void load(CommandSender sender, long id, java.util.function.Consumer<Saved> then) {
        lookups.read(Duration.ofSeconds(2), connection -> {
            try (PreparedStatement statement = connection.prepareStatement(
                    "SELECT s.at, s.player_uuid, p.name, s.data FROM inventory_snapshots s"
                            + " JOIN players p ON p.uuid = s.player_uuid WHERE s.id = ? AND s.data IS NOT NULL")) {
                statement.setLong(1, id);
                try (ResultSet row = statement.executeQuery()) {
                    return row.next()
                            ? new Object[] {row.getLong(1), row.getString(2), row.getString(3), row.getBytes(4)}
                            : null;
                }
            }
        }, (row, problem) -> {
            if (problem != null || row == null) {
                tell(sender, problem != null ? "failed" : "inventory.gone");
                return;
            }
            ItemStack[] items = ItemStack.deserializeItemsFromBytes(ItemCodec.inflate((byte[]) row[3]));
            then.accept(new Saved(id, (long) row[0], UUID.fromString((String) row[1]), (String) row[2], items));
        });
    }

    private void show(Player viewer, Saved saved, boolean ender) {
        if (!viewer.isOnline()) {
            return;
        }
        Messages messages = Messages.of(viewer);
        View view = new View(saved, ender);
        view.inventory = plugin.getServer().createInventory(view, 54, messages.get(
                ender ? "inventory.window.ender" : "inventory.window", Placeholder.unparsed("name", saved.name())));
        ItemStack[] items = saved.items();
        if (ender) {
            for (int slot = OWN; slot < Math.min(items.length, InventorySnapshots.SIZE); slot++) {
                view.inventory.setItem(slot - OWN, items[slot]);
            }
        } else {
            for (int slot = 0; slot < Math.min(items.length, OWN); slot++) {
                // Wie im Spiel: oben der Rucksack, darunter die Leiste, ganz unten Rüstung und Nebenhand.
                int place = slot < 9 ? 27 + slot : slot < 36 ? slot - 9 : slot == 40 ? 50 : 45 + 39 - slot;
                view.inventory.setItem(place, items[slot]);
            }
        }
        ItemStack line = icon(Material.GRAY_STAINED_GLASS_PANE, Component.empty());
        for (int slot = 36; slot < 45; slot++) {
            view.inventory.setItem(slot, line);
        }
        view.inventory.setItem(CHEST_BUTTON, icon(
                ender ? Material.CHEST : Material.ENDER_CHEST,
                messages.get(ender ? "inventory.button.own" : "inventory.button.ender")));
        view.inventory.setItem(GIVE_BUTTON, icon(Material.LIME_DYE, messages.get("inventory.button.give")));
        viewer.openInventory(view.inventory);
    }

    private static ItemStack icon(Material material, Component name) {
        ItemStack item = ItemStack.of(material);
        item.editMeta(meta -> meta.itemName(name.decoration(TextDecoration.ITALIC, false)));
        return item;
    }

    private void give(CommandSender sender, Saved saved) {
        Player owner = plugin.getServer().getPlayer(saved.player());
        if (owner == null || owner.isDead()) {
            tell(sender, "inventory.offline", Placeholder.unparsed("name", saved.name()));
            return;
        }
        snapshots.take(owner, "event", "restore");
        PlayerInventory inventory = owner.getInventory();
        List<ItemStack> rest = new ArrayList<>();
        int stacks = 0;
        for (int slot = 0; slot < Math.min(saved.items().length, OWN); slot++) {
            ItemStack item = saved.items()[slot];
            if (item == null || item.isEmpty()) {
                continue;
            }
            stacks++;
            ItemStack there = inventory.getItem(slot);
            if (there == null || there.isEmpty()) {
                inventory.setItem(slot, item.clone());
            } else {
                rest.add(item.clone());
            }
        }
        int dropped = 0;
        for (ItemStack item : rest) {
            for (ItemStack left : inventory.addItem(item).values()) {
                owner.getWorld().dropItem(owner.getLocation(), left);
                dropped++;
            }
        }
        log.record(new LogEntry.Audit(
                System.currentTimeMillis(), sender instanceof Player player ? player.getUniqueId() : null,
                "inventory.restore", saved.name() + " #" + saved.id(), true));
        TagResolver[] values = {
            Placeholder.unparsed("name", saved.name()), Placeholder.unparsed("n", String.valueOf(stacks)),
            Placeholder.unparsed("dropped", String.valueOf(dropped))
        };
        tell(sender, dropped > 0 ? "inventory.given.dropped" : "inventory.given", values);
        if (!sender.equals(owner)) {
            tell(owner, dropped > 0 ? "inventory.received.dropped" : "inventory.received", values);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onClick(InventoryClickEvent event) {
        if (!(event.getView().getTopInventory().getHolder(false) instanceof View view)) {
            return;
        }
        event.setCancelled(true);
        if (!(event.getWhoClicked() instanceof Player viewer)) {
            return;
        }
        if (event.getRawSlot() == CHEST_BUTTON) {
            plugin.getServer().getScheduler().runTask(plugin, () -> show(viewer, view.saved, !view.ender));
        } else if (event.getRawSlot() == GIVE_BUTTON) {
            plugin.getServer().getScheduler().runTask(plugin, () -> {
                viewer.closeInventory();
                give(viewer, view.saved);
            });
        }
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onDrag(InventoryDragEvent event) {
        if (event.getView().getTopInventory().getHolder(false) instanceof View) {
            event.setCancelled(true);
        }
    }

    private static Component button(Messages messages, String key, String command) {
        return messages.get(key).clickEvent(ClickEvent.runCommand(command))
                .hoverEvent(HoverEvent.showText(Component.text(command)));
    }

    private static void tell(CommandSender sender, String key, TagResolver... values) {
        Messages messages = Messages.of(sender);
        sender.sendMessage(messages.get("prefix").append(messages.get(key, values)));
    }
}
