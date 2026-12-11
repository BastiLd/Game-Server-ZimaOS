package net.eichenhain.vaultlog.radar;

/**
 * Eine Zeugenabfrage: Ort und Zeitpunkt, dazu die Radarwerte, mit denen gerechnet wird. Die
 * Werte kommen aus {@code radar.*}, können aber für eine Abfrage überschrieben werden, weil
 * Zeugen rückwirkend aus {@code position_blocks} berechnet werden (Entscheidungen 4 und 5).
 * (Opus 5.5)
 *
 * @param at Zeitpunkt in Epoch-Millisekunden (UTC)
 * @param world Weltname
 * @param x Position des Ereignisses
 * @param y Höhe des Ereignisses
 * @param z Position des Ereignisses
 * @param horizontalChunks Reichweite waagrecht in Chunks ({@code radar.horizontal-chunks})
 * @param verticalChunks Höhenfenster nach oben und unten in Chunks
 *     ({@code radar.vertical-chunks})
 * @param includeStaff Personal mitzählen ({@code radar.include-staff})
 * @param markVanished Unsichtbare kennzeichnen ({@code radar.mark-vanished})
 */
public record RadarQuery(
        long at,
        String world,
        double x,
        double y,
        double z,
        int horizontalChunks,
        int verticalChunks,
        boolean includeStaff,
        boolean markVanished) {}
