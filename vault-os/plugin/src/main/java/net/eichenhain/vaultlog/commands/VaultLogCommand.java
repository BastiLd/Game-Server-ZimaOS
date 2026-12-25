package net.eichenhain.vaultlog.commands;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.TreeSet;
import java.util.stream.Stream;
import net.eichenhain.vaultlog.api.WebInterface;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.rollback.InventoryService;
import net.eichenhain.vaultlog.rollback.RollbackService;
import net.eichenhain.vaultlog.storage.Database;
import net.eichenhain.vaultlog.text.Messages;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Registry;
import org.bukkit.World;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.RemoteConsoleCommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.plugin.Plugin;

/**
 * Die Unterbefehle von {@code /vaultlog} (Kurzform {@code /vl}): nachsehen, suchen, blättern,
 * hingehen, zurücksetzen, Inventare und der Zustand des Protokolls. Rechte stehen in der {@code plugin.yml}. (Opus 5.6)
 */
public final class VaultLogCommand implements TabExecutor {

    private static final int NEAR = 5;
    private static final String FORCE = "#force";
    /** Antworten hierauf kommen später und damit für RCON zu spät. */
    private static final List<String> SLOW = List.of(
            "l", "lookup", "page", "status", "rollback", "rb", "restore", "rs", "undo", "confirm", "cancel", "inv",
            "inventory");

    private final Plugin plugin;
    private final LookupService lookups;
    private final Inspector inspector;
    private final RollbackService rollbacks;
    private final InventoryService inventories;
    private final LogWriter writer;
    private final Database database;
    /** {@code null}, wenn die Weboberfläche aus ist. */
    private final WebInterface web;

    public VaultLogCommand(
            Plugin plugin, LookupService lookups, Inspector inspector, RollbackService rollbacks,
            InventoryService inventories, LogWriter writer, Database database, WebInterface web) {
        this.plugin = plugin;
        this.lookups = lookups;
        this.inspector = inspector;
        this.rollbacks = rollbacks;
        this.inventories = inventories;
        this.writer = writer;
        this.database = database;
        this.web = web;
    }

    @Override
    public boolean onCommand(CommandSender caller, Command command, String label, String[] args) {
        Messages messages = Messages.of(caller);
        String name = args.length == 0 ? "help" : args[0].toLowerCase(Locale.ROOT);
        CommandSender sender = caller;
        if (caller instanceof RemoteConsoleCommandSender && SLOW.contains(name)) {
            // RCON (auch die Konsole im Panel) nimmt keine späteren Antworten an, die Konsole schon.
            tell(caller, "see-console");
            sender = plugin.getServer().getConsoleSender();
        }
        List<String> rest = args.length == 0 ? List.of() : Arrays.asList(args).subList(1, args.length);
        switch (name) {
            case "help", "?" -> help(sender, messages);
            case "i", "inspect" -> {
                if (allowed(sender, "vaultlog.inspect") && player(sender) instanceof Player player) {
                    tell(sender, inspector.toggle(player) ? "inspect.on" : "inspect.off");
                }
            }
            case "near" -> {
                if (allowed(sender, "vaultlog.lookup") && player(sender) != null) {
                    List<String> words = new ArrayList<>(rest);
                    if (words.stream().noneMatch(word -> word.startsWith("r:"))) {
                        words.add("r:" + NEAR);
                    }
                    lookup(sender, words);
                }
            }
            case "l", "lookup" -> {
                if (allowed(sender, "vaultlog.lookup")) {
                    if (rest.isEmpty()) {
                        help(sender, messages);
                    } else if (rest.size() == 1 && rest.getFirst().matches("\\d{1,6}")) {
                        page(sender, rest.getFirst()); // Wie bei CoreProtect: "/co l 2" blättert.
                    } else {
                        lookup(sender, rest);
                    }
                }
            }
            case "page" -> {
                // Auch wer nur nachsehen darf, muss in der Geschichte eines Blocks blättern können.
                if (sender.hasPermission("vaultlog.inspect") || allowed(sender, "vaultlog.lookup")) {
                    page(sender, rest.isEmpty() ? "1" : rest.getFirst());
                }
            }
            case "tp" -> {
                if (allowed(sender, "vaultlog.lookup") && player(sender) instanceof Player player) {
                    teleport(player, rest);
                }
            }
            case "rollback", "rb" -> rollback(sender, rest, true);
            case "restore", "rs" -> rollback(sender, rest, false);
            case "undo" -> {
                if (allowed(sender, "vaultlog.rollback")) {
                    rollbacks.undo(sender);
                }
            }
            case "confirm", "apply" -> {
                if (allowed(sender, "vaultlog.rollback")) {
                    rollbacks.confirm(sender);
                }
            }
            case "cancel" -> rollbacks.cancel(sender, true);
            case "inv", "inventory" -> {
                if (allowed(sender, "vaultlog.inventory")) {
                    inventory(sender, rest);
                }
            }
            case "web" -> web(sender, rest);
            case "status" -> status(sender, messages);
            default -> tell(sender, "unknown-command", Placeholder.unparsed("value", args[0]));
        }
        return true;
    }

