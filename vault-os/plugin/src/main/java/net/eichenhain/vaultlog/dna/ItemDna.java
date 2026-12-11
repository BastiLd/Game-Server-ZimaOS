package net.eichenhain.vaultlog.dna;

import java.util.List;
import java.util.UUID;

/**
 * Ein markiertes Einzel-Item, eine Zeile der Tabelle {@code items} (Interface {@code ItemRecord}
 * in der Web-App). {@code taggedAt} kann nach {@code createdAt} liegen, weil erst die erste
 * Interaktion markiert ({@code dna.lazy-tagging}, Entscheidung 1). (Opus 5.5)
 *
 * @param dnaId Kennung wie {@code #DNA-88492}
 * @param material Material-Name, zum Beispiel {@code IRON_SHOVEL}
 * @param displayName angezeigter Name des Items
 * @param enchantments Verzauberungen als {@code name:stufe}
 * @param durabilityCurrent verbleibende Haltbarkeit, {@code null} bei Items ohne Haltbarkeit
 * @param durabilityMax höchste Haltbarkeit, {@code null} bei Items ohne Haltbarkeit
 * @param createdAt Herstellung in Epoch-Millisekunden (UTC), {@code null} wenn unbekannt
 * @param taggedAt Markierung in Epoch-Millisekunden (UTC)
 * @param state wo sich das Item gerade befindet
 * @param lastOwnerUuid letzter bekannter Halter, {@code null} wenn unbekannt
 */
public record ItemDna(
        String dnaId,
        String material,
        String displayName,
        List<String> enchantments,
        Integer durabilityCurrent,
        Integer durabilityMax,
        Long createdAt,
        long taggedAt,
        State state,
        UUID lastOwnerUuid) {

    /** Spalte {@code items.state}. */
    public enum State {
        /** In der Hand oder im Inventar einer Person. */
        HELD,
        /** In einem Behälter. */
        CONTAINER,
        /** Liegt als Entity in der Welt. */
        ENTITY,
        /** Zerstört, etwa verbrannt oder in Lava. */
        DESTROYED
    }
}
