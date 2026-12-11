package net.eichenhain.vaultlog.storage;

import java.util.List;

/**
 * Spielt die Schema-Dateien {@code db/V001__init.sql} und folgende der Reihe nach ein und merkt
 * sich die erreichte Version. Im Skelett wird nichts ausgeführt; die Datei ist nur Text.
 * (Opus 5.5)
 */
public final class Migrations {

    /**
     * Die Migrationen, die noch fehlen.
     *
     * @return Dateinamen wie {@code V001__init.sql}, in Reihenfolge
     */
    public List<String> pending() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Spielt alle fehlenden Migrationen ein.
     *
     * @return die erreichte Schema-Version
     */
    public int migrate() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
