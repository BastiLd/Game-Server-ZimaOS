package net.eichenhain.vaultlog.commands;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.logging.Level;
import net.eichenhain.vaultlog.log.EventLog;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Page;
import net.eichenhain.vaultlog.log.LogQuery.Row;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.storage.Database;
import net.eichenhain.vaultlog.text.Messages;
import net.eichenhain.vaultlog.text.RowText;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.plugin.Plugin;

/**
 * Sucht neben dem Spiel in der Datenbank und schickt das Ergebnis seitenweise in den Chat. Der
 * Server wartet dabei nie. (Opus 5.6)
 */
public final class LookupService {

    private static final int PAGE = 8;
    private static final UUID CONSOLE = new UUID(0, 0);

    private record Search(LogQuery query, Spot block) {}

    /** Arbeit mit einer Verbindung zum Lesen. */
    public interface Read<T> {
        T from(Connection connection) throws SQLException;
    }

    private final Plugin plugin;
    private final Database database;
    private final LogWriter writer;
    private final EventLog log;
    private final Map<UUID, Search> last = new ConcurrentHashMap<>();
    private final Set<UUID> running = ConcurrentHashMap.newKeySet();
    private final ExecutorService reader = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "VaultLog-Leser");
        thread.setDaemon(true);
        return thread;
    });
    private Connection connection;

    public LookupService(Plugin plugin, Database database, LogWriter writer, EventLog log) {
        this.plugin = plugin;
        this.database = database;
        this.writer = writer;
        this.log = log;
    }

    /** @param block der eine Block, um den es geht, sonst {@code null} */
    public void search(CommandSender sender, LogQuery query, Spot block) {
        UUID id = id(sender);
        last.put(id, new Search(query, block));
        log.record(new LogEntry.Audit(
                System.currentTimeMillis(), sender instanceof Player player ? player.getUniqueId() : null,
                block == null ? "log.lookup" : "log.inspect", cut(query.describe()), true));
        show(sender, 1);
    }

    public void page(CommandSender sender, int page) {
        if (!last.containsKey(id(sender))) {
            sender.sendMessage(Messages.of(sender).get("no-page"));
            return;
        }
        show(sender, page);
    }

    private void show(CommandSender sender, int page) {
        UUID id = id(sender);
        Search search = last.get(id);
        if (!running.add(id)) {
            sender.sendMessage(Messages.of(sender).get("busy"));
            return;
        }
        read(connection -> search.query().run(connection, (page - 1) * PAGE, PAGE), (result, failed) -> {
            running.remove(id);
            if (failed != null) {
                sender.sendMessage(Messages.of(sender).get("failed"));
            } else {
                print(sender, search, result, page);
            }
        });
    }

    /** Antwort auf {@link #read}: im Haupt-Thread, genau eines von beiden ist {@code null}. */
    public interface Answer<T> {
        void accept(T result, Exception failed);
    }

    public <T> void read(Read<T> work, Answer<T> answer) {
        read(Duration.ofSeconds(1), work, answer);
    }

    /** @param patience so lange wird höchstens gewartet, bis alles Bisherige gespeichert ist */
    public <T> void read(Duration patience, Read<T> work, Answer<T> answer) {
        reader.execute(() -> {
            T result = null;
            Exception failed = null;
            try {
                writer.settle(patience);
                if (connection == null) {
                    connection = database.openReader();
                }
                result = work.from(connection);
            } catch (SQLException | RuntimeException problem) {
                failed = problem;
                plugin.getLogger().log(Level.WARNING, "Suche fehlgeschlagen", problem);
            } catch (InterruptedException stopped) {
                return;
            }
            T found = result;
            Exception problem = failed;
            if (plugin.isEnabled()) {
                plugin.getServer().getScheduler().runTask(plugin, () -> answer.accept(found, problem));
            }
        });
    }

    private void print(CommandSender sender, Search search, Page page, int number) {
        Messages messages = Messages.of(sender);
        if (page.rows().isEmpty()) {
            sender.sendMessage(messages.get("prefix").append(messages.get("nothing")));
            return;
        }
        Spot block = search.block();
        Component title = block == null
                ? messages.get("title.lookup", Placeholder.unparsed("page", String.valueOf(number)))
                : messages.get(
                        "title.block", Placeholder.unparsed("page", String.valueOf(number)),
                        Placeholder.unparsed("x", String.valueOf(block.x())),
                        Placeholder.unparsed("y", String.valueOf(block.y())),
                        Placeholder.unparsed("z", String.valueOf(block.z())));
        sender.sendMessage(messages.get("header", Placeholder.component("title", title)));
        RowText text = new RowText(messages, System.currentTimeMillis());
        for (Row row : page.rows()) {
            sender.sendMessage(text.line(row, block == null));
        }
        Component links = Component.empty();
        if (number > 1) {
            links = links.append(link(messages, "newer", number - 1)).append(Component.text("  "));
        }
        if (page.more()) {
            links = links.append(link(messages, "older", number + 1));
        }
        if (number > 1 || page.more()) {
            sender.sendMessage(links);
        }
    }

    private static Component link(Messages messages, String key, int page) {
        return messages.get(key)
                .clickEvent(ClickEvent.runCommand("/vaultlog page " + page))
                .hoverEvent(HoverEvent.showText(
                        messages.get("hover.page", Placeholder.unparsed("page", String.valueOf(page)))));
    }

    public void forget(UUID player) {
        last.remove(player);
    }

    public void close() {
        reader.execute(() -> {
            try {
                if (connection != null) {
                    connection.close();
                }
            } catch (SQLException ignored) {
                // Beim Ausschalten ohne Folgen.
            }
        });
        reader.shutdown();
        try {
            if (!reader.awaitTermination(3, TimeUnit.SECONDS)) {
                reader.shutdownNow();
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    private static UUID id(CommandSender sender) {
        return sender instanceof Player player ? player.getUniqueId() : CONSOLE;
    }

    private static String cut(String text) {
        return text.length() <= 160 ? text : text.substring(0, 160);
    }
}