    private void help(CommandSender sender, Messages messages) {
        for (String line : List.of(
                "help", "help.inspect", "help.near", "help.lookup", "help.filter", "help.page", "help.rollback", "help.undo",
                "help.inventory", "help.web", "help.status")) {
            sender.sendMessage(messages.get(line));
        }
    }

    private void web(CommandSender sender, List<String> rest) {
        if (!allowed(sender, "vaultlog.web")) {
            return;
        }
        if (web == null) {
            tell(sender, "web.off");
        } else if (rest.size() == 2 && rest.getFirst().equals("reset")) {
            // Im Spiel ginge das nicht: Wer das Konto gestohlen hat, soll nicht auch die PIN loswerden.
            if (sender instanceof Player) {
                tell(sender, "web.console");
            } else {
                web.reset(rest.get(1));
                tell(sender, "web.reset", Placeholder.unparsed("name", rest.get(1)));
            }
        } else if (player(sender) instanceof Player player) {
            web.invite(player);
        }
    }

    private void lookup(CommandSender sender, List<String> words) {
        Spot here = sender instanceof Player player ? Spot.of(player.getLocation()) : null;
        try {
            LogQuery query = QueryParser.parse(words, here, System.currentTimeMillis(), VaultLogCommand::exists);
            lookups.search(sender, query, null);
        } catch (QueryParser.Mistake mistake) {
            explain(sender, mistake);
        }
    }

    private static void explain(CommandSender sender, QueryParser.Mistake mistake) {
        tell(sender, mistake.key,
                Placeholder.unparsed("value", mistake.value),
                Placeholder.unparsed("list", String.join(", ", new TreeSet<>(QueryParser.ACTIONS.keySet()))));
    }

    private void rollback(CommandSender sender, List<String> rest, boolean back) {
        if (!allowed(sender, "vaultlog.rollback")) {
            return;
        }
        // "#preview" kennen Umsteiger von CoreProtect. Hier gibt es die Vorschau immer.
        List<String> words = new ArrayList<>(rest);
        boolean force = words.removeIf(word -> word.equalsIgnoreCase(FORCE));
        words.removeIf(word -> word.equalsIgnoreCase("#preview"));
        Spot here = sender instanceof Player player ? Spot.of(player.getLocation()) : null;
        try {
            long now = System.currentTimeMillis();
            LogQuery query = QueryParser.parse(words, here, now, VaultLogCommand::exists);
            if (query.fromAt() == 0) {
                tell(sender, "rollback.need-time");
            } else if (query.everywhere()) {
                tell(sender, "rollback.need-who");
            } else {
                rollbacks.preview(sender, query, now, back, force, String.join(" ", rest));
            }
        } catch (QueryParser.Mistake mistake) {
            explain(sender, mistake);
        }
    }

