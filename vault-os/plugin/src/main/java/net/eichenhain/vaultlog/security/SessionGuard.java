package net.eichenhain.vaultlog.security;

import java.util.UUID;

/**
 * Hält die Sitzungen des Dashboards und verlangt für kritische Aktionen die Bestätigung im
 * Spiel ({@code /auth}). Schlüssel {@code security.session-timeout-minutes} und
 * {@code security.ingame-confirmation}; jede Entscheidung landet im {@code audit_log}.
 * (Opus 5.5)
 */
public final class SessionGuard {

    /**
     * Öffnet eine Sitzung nach erfolgreicher Anmeldung.
     *
     * @param staffUuid die Person
     * @param ipHash Hash der IP-Adresse, nie die Adresse selbst
     * @return Sitzungskennung für das Dashboard
     */
    public String open(UUID staffUuid, String ipHash) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Prüft eine Sitzung und verlängert sie bei Aktivität.
     *
     * @param sessionId Sitzungskennung
     * @return die Person der Sitzung oder {@code null}, wenn sie abgelaufen ist
     */
    public UUID touch(String sessionId) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Fragt im Spiel nach, ob eine kritische Aktion wirklich ausgeführt werden soll.
     *
     * @param staffUuid die Person
     * @param action kurze Beschreibung, zum Beispiel {@code lockdown.start}
     * @return Kennung der offenen Bestätigung
     */
    public String requestIngameConfirmation(UUID staffUuid, String action) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Beendet eine Sitzung.
     *
     * @param sessionId Sitzungskennung
     */
    public void close(String sessionId) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
