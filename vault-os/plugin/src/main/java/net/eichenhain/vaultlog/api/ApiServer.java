package net.eichenhain.vaultlog.api;

/**
 * Die API, über die das Dashboard mit dem Plugin spricht (Entscheidung 12). Sie ist die einzige
 * Stelle für Rechte, Prüfung und Audit-Log; das Dashboard greift nie direkt auf die Datenbank
 * zu. Erreichbar nur lokal oder hinter TLS. In der Web-App ersetzt später ein
 * {@code ApiProvider} den {@code MockProvider}. Ein Netzwerk-Server kommt erst mit der Logik.
 * (Opus 5.5)
 */
public final class ApiServer {

    /**
     * Öffnet die API.
     *
     * @param bindAddress Adresse, an die gebunden wird, zum Beispiel {@code 127.0.0.1}
     * @param port Port der API
     */
    public void start(String bindAddress, int port) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Sagt, ob die API läuft.
     *
     * @return {@code true}, wenn sie Anfragen annimmt
     */
    public boolean running() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /** Schließt die API und beendet offene Sitzungen. */
    public void stop() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
