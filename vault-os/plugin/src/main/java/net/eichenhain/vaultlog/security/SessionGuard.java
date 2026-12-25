package net.eichenhain.vaultlog.security;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Wer sich an der Weboberfläche anmelden darf und wer angemeldet ist. Eine Einladung entsteht nur
 * im Spiel ({@code /vl web}), gilt kurz und nur einmal; erst mit der PIN wird daraus eine Sitzung.
 * Alles liegt nur im Speicher, nach einem Neustart meldet man sich neu an. Schlüssel
 * {@code security.session-timeout-minutes}. (Opus 5.6)
 */
public final class SessionGuard {

    static final long INVITATION_MS = Duration.ofMinutes(5).toMillis();
    /** Auch wer nie weggeht, meldet sich zweimal am Tag neu an. */
    static final long LONGEST_MS = Duration.ofHours(12).toMillis();

    /** Eine Person mit den Rechten, die sie im Spiel hat. */
    public record Staff(UUID uuid, String name, Set<String> rights) {}

    private record Invitation(Staff staff, long until) {}

    private static final class Session {
        volatile Staff staff;
        final long opened;
        volatile long active;

        Session(Staff staff, long now) {
            this.staff = staff;
            this.opened = now;
            this.active = now;
        }
    }

    private final SecureRandom random = new SecureRandom();
    private final Map<String, Invitation> invitations = new ConcurrentHashMap<>();
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final long timeoutMs;
    private final LongSupplier clock;

    public SessionGuard(Duration timeout, LongSupplier clock) {
        this.timeoutMs = timeout.toMillis();
        this.clock = clock;
    }

    /** Eine neue Einladung; eine ältere derselben Person verfällt. */
    public String invite(Staff staff) {
        invitations.values().removeIf(old -> old.staff().uuid().equals(staff.uuid()) || old.until() < clock.getAsLong());
        String key = key();
        invitations.put(key, new Invitation(staff, clock.getAsLong() + INVITATION_MS));
        return key;
    }

    /** Für wen eine Einladung gilt, {@code null} wenn sie abgelaufen oder verbraucht ist. */
    public Staff invited(String invitation) {
        Invitation found = invitation == null ? null : invitations.get(invitation);
        return found == null || found.until() < clock.getAsLong() ? null : found.staff();
    }

    public void revoke(String invitation) {
        invitations.remove(invitation);
    }

    /**
     * Macht aus einer Einladung eine Sitzung. Das gelingt genau einmal.
     *
     * @return Kennung der Sitzung oder {@code null}
     */
    public String open(String invitation) {
        Invitation found = invitations.remove(invitation);
        long now = clock.getAsLong();
        if (found == null || found.until() < now) {
            return null;
        }
        String key = key();
        sessions.put(key, new Session(found.staff(), now));
        return key;
    }

    /**
     * Prüft eine Sitzung.
     *
     * @param active {@code true}, wenn die Person etwas getan hat; Abfragen, die eine offene Seite
     *     von allein stellt, halten die Sitzung nicht am Leben
     * @return die Person oder {@code null}, wenn die Sitzung abgelaufen ist
     */
    public Staff touch(String key, boolean active) {
        Session session = key == null ? null : sessions.get(key);
        if (session == null) {
            return null;
        }
        long now = clock.getAsLong();
        if (now - session.active > timeoutMs || now - session.opened > LONGEST_MS) {
            sessions.remove(key);
            return null;
        }
        if (active) {
            session.active = now;
        }
        return session.staff;
    }

    public void close(String key) {
        if (key != null) {
            sessions.remove(key);
        }
    }

    /** Beendet alles, was eine Person offen hat. */
    public void closeAll(UUID person) {
        sessions.values().removeIf(session -> session.staff.uuid().equals(person));
        invitations.values().removeIf(invitation -> invitation.staff().uuid().equals(person));
    }

    /** Wer gerade eine Sitzung hat. */
    public Set<UUID> people() {
        return sessions.values().stream().map(session -> session.staff.uuid())
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

    /** Übernimmt geänderte Rechte in laufende Sitzungen. */
    public void refresh(Staff staff) {
        for (Session session : sessions.values()) {
            if (session.staff.uuid().equals(staff.uuid())) {
                session.staff = staff;
            }
        }
    }

    private String key() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
