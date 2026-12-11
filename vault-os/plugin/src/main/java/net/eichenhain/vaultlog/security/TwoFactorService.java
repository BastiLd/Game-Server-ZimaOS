package net.eichenhain.vaultlog.security;

import java.util.UUID;

/**
 * Zwei-Faktor-Anmeldung des Personals mit Einmalcodes (TOTP) und PIN. Das Geheimnis liegt nur
 * verschlüsselt, die PIN nur gehasht in {@code staff_accounts} (Entscheidung 11). Schlüssel
 * {@code security.two-factor} (gesperrt), {@code security.pin-length},
 * {@code security.pin-max-attempts}, {@code security.pin-lock-seconds}. (Opus 5.5)
 */
public final class TwoFactorService {

    /**
     * Richtet die Zwei-Faktor-Anmeldung für eine Person ein.
     *
     * @param staffUuid die Person
     * @return Einrichtungs-Link für eine Authenticator-App ({@code otpauth://…})
     */
    public String enroll(UUID staffUuid) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Prüft einen Einmalcode.
     *
     * @param staffUuid die Person
     * @param code sechsstelliger Code
     * @return {@code true}, wenn der Code gilt
     */
    public boolean verifyCode(UUID staffUuid, String code) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Prüft die PIN und zählt Fehlversuche bis zur Sperre.
     *
     * @param staffUuid die Person
     * @param pin eingegebene PIN
     * @return {@code true}, wenn die PIN stimmt und keine Sperre läuft
     */
    public boolean verifyPin(UUID staffUuid, String pin) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