    private void inventory(CommandSender sender, List<String> rest) {
        try {
            if (rest.isEmpty()) {
                tell(sender, "inventory.usage");
            } else if (rest.size() > 1 && rest.getFirst().equals("view")) {
                if (player(sender) instanceof Player player) {
                    inventories.view(player, Long.parseLong(rest.get(1)));
                }
            } else if (rest.size() > 1 && rest.getFirst().equals("give")) {
                inventories.give(sender, Long.parseLong(rest.get(1)));
            } else {
                int page = rest.size() > 1 ? Math.clamp(Integer.parseInt(rest.get(1)), 1, 100_000) : 1;
                inventories.list(sender, rest.getFirst(), page);
            }
        } catch (NumberFormatException wrong) {
            tell(sender, "bad-word", Placeholder.unparsed("value", rest.get(1)));
        }
    }

    /** Ob das Spiel diesen Block, dieses Item oder dieses Wesen kennt. */
    public static boolean exists(String name) {
        NamespacedKey key = NamespacedKey.fromString(name);
        return Material.matchMaterial(name) != null || (key != null && Registry.ENTITY_TYPE.get(key) != null);
    }

    private void page(CommandSender sender, String number) {
        try {
            lookups.page(sender, Math.clamp(Integer.parseInt(number), 1, 100_000));
        } catch (NumberFormatException wrong) {
            tell(sender, "bad-word", Placeholder.unparsed("value", number));
        }
    }

    private void teleport(Player player, List<String> words) {
        // Weltnamen dürfen Leerzeichen haben, die letzten drei Wörter sind der Ort.
        int size = words.size();
        if (size < 4) {
            tell(player, "bad-place", Placeholder.unparsed("value", String.join(" ", words)));
            return;
        }
        String name = String.join(" ", words.subList(0, size - 3));
        World world = plugin.getServer().getWorld(name);
        if (world == null) {
            tell(player, "bad-world", Placeholder.unparsed("value", name));
            return;
        }
        try {
            int x = Integer.parseInt(words.get(size - 3));
            int y = Integer.parseInt(words.get(size - 2));
            int z = Integer.parseInt(words.get(size - 1));
            Location to = new Location(
                    world, x + 0.5, y, z + 0.5, player.getLocation().getYaw(), player.getLocation().getPitch());
            player.teleportAsync(to).thenAccept(done -> {
                if (done) {
                    tell(player, "teleported",
                            Placeholder.unparsed("x", String.valueOf(x)),
                            Placeholder.unparsed("y", String.valueOf(y)),
                            Placeholder.unparsed("z", String.valueOf(z)));
                }
            });
        } catch (NumberFormatException wrong) {
            tell(player, "bad-place", Placeholder.unparsed("value", String.join(" ", words)));
        }
    }

    private void status(CommandSender sender, Messages messages) {
        sender.sendMessage(messages.get(
                "status.title", Placeholder.unparsed("version", plugin.getPluginMeta().getVersion())));
        String trouble = writer.trouble();
        sender.sendMessage(messages.get(
                trouble == null ? "status.ok" : "status.trouble",
                Placeholder.unparsed("value", trouble == null ? "" : trouble),
                Placeholder.unparsed("written", number(writer.written())),
                Placeholder.unparsed("pending", number(writer.pending())),
                Placeholder.unparsed("dropped", number(writer.dropped()))));
        lookups.read(connection -> {
            try (Statement statement = connection.createStatement();
                    ResultSet row = statement.executeQuery(
                            "SELECT (SELECT COUNT(*) FROM block_log), (SELECT COUNT(*) FROM container_log),"
                                    + " (SELECT COUNT(*) FROM entity_log), (SELECT COUNT(*) FROM position_blocks)")) {
                row.next();
                return new long[] {row.getLong(1), row.getLong(2), row.getLong(3), row.getLong(4)};
            }
        }, (rows, failed) -> {
            if (failed == null) {
                sender.sendMessage(messages.get(
                        "status.rows",
                        Placeholder.unparsed("blocks", number(rows[0])),
                        Placeholder.unparsed("containers", number(rows[1])),
                        Placeholder.unparsed("entities", number(rows[2])),
                        Placeholder.unparsed("minutes", number(rows[3]))));
            }
            sender.sendMessage(messages.get(
                    "status.database",
                    Placeholder.unparsed("size", String.format(Locale.ROOT, "%.1f MB", size() / 1e6)),
                    Placeholder.unparsed("ms", String.format(Locale.ROOT, "%.0f", writer.lastBatchMs()))));
        });
    }

