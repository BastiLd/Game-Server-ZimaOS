package net.eichenhain.vaultlog.dna;

import java.util.List;
import java.util.UUID;

/**
 * Führt stapelbare Items als Chargen mit Mengen ({@code #BATCH-NNNN-QTYnn}) statt mit
 * Einzel-IDs (Entscheidung 2). Tabellen {@code item_batches} und {@code item_events} (Spalte
 * {@code quantity}); Hopper-Verkehr wird je Zeitfenster gebündelt
 * ({@code dna.batch-stackables}, {@code dna.hopper-aggregate-seconds}). (Opus 5.5)
 */
public final class BatchLedger {

    /**
     * Legt eine neue Charge an, zum Beispiel beim Abbau oder Herstellen eines Stapels.
     *
     * @param material Material-Name
     * @param quantity Menge der Charge
     * @param actorUuid wer sie erzeugt hat, {@code null} bei Maschinen
     * @return die Kennung der Charge
     */
    public String open(String material, int quantity, UUID actorUuid) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Teilt eine Menge von einer Charge ab. Die neue Charge zeigt über
     * {@code item_batches.parent_batch_id} auf ihre Herkunft.
     *
     * @param batchId Kennung der Ausgangscharge
     * @param quantity abgeteilte Menge
     * @return die Kennung der neuen Charge
     */
    public String split(String batchId, int quantity) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Sammelt eine Hopper-Bewegung für das laufende Zeitfenster, statt sie einzeln zu
     * schreiben. Am Ende des Fensters entsteht ein Ereignis {@code hopper_batch} mit Menge.
     *
     * @param batchId Kennung der Charge
     * @param quantity bewegte Menge
     * @param containerRef Behälter in der Form {@code welt:x,y,z}
     */
    public void collectHopperMove(String batchId, int quantity, String containerRef) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Liefert den Stammbaum einer Charge für die DNA-Suche.
     *
     * @param batchId Kennung der Wurzel
     * @return die Kennungen der Charge und aller abgeteilten Chargen, Wurzel zuerst
     */
    public List<String> lineage(String batchId) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
