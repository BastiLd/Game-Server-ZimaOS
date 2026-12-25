package net.eichenhain.vaultlog.api;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import net.eichenhain.vaultlog.commands.LookupService.Read;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.storage.Database;

/**
 * Ein Thread mit eigener Verbindung, der für die Weboberfläche liest. So hält eine große Abfrage
 * weder das Spiel noch die Suche im Chat auf. Was zu lange braucht, wird abgebrochen. (Opus 5.6)
 */
final class WebReader {

    private static final int WAITING = 64;
    private static final long LONGEST_SECONDS = 15;

    private final Database database;
    private final LogWriter writer;
    private final ThreadPoolExecutor reader = new ThreadPoolExecutor(
            1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(WAITING), task -> daemon(task, "VaultLog-Web-Leser"));
    private final ScheduledExecutorService watchdog =
            Executors.newSingleThreadScheduledExecutor(task -> daemon(task, "VaultLog-Web-Wächter"));
    private Connection connection;

    WebReader(Database database, LogWriter writer) {
        this.database = database;
        this.writer = writer;
    }

    <T> T read(Read<T> work) {
        Future<T> answer;
        try {
            answer = reader.submit(() -> run(work));
        } catch (RejectedExecutionException full) {
            throw new ApiError(503, "busy");
        }
        try {
            return answer.get(4 * LONGEST_SECONDS, TimeUnit.SECONDS);
        } catch (ExecutionException failed) {
            if (failed.getCause() instanceof ApiError known) {
                throw known;
            }
            if (failed.getCause() instanceof SQLException sql && (sql.getErrorCode() & 0xff) == 9) {
                throw new ApiError(503, "slow"); // SQLITE_INTERRUPT
            }
            throw new IllegalStateException(failed.getCause());
        } catch (InterruptedException | java.util.concurrent.TimeoutException late) {
            answer.cancel(false);
            throw new ApiError(503, "busy");
        }
    }

    private <T> T run(Read<T> work) throws SQLException, InterruptedException {
        writer.settle(Duration.ofMillis(500));
        if (connection == null) {
            connection = database.openReader();
        }
        try (Statement guard = connection.createStatement()) {
            ScheduledFuture<?> stop = watchdog.schedule(() -> {
                guard.cancel(); // Unterbricht alles, was auf dieser Verbindung läuft.
                return null;
            }, LONGEST_SECONDS, TimeUnit.SECONDS);
            try {
                return work.from(connection);
            } finally {
                stop.cancel(false);
            }
        }
    }

    void close() {
        watchdog.shutdownNow();
        reader.getQueue().clear();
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
            reader.awaitTermination(3, TimeUnit.SECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    private static Thread daemon(Runnable task, String name) {
        Thread thread = new Thread(task, name);
        thread.setDaemon(true);
        return thread;
    }
}
