package net.eichenhain.vaultlog.lockdown;

import java.util.List;
import java.util.UUID;

/**
 * Löst Lockdowns aus und hebt sie auf: einfrieren oder in den Verhörraum bringen, Chat
 * isolieren, Kampf-Abmeldung abfangen. Jeder Lockdown bekommt eine Akte (Art {@code LCK}).
 * Tabelle {@code lockdowns}, Schlüssel {@code lockdown.*}; kritische Aktion mit Bestätigung im
 * Spiel. (Opus 5.5)
 */
public final class LockdownManager {

    /** Spalte {@code lockdowns.mode}. */
    public enum Mode {
        /** Person bleibt an ihrem Ort eingefroren. */
        FREEZE,
        /** Person wird in den Verhörraum gebracht. */
        INTERROGATION
    }

    /**
     * Ein laufender oder beendeter Lockdown, Felder wie in {@code lockdowns}.
     *
     * @param id fortlaufende Nummer
     * @param targetUuid betroffene Person
     * @param mode Modus
     * @param startedBy wer ihn ausgelöst hat
     * @param startedAt Beginn in Epoch-Millisekunden (UTC)
     * @param endedAt Ende, {@code null} solange er läuft
     * @param caseId zugehörige Akte
     */
    public record Active(long id, UUID targetUuid, Mode mode, UUID startedBy, long startedAt, Long endedAt, String caseId) {}

    /**
     * Startet einen Lockdown.
     *
     * @param targetUuid betroffene Person
     * @param mode Modus, ohne Angabe {@code lockdown.default-mode}
     * @param startedBy wer ihn auslöst
     * @param reason Begründung für die Akte
     * @return der neue Lockdown mit seiner Akte
     */
    public Active start(UUID targetUuid, Mode mode, UUID startedBy, String reason) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Hebt einen Lockdown auf und bringt die Person zurück an ihren Ort.
     *
     * @param lockdownId der Lockdown
     * @param releasedBy wer ihn aufhebt
     */
    public void release(long lockdownId, UUID releasedBy) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Alle laufenden Lockdowns, für die Taskleiste und LOCKDOWN.exe.
     *
     * @return laufende Lockdowns, ältester zuerst
     */
    public List<Active> active() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
