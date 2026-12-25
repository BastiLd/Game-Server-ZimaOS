package net.eichenhain.vaultlog.security;

import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.SQLException;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.LongSupplier;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import net.eichenhain.vaultlog.config.PluginSettings;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.storage.Database;

/**
 * Der zweite Faktor der Anmeldung. Der erste ist der Link aus dem Spiel, den nur das eigene
 * Minecraft-Konto bekommt, der zweite eine PIN, die nur die Person kennt. In
 * {@code staff_accounts} steht nur ihr Hash. Schlüssel {@code security.two-factor} (gesperrt),
 * {@code security.pin-length}, {@code security.pin-max-attempts}, {@code security.pin-lock-seconds}.
 * Nie aus dem Haupt-Thread aufrufen. (Opus 5.6)
 */
public final class TwoFactorService {

    /** Ergebnis einer Eingabe. {@code LOCKED}: zu viele Versuche, erst nach der Sperre wieder. */
    public enum Answer { OK, WRONG, LOCKED }

    private static final int ROUNDS = 210_000;
    private static final int LONGEST = 12;

    private record Account(String hash, int failed, long lockedUntil) {}

    private final Database database;
    private final LogWriter writer;
    private final PluginSettings.Security settings;
    private final LongSupplier clock;

    public TwoFactorService(
            Database database, LogWriter writer, PluginSettings.Security settings, LongSupplier clock) {
        this.database = database;
        this.writer = writer;
        this.settings = settings;
        this.clock = clock;
    }

    /** Ob die Person schon eine PIN gewählt hat. */
    public boolean enrolled(UUID staff) throws SQLException {
        return account(staff) != null;
    }

    /** Ob sich eine PIN eignet: nur Ziffern, lang genug, nicht 0000 oder 1234. */
    public boolean acceptable(String pin) {
        if (pin == null || !pin.matches("[0-9]{" + settings.pinLength() + "," + Math.max(LONGEST, settings.pinLength()) + "}")) {
            return false;
        }
        for (int step = -1; step <= 1; step++) {
            boolean row = true;
            for (int i = 1; i < pin.length(); i++) {
                row &= pin.charAt(i) - pin.charAt(i - 1) == step;
            }
            if (row) {
                return false;
            }
        }
        return true;
    }

    /** Speichert die erste PIN. {@code false}, wenn es schon eine gibt; ändern geht so nicht. */
    public synchronized boolean enroll(UUID staff, String role, String pin) throws SQLException {
        String hash = hash(pin, null);
        long now = clock.getAsLong();
        return onWriter(() -> database.update(
                "INSERT INTO staff_accounts (uuid, role, pin_hash, created_at, last_login_at) VALUES (?,?,?,?,?)"
                        + " ON CONFLICT (uuid) DO NOTHING",
                staff, role, hash, now, now)) == 1;
    }

    /** Prüft die PIN und zählt Fehlversuche bis zur Sperre. Immer nur eine Prüfung zur selben Zeit. */
    public synchronized Answer verify(UUID staff, String pin) throws SQLException {
        Account account = account(staff);
        long now = clock.getAsLong();
        if (account == null) {
            return Answer.WRONG;
        }
        if (account.lockedUntil() > now) {
            return Answer.LOCKED;
        }
        boolean right = pin != null && pin.length() <= 64 && MessageDigest.isEqual(
                hash(pin, account.hash()).getBytes(java.nio.charset.StandardCharsets.US_ASCII),
                account.hash().getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        if (right) {
            onWriter(() -> database.update(
                    "UPDATE staff_accounts SET failed_attempts = 0, locked_until_at = NULL, last_login_at = ? WHERE uuid = ?",
                    now, staff));
            return Answer.OK;
        }
        boolean lock = account.failed() + 1 >= settings.pinMaxAttempts();
        Long until = lock ? now + settings.pinLockSeconds() * 1_000L : null;
        onWriter(() -> database.update(
                "UPDATE staff_accounts SET failed_attempts = ?, locked_until_at = ? WHERE uuid = ?",
                lock ? 0 : account.failed() + 1, until, staff));
        return lock ? Answer.LOCKED : Answer.WRONG;
    }

    /** Vergisst die PIN einer Person, damit sie eine neue wählen kann. Nur von der Konsole aus. */
    public void forget(String name) {
        writer.submit(() -> {
            database.transaction(() -> database.update(
                    "DELETE FROM staff_accounts WHERE uuid IN (SELECT uuid FROM players WHERE name = ? COLLATE NOCASE)", name));
            return false;
        });
    }

    private Account account(UUID staff) throws SQLException {
        return onWriter(() -> database.row(
                "SELECT pin_hash, failed_attempts, locked_until_at FROM staff_accounts WHERE uuid = ?",
                row -> new Account(row.getString(1), row.getInt(2), row.getLong(3)), staff));
    }

    /** Lässt den Schreib-Thread arbeiten und wartet. Klappt das nicht, gibt es keine Anmeldung. */
    private <T> T onWriter(Database.Work<T> work) throws SQLException {
        CompletableFuture<T> done = new CompletableFuture<>();
        writer.submit(() -> {
            try {
                done.complete(database.transaction(work));
            } catch (SQLException | RuntimeException failed) {
                done.completeExceptionally(failed);
            }
            return false;
        });
        try {
            return done.get(10, TimeUnit.SECONDS);
        } catch (ExecutionException | TimeoutException failed) {
            throw new SQLException("Anmeldung nicht möglich, die Datenbank antwortet nicht", failed);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new SQLException("Unterbrochen", interrupted);
        }
    }

    /** PBKDF2 als {@code runden:salz:hash}; {@code like} gibt Runden und Salz eines alten Hashes vor. */
    static String hash(String pin, String like) {
        String[] parts = like == null ? null : like.split(":");
        int rounds = parts == null ? ROUNDS : Integer.parseInt(parts[0]);
        byte[] salt = new byte[16];
        if (parts == null) {
            new SecureRandom().nextBytes(salt);
        } else {
            salt = HexFormat.of().parseHex(parts[1]);
        }
        try {
            byte[] key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                    .generateSecret(new PBEKeySpec(pin.toCharArray(), salt, rounds, 256)).getEncoded();
            return rounds + ":" + HexFormat.of().formatHex(salt) + ":" + HexFormat.of().formatHex(key);
        } catch (GeneralSecurityException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