    private long size() {
        Path file = database.file();
        long total = 0;
        for (Path part : List.of(file, file.resolveSibling(file.getFileName() + "-wal"))) {
            try {
                total += Files.exists(part) ? Files.size(part) : 0;
            } catch (IOException ignored) {
                // Nur eine Anzeige.
            }
        }
        return total;
    }

    private static String number(long value) {
        return String.format(Locale.GERMANY, "%,d", value);
    }

    private static void tell(CommandSender sender, String key, TagResolver... values) {
        Messages messages = Messages.of(sender);
        sender.sendMessage(messages.get("prefix").append(messages.get(key, values)));
    }

    private static boolean allowed(CommandSender sender, String right) {
        if (sender.hasPermission(right)) {
            return true;
        }
        tell(sender, "no-permission", Placeholder.unparsed("right", right));
        return false;
    }

    private static Player player(CommandSender sender) {
        if (sender instanceof Player player) {
            return player;
        }
        tell(sender, "only-player");
        return null;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String label, String[] args) {
        String word = args[args.length - 1].toLowerCase(Locale.ROOT);
        if (args.length == 1) {
            return Stream.of(
                            "inspect", "near", "lookup", "page", "rollback", "restore", "undo", "confirm", "cancel",
                            "inventory", "web", "status", "help")
                    .filter(name -> name.startsWith(word)).toList();
        }
        String name = args[0].toLowerCase(Locale.ROOT);
        if (List.of("inv", "inventory").contains(name) && args.length == 2) {
            return online(sender).filter(player -> player.toLowerCase(Locale.ROOT).startsWith(word)).toList();
        }
        boolean changes = List.of("rollback", "rb", "restore", "rs").contains(name);
        if (!changes && !List.of("l", "lookup", "near").contains(name)) {
            return List.of();
        }
        int colon = word.indexOf(':');
        if (colon < 0) {
            return Stream.concat(QueryParser.KEYS.stream(), changes ? Stream.of(FORCE) : Stream.empty())
                    .filter(key -> key.startsWith(word))
                    .filter(key -> Arrays.stream(args).noneMatch(arg -> arg.startsWith(key)))
                    .toList();
        }
        String key = word.substring(0, colon + 1);
        // Nach einem Komma geht es mit dem nächsten Wert weiter.
        int start = Math.max(colon, word.lastIndexOf(',')) + 1;
        String fixed = args[args.length - 1].substring(0, start);
        String typed = word.substring(start);
        Stream<String> values = switch (key) {
            case "u:" -> Stream.concat(
                    online(sender),
                    Stream.of("#tnt", "#creeper", "#fire", "#lava", "#water"));
            case "t:" -> Stream.of("30m", "1h", "12h", "1d", "1w");
            case "r:" -> Stream.of("5", "10", "25", "100", "#global");
            case "a:" -> QueryParser.ACTIONS.keySet().stream().sorted();
            case "i:", "e:" -> typed.isEmpty()
                    ? Stream.of("diamond_ore", "chest", "tnt")
                    : Registry.MATERIAL.stream().map(material -> material.getKey().getKey());
            default -> Stream.empty();
        };
        return values.filter(value -> value.toLowerCase(Locale.ROOT).startsWith(typed))
                .limit(50).map(value -> fixed + value).toList();
    }

    private Stream<String> online(CommandSender sender) {
        return plugin.getServer().getOnlinePlayers().stream()
                .filter(other -> !(sender instanceof Player player) || player.canSee(other))
                .map(Player::getName);
    }
}
