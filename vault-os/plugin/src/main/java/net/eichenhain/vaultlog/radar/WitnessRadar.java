package net.eichenhain.vaultlog.radar;

import java.util.List;
import java.util.UUID;

/**
 * Berechnet Zeugen aus dem Positionsprotokoll ({@code position_blocks}, {@code vanish_events},
 * {@code voice_events}) und friert sie beim Anlegen einer Akte in
 * {@code case_witness_snapshots} ein. Entfernung ist der 3D-Abstand, wer außerhalb des
 * Höhenfensters steht, wird gedämpft gelistet. Schlüssel {@code radar.*} und
 * {@code replay.voice-range-blocks}. (Opus 5.5)
 */
public final class WitnessRadar {

    /**
     * Eine Zeile des Radars, gleiche Felder wie {@code case_witness_snapshots}.
     *
     * @param playerUuid Person
     * @param distance 3D-Abstand in Blöcken
     * @param lineOfSight freie Sicht, Wand oder Erdreich
     * @param inVoiceRange in Hörweite (nur Anzeige)
     * @param muted außerhalb des Höhenfensters, zählt nicht als Zeuge
     * @param sneaking schleicht
     * @param vanished unsichtbar geschaltet
     * @param status Kurztext wie {@code ZEUGE} oder {@code AUSSER REICHWEITE}
     */
    public record Witness(
            UUID playerUuid,
            double distance,
            LineOfSight lineOfSight,
            boolean inVoiceRange,
            boolean muted,
            boolean sneaking,
            boolean vanished,
            String status) {}

    /** Spalte {@code case_witness_snapshots.line_of_sight}. */
    public enum LineOfSight {
        /** Freie Sicht. */
        CLEAR,
        /** Eine Wand dazwischen. */
        WALL,
        /** Erdreich dazwischen. */
        EARTH
    }

    /**
     * Rechnet die Zeugen für einen Ort und Zeitpunkt aus.
     *
     * @param query Ort, Zeit und Radarwerte
     * @return Zeugen nach Abstand sortiert, gedämpfte Zeilen am Ende
     */
    public List<Witness> witnesses(RadarQuery query) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Friert das Ergebnis für eine Akte ein, damit spätere Änderungen an {@code radar.*} die
     * Akte nicht verändern.
     *
     * @param caseId Akte, zum Beispiel {@code 2026-ITM-88492}
     * @param query Ort, Zeit und Radarwerte
     * @return Anzahl der gespeicherten Zeilen
     */
    public int freezeForCase(String caseId, RadarQuery query) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
