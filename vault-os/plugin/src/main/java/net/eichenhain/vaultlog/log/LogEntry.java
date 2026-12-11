package net.eichenhain.vaultlog.log;

import java.util.Map;
import java.util.UUID;

/**
 * Ein Protokolleintrag auf dem Weg vom Haupt-Thread zur Datenbank. Er trägt die Spalten, die
 * alle Protokolltabellen teilen ({@code at}, {@code player_uuid}, {@code world}, {@code x},
 * {@code y}, {@code z}), dazu die Zieltabelle und die übrigen Spalten als Werte. Siehe
 * {@code docs/DB-SCHEMA.md}, Abschnitt Protokolltabellen. (Opus 5.5)
 *
 * @param table Zieltabelle, zum Beispiel {@code chat_messages} oder {@code block_changes}
 * @param at Zeitpunkt in Epoch-Millisekunden (UTC)
 * @param playerUuid handelnde Person ({@code player_uuid}, {@code actor_uuid} oder
 *     {@code speaker_uuid}), {@code null} bei Maschinen und System
 * @param world Weltname, {@code null} wenn die Tabelle keinen Ort kennt
 * @param x Blockkoordinate oder genaue Position, {@code null} ohne Ort
 * @param y Höhe, {@code null} ohne Ort
 * @param z Blockkoordinate oder genaue Position, {@code null} ohne Ort
 * @param values übrige Spalten der Zieltabelle, Schlüssel in snake_case
 */
public record LogEntry(
        String table,
        long at,
        UUID playerUuid,
        String world,
        Double x,
        Double y,
        Double z,
        Map<String, Object> values) {}
