package net.eichenhain.vaultlog.security;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import net.eichenhain.vaultlog.log.LogEntry;

/**
 * Hält fest, wer in der Weboberfläche was angesehen oder getan hat. Die Tabelle
 * {@code audit_log} wird nur ergänzt, nie geändert; darum gibt es hier weder Ändern noch Löschen.
 * Schlüssel {@code security.audit-log} (gesperrt, immer an). (Opus 5.6)
 */
public final class AuditLog {

    /** Dieselbe Ansicht noch einmal zu laden, ist keine neue Handlung. */
    private static final long AGAIN_MS = 60_000;

    private final Consumer<LogEntry> log;
    private final Map<String, Long> seen = new ConcurrentHashMap<>();

    public AuditLog(Consumer<LogEntry> log) {
        this.log = log;
    }

    /**
     * Hängt einen Eintrag an.
     *
     * @param actor wer gehandelt hat, {@code null} wenn niemand angemeldet war
     * @param action Aktion, zum Beispiel {@code web.login}
     * @param target Ziel, {@code null} wenn es keines gibt
     * @param ok ob die Aktion erlaubt war
     * @param ipHash Hash der IP-Adresse, nie die Adresse selbst
     */
    public void append(UUID actor, String action, String target, boolean ok, String ipHash) {
        String cut = target == null || target.length() <= 160 ? target : target.substring(0, 160);
        log.accept(new LogEntry.Audit(System.currentTimeMillis(), actor, action, cut, ok, ipHash));
    }

    /** Wie {@link #append}, aber dieselbe Ansicht steht höchstens einmal je Minute im Protokoll. */
    public void viewed(UUID actor, String action, String target, String ipHash) {
        long now = System.currentTimeMillis();
        if (seen.size() > 1_000) {
            seen.values().removeIf(at -> now - at > AGAIN_MS);
        }
        Long before = seen.put(actor + " " + action + " " + target, now);
        if (before == null || now - before > AGAIN_MS) {
            append(actor, action, target, true, ipHash);
        }
    }
}
