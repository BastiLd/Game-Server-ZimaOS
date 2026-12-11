package net.eichenhain.vaultlog.cases;

import java.util.UUID;

/**
 * Legt Akten an und führt sie fort. Kennungen haben die Form {@code JJJJ-ART-NNNNN}, zum
 * Beispiel {@code 2026-ITM-88492}, mit den Arten {@code ITM}, {@code LOG}, {@code LCK} und
 * {@code PER}. Tabellen {@code cases}, {@code case_entries} und
 * {@code case_witness_snapshots}; Akten bleiben für immer ({@code retention.case-files},
 * gesperrt). (Opus 5.5)
 */
public final class CaseFileService {

    /** Spalte {@code cases.kind}. */
    public enum Kind {
        /** Item-Akte. */
        ITM,
        /** Protokoll- und Chat-Akte. */
        LOG,
        /** Lockdown-Akte. */
        LCK,
        /** Personenakte. */
        PER
    }

    /**
     * Eröffnet eine Akte.
     *
     * @param kind Art der Akte
     * @param title Titel
     * @param openedBy wer sie eröffnet
     * @param subjectUuid um wen es geht, {@code null} wenn noch unbekannt
     * @param dnaId betroffenes Item, {@code null} bei Akten ohne Item
     * @return die neue Kennung
     */
    public String open(Kind kind, String title, UUID openedBy, UUID subjectUuid, String dnaId) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Fügt einer Akte einen Eintrag hinzu, zum Beispiel eine Notiz oder einen Stempel.
     *
     * @param caseId die Akte
     * @param kind Art des Eintrags, zum Beispiel {@code note}, {@code stamp},
     *     {@code interrogation}
     * @param body Text des Eintrags
     * @param authorUuid wer ihn schreibt, {@code null} beim System
     * @return Nummer des Eintrags
     */
    public long addEntry(String caseId, String kind, String body, UUID authorUuid) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Setzt den Status einer Akte ({@code open}, {@code closed}, {@code archived}).
     *
     * @param caseId die Akte
     * @param status neuer Status
     * @param byUuid wer ihn setzt
     */
    public void setStatus(String caseId, String status, UUID byUuid) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
