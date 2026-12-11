package net.eichenhain.vaultlog.security;

import java.util.List;
import java.util.UUID;

/**
 * Hält fest, wer im Werkzeug was getan hat. Die Tabelle {@code audit_log} wird nur ergänzt,
 * nie geändert oder gelöscht; darum gibt es hier weder Ändern noch Löschen. Schlüssel
 * {@code security.audit-log} (gesperrt, immer an). (Opus 5.5)
 */
public final class AuditLog {

    /**
     * Ein Eintrag, gleiche Felder wie {@code audit_log}.
     *
     * @param id fortlaufende Nummer
     * @param at Zeitpunkt in Epoch-Millisekunden (UTC)
     * @param actorUuid wer gehandelt hat, {@code null} beim System
     * @param action Aktion, zum Beispiel {@code archive.open}
     * @param target Ziel der Aktion, zum Beispiel eine Akte
     * @param ok ob die Aktion erlaubt und ausgeführt wurde
     * @param ipHash Hash der IP-Adresse
     */
    public record Entry(long id, long at, UUID actorUuid, String action, String target, boolean ok, String ipHash) {}

    /**
     * Hängt einen Eintrag an.
     *
     * @param actorUuid wer gehandelt hat, {@code null} beim System
     * @param action Aktion
     * @param target Ziel, {@code null} wenn es keines gibt
     * @param ok ob die Aktion erlaubt und ausgeführt wurde
     * @param ipHash Hash der IP-Adresse, {@code null} bei Aktionen im Spiel
     */
    public void append(UUID actorUuid, String action, String target, boolean ok, String ipHash) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Liest die jüngsten Einträge für ADMIN_TOOLS.
     *
     * @param limit höchstens so viele
     * @return Einträge, neueste zuerst
     */
    public List<Entry> latest(int limit) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
