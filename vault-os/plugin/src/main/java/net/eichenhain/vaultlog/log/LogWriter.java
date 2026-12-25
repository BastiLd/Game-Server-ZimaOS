package net.eichenhain.vaultlog.log;

import java.sql.SQLException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.LockSupport;
import java.util.logging.Level;
import java.util.logging.Logger;
import net.eichenhain.vaultlog.storage.Database;

/**
 * Die Warteschlange zwischen Spiel und Datenbank (Entscheidung 10). Der Haupt-Thread legt nur
 * ab, ein eigener Schreib-Thread speichert gebündelt. Ist die Datenbank gerade nicht
 * beschreibbar (Platte voll, Datei gesperrt), bleiben die Einträge liegen und werden später
 * geschrieben. Ein einzelner kaputter Eintrag hält die anderen nicht auf. (Opus 5.6)
 */
public final class LogWriter {

    private static final int BATCH = 4_000;
    private static final long PAUSE_NANOS = Duration.ofMillis(250).toNanos();

    /** Darüber wird verworfen, damit eine volle Platte nicht den ganzen Server mitreißt. */
    private final int limit;

    private final Database database;
    private final Logger logger;
    private final ConcurrentLinkedQueue<LogEntry> queue = new ConcurrentLinkedQueue<>();
    private final ConcurrentLinkedQueue<Job> jobs = new ConcurrentLinkedQueue<>();
    private final AtomicInteger pending = new AtomicInteger();
    private final AtomicInteger dropped = new AtomicInteger();
    private volatile boolean stopping;
    private volatile boolean abandon;
    private volatile long written;
    private volatile double lastBatchMs;
    private volatile String trouble;
    private Thread thread;

    /** Wartungsarbeit im Schreib-Thread; {@code true} heißt: noch nicht fertig, bald wieder. */
    public interface Job {
        boolean step() throws SQLException;
    }

    public LogWriter(Database database, Logger logger, int limit) {
        this.database = database;
        this.logger = logger;
        this.limit = limit;
    }

    /** Startet den Schreib-Thread. */
    public void start() {
        thread = new Thread(this::run, "VaultLog-Schreiber");
        thread.setDaemon(true);
        thread.start();
    }

    /**
     * Legt einen Eintrag ab. Blockiert den Aufrufer nie.
     *
     * @param entry der Eintrag
     */
    public void enqueue(LogEntry entry) {
        if (pending.get() >= limit) {
            if (dropped.getAndIncrement() == 0) {
                logger.severe("Die Warteschlange ist voll (" + limit + "), neue Einträge gehen verloren!");
            }
            return;
        }
        pending.incrementAndGet();
        queue.add(entry);
    }

    public void submit(Job job) {
        jobs.add(job);
    }

    /**
     * Anzahl der Einträge, die noch nicht gespeichert sind, für den Task-Manager.
     *
     * @return Länge der Warteschlange
     */
    public int pending() {
        return pending.get();
    }

    /** Wartet kurz, bis alles bisher Abgelegte lesbar ist. Nie aus dem Haupt-Thread aufrufen. */
    public void settle(Duration longest) throws InterruptedException {
        long deadline = System.nanoTime() + longest.toNanos();
        long target = written + pending.get();
        while (written < target && pending.get() > 0 && System.nanoTime() < deadline) {
            LockSupport.unpark(thread);
            Thread.sleep(10);
        }
    }

    public long written() {
        return written;
    }

    public int dropped() {
        return dropped.get();
    }

    public double lastBatchMs() {
        return lastBatchMs;
    }

    /** Letztes ungelöstes Problem beim Schreiben, sonst {@code null}. */
    public String trouble() {
        return trouble;
    }

    /**
     * Schreibt alles Ausstehende und beendet den Schreib-Thread.
     *
     * @param timeout so lange wird höchstens gewartet
     * @return Anzahl der Einträge, die nicht mehr gespeichert werden konnten
     */
    public int drainAndStop(Duration timeout) {
        stopping = true;
        if (thread == null) {
            return pending.get();
        }
        LockSupport.unpark(thread);
        try {
            thread.join(timeout.toMillis());
            if (thread.isAlive()) {
                abandon = true;
                LockSupport.unpark(thread);
                thread.join(6_000);
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
        return pending.get();
    }

    private void run() {
        List<LogEntry> batch = new ArrayList<>(BATCH);
        long retryNanos = PAUSE_NANOS;
        while (!abandon) {
            LogEntry next;
            while (batch.size() < BATCH && (next = queue.poll()) != null) {
                batch.add(next);
            }
            if (batch.isEmpty()) {
                if (stopping) {
                    return;
                }
                runJob();
                LockSupport.parkNanos(PAUSE_NANOS);
                continue;
            }
            long start = System.nanoTime();
            if (store(batch)) {
                pending.addAndGet(-batch.size());
                written += batch.size();
                lastBatchMs = (System.nanoTime() - start) / 1e6;
                boolean full = batch.size() == BATCH;
                batch.clear();
                retryNanos = PAUSE_NANOS;
                if (trouble != null) {
                    logger.info("Die Datenbank ist wieder beschreibbar, nichts ging verloren.");
                    trouble = null;
                }
                if (!full && !stopping) {
                    LockSupport.parkNanos(PAUSE_NANOS);
                }
            } else {
                LockSupport.parkNanos(retryNanos);
                retryNanos = Math.min(retryNanos * 2, Duration.ofSeconds(10).toNanos());
            }
        }
    }

    /** {@code false}, wenn der Stapel später noch einmal versucht werden soll. */
    private boolean store(List<LogEntry> batch) {
        try {
            database.writeBatch(batch);
            return true;
        } catch (SQLException | RuntimeException failed) {
            if (isTemporary(failed)) {
                report(failed);
                return false;
            }
        }
        // Mindestens ein Eintrag ist kaputt: einzeln schreiben und nur diesen auslassen.
        for (int i = 0; i < batch.size(); i++) {
            LogEntry entry = batch.get(i);
            try {
                database.writeBatch(List.of(entry));
            } catch (SQLException | RuntimeException failed) {
                if (isTemporary(failed)) {
                    report(failed);
                    batch.subList(0, i).clear();
                    pending.addAndGet(-i);
                    written += i;
                    return false;
                }
                logger.log(Level.WARNING, "Eintrag ausgelassen: " + entry.getClass().getSimpleName(), failed);
            }
        }
        return true;
    }

    private void report(Exception failed) {
        if (trouble == null) {
            logger.log(Level.SEVERE, "Die Datenbank ist gerade nicht beschreibbar, ich versuche es weiter.", failed);
        }
        trouble = String.valueOf(failed.getMessage());
    }

    private static boolean isTemporary(Exception failed) {
        // SQLite: 5 BUSY, 6 LOCKED, 8 READONLY, 10 IOERR, 13 FULL, 14 CANTOPEN
        return failed instanceof SQLException sql && switch (sql.getErrorCode() & 0xff) {
            case 5, 6, 8, 10, 13, 14 -> true;
            default -> false;
        };
    }

    private void runJob() {
        Job job = jobs.poll();
        if (job == null) {
            return;
        }
        try {
            if (job.step()) {
                jobs.add(job);
            }
        } catch (SQLException | RuntimeException failed) {
            logger.log(Level.WARNING, "Wartung der Datenbank fehlgeschlagen", failed);
        }
    }
}
