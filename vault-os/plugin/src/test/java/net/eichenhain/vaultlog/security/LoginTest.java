package net.eichenhain.vaultlog.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.sql.SQLException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.logging.Logger;
import net.eichenhain.vaultlog.config.PluginSettings;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogWriter;
import net.eichenhain.vaultlog.security.SessionGuard.Staff;
import net.eichenhain.vaultlog.security.TwoFactorService.Answer;
import net.eichenhain.vaultlog.storage.Database;
import net.eichenhain.vaultlog.storage.ItemCodec;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Einladung, Sitzung und PIN der Weboberfläche. (Opus 5.6) */
class LoginTest {

    private static final UUID STEVE = new UUID(1, 1);
    private static final Staff STAFF = new Staff(STEVE, "Steve", Set.of("vaultlog.web"));
    private static final long MINUTE = 60_000;

    private final AtomicLong now = new AtomicLong(1_800_000_000_000L);
    private final SessionGuard guard = new SessionGuard(Duration.ofMinutes(30), now::get);

    @Test
    void invitationsWorkOnceAndNotForLong() {
        String first = guard.invite(STAFF);
        String second = guard.invite(STAFF);
        assertNull(guard.invited(first), "ein neuer Link macht den alten ungültig");
        assertEquals("Steve", guard.invited(second).name());
        String session = guard.open(second);
        assertNotNull(session);
        assertNotEquals(second, session);
        assertNull(guard.open(second), "ein Link gilt nur einmal");
        String late = guard.invite(STAFF);
        now.addAndGet(5 * MINUTE + 1);
        assertNull(guard.invited(late));
        assertNull(guard.open(late));
        assertNull(guard.invited(null));
    }

    @Test
    void sessionsEndWithoutActivityAndAfterHalfADay() {
        String session = guard.open(guard.invite(STAFF));
        now.addAndGet(29 * MINUTE);
        assertNotNull(guard.touch(session, false));
        now.addAndGet(2 * MINUTE);
        assertNull(guard.touch(session, false), "eine offene Seite allein hält die Sitzung nicht");
        String busy = guard.open(guard.invite(STAFF));
        for (int i = 0; i < 35; i++) {
            now.addAndGet(20 * MINUTE);
            assertNotNull(guard.touch(busy, true));
        }
        now.addAndGet(25 * MINUTE);
        assertNull(guard.touch(busy, true), "nach zwölf Stunden ist Schluss");
        assertNull(guard.touch("falsch", true));
        assertNull(guard.touch(null, true));
    }

    @Test
    void rightsFollowTheGame() {
        String session = guard.open(guard.invite(STAFF));
        guard.refresh(new Staff(STEVE, "Steve", Set.of("vaultlog.web", "vaultlog.lookup")));
        assertTrue(guard.touch(session, true).rights().contains("vaultlog.lookup"));
        assertEquals(Set.of(STEVE), guard.people());
        String open = guard.invite(STAFF);
        guard.closeAll(STEVE);
        assertNull(guard.touch(session, true));
        assertNull(guard.invited(open));
    }

    @Test
    void pinsAreCheckedAndLock(@TempDir Path folder) throws SQLException {
        Database database = new Database(ItemCodec.PAPER);
        database.open(folder.resolve("test.db"));
        LogWriter writer = new LogWriter(database, Logger.getAnonymousLogger(), 100);
        writer.start();
        try {
            database.writeBatch(List.of(new LogEntry.Join(
                    now.get(), STEVE, "Steve", false, "0".repeat(64), "1.21.4", "world", 0, 64, 0)));
            PluginSettings.Security settings = PluginSettings.fromMap(Map.of()).security();
            TwoFactorService pins = new TwoFactorService(database, writer, settings, now::get);
            for (String weak : new String[] {"", "123", "1234", "4321", "0000", "12a4", "1234567890123"}) {
                assertFalse(pins.acceptable(weak), weak);
            }
            assertFalse(pins.acceptable(null));
            assertTrue(pins.acceptable("2580"));

            assertFalse(pins.enrolled(STEVE));
            assertEquals(Answer.WRONG, pins.verify(STEVE, "2580"), "ohne PIN kommt niemand hinein");
            assertTrue(pins.enroll(STEVE, "admin", "2580"));
            assertFalse(pins.enroll(STEVE, "admin", "9713"), "eine PIN lässt sich so nicht überschreiben");
            assertEquals(Answer.OK, pins.verify(STEVE, "2580"));

            assertEquals(Answer.WRONG, pins.verify(STEVE, "1111"));
            assertEquals(Answer.WRONG, pins.verify(STEVE, null));
            assertEquals(Answer.LOCKED, pins.verify(STEVE, "9713"));
            assertEquals(Answer.LOCKED, pins.verify(STEVE, "2580"), "auch die richtige PIN wartet");
            now.addAndGet(31_000);
            assertEquals(Answer.OK, pins.verify(STEVE, "2580"));
            pins.forget("steve");
            assertFalse(pins.enrolled(STEVE));
        } finally {
            writer.drainAndStop(Duration.ofSeconds(5));
            database.close();
        }
    }
}
