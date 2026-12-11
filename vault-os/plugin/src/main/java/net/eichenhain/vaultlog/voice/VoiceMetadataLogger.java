package net.eichenhain.vaultlog.voice;

import java.util.Map;
import java.util.UUID;

/**
 * Protokolliert Sprechen nur als Metadaten: wer, wann, wie lange und wer in Hörweite war
 * (Entscheidung 6). Es gibt keinen Weg, Ton zu speichern; {@code voice.record-audio} ist
 * gesperrt. Tabellen {@code voice_events} und {@code voice_listeners}, Schalter
 * {@code voice.log-metadata}. Welche Voice-Chat-Lösung die Daten liefert, ist offen.
 * (Opus 5.5)
 */
public final class VoiceMetadataLogger {

    /**
     * Merkt sich den Beginn eines Redebeitrags.
     *
     * @param speakerUuid wer spricht
     * @param at Beginn in Epoch-Millisekunden (UTC)
     */
    public void speechStarted(UUID speakerUuid, long at) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Schließt den Redebeitrag ab und legt ihn mit Ort, Dauer, Pegel und Zuhörern ab.
     *
     * @param speakerUuid wer gesprochen hat
     * @param endedAt Ende in Epoch-Millisekunden (UTC)
     * @param level mittlerer Pegel von 0 bis 1, kein Ton
     * @param listeners Zuhörer mit ihrem Abstand in Blöcken
     */
    public void speechEnded(UUID speakerUuid, long endedAt, double level, Map<UUID, Double> listeners) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
