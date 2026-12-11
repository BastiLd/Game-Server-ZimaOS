package net.eichenhain.vaultlog.replay;

/**
 * Stellt die Daten eines Replays zusammen: Bewegungen aus {@code position_blocks}, Ereignisse
 * aus {@code item_events}, {@code block_changes}, {@code chat_messages} und
 * {@code voice_events}, dazu die Zeugen. Das Ergebnis hat die Form von {@code ReplayData} der
 * Web-App. Schlüssel {@code replay.window-before-seconds}, {@code replay.window-after-seconds},
 * {@code replay.max-duration-minutes}. (Opus 5.5)
 */
public final class ReplayExporter {

    /**
     * Baut das Replay einer Akte für das Zeitfenster um ihr Ereignis.
     *
     * @param caseId Akte, zum Beispiel {@code 2026-ITM-88492}
     * @return die Replay-Daten als JSON-Text
     */
    public String exportCase(String caseId) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Baut ein Replay für einen frei gewählten Ort und Zeitraum, höchstens
     * {@code replay.max-duration-minutes} lang.
     *
     * @param world Weltname
     * @param fromAt Beginn in Epoch-Millisekunden (UTC)
     * @param toAt Ende in Epoch-Millisekunden (UTC)
     * @return die Replay-Daten als JSON-Text
     */
    public String exportRange(String world, long fromAt, long toAt) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
