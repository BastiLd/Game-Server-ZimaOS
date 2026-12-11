package net.eichenhain.vaultlog.dna;

import java.util.Optional;
import java.util.UUID;
import org.bukkit.inventory.ItemStack;

/**
 * Vergibt die DNA an nicht stapelbare Items und liest sie wieder aus. Die Kennung steht im
 * Item selbst, die Daten in der Tabelle {@code items}; Ereignisse gehen nach
 * {@code item_events}. Schlüssel: {@code dna.enabled}, {@code dna.tag-non-stackables},
 * {@code dna.lazy-tagging}, {@code dna.watch-materials}. (Opus 5.5)
 */
public final class DnaTagger {

    /**
     * Markiert ein Item bei der ersten Interaktion, falls es noch keine DNA trägt.
     *
     * @param item das Item in der Hand, im Behälter oder als Entity
     * @param actorUuid wer es gerade bewegt, {@code null} bei Hoppern und Redstone
     * @return die vorhandene oder neu vergebene DNA
     */
    public ItemDna tagOnInteraction(ItemStack item, UUID actorUuid) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Liest die DNA-Kennung eines Items, ohne es zu verändern.
     *
     * @param item das Item
     * @return die Kennung wie {@code #DNA-88492} oder leer, wenn das Item nicht markiert ist
     */
    public Optional<String> readDnaId(ItemStack item) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Sagt, ob ein Material auf der Beobachtungsliste steht ({@code dna.watch-materials}) und
     * damit Alarme auslöst.
     *
     * @param material Material-Name, zum Beispiel {@code DIAMOND}
     * @return {@code true}, wenn das Material beobachtet wird
     */
    public boolean isWatched(String material) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
