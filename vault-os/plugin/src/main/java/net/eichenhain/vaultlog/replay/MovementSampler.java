package net.eichenhain.vaultlog.replay;

import java.util.UUID;
import org.bukkit.entity.Player;

/**
 * Misst Position und Blick der Spieler im Abstand {@code replay.sample-interval-ms} und packt
 * jede Minute je Spieler in einen delta-kodierten Block ({@code position_blocks},
 * Entscheidung 9). Messungen ohne Änderung entfallen. Schalter {@code logging.movement}.
 * (Opus 5.5)
 */
public final class MovementSampler {

    /**
     * Nimmt eine Messung auf, wenn sich Position oder Blick seit der letzten geändert haben.
     *
     * @param player die Person
     * @param at Zeitpunkt in Epoch-Millisekunden (UTC)
     */
    public void sample(Player player, long at) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Schließt die laufende Minute einer Person ab und gibt den kodierten Block zurück.
     *
     * @param playerUuid die Person
     * @param minuteAt Beginn der Minute in Epoch-Millisekunden (UTC)
     * @return Inhalt der Spalte {@code position_blocks.payload}
     */
    public byte[] closeMinute(UUID playerUuid, long minuteAt) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
