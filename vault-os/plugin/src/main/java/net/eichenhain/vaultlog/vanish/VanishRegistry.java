package net.eichenhain.vaultlog.vanish;

import java.util.Set;
import java.util.UUID;
import org.bukkit.entity.Player;

/**
 * Führt, wer vom Personal gerade unsichtbar ist, und protokolliert jeden Wechsel in
 * {@code vanish_events}, damit Radar und Replay Unsichtbare kennzeichnen können
 * ({@code radar.mark-vanished}). Aufbewahrung wie Bewegungen
 * ({@code retention.movement-days}). (Opus 5.5)
 */
public final class VanishRegistry {

    /**
     * Schaltet eine Person sichtbar oder unsichtbar.
     *
     * @param player die Person, braucht {@code vaultlog.vanish}
     * @param vanished {@code true} für unsichtbar
     */
    public void setVanished(Player player, boolean vanished) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Sagt, ob eine Person gerade unsichtbar ist.
     *
     * @param playerUuid die Person
     * @return {@code true}, wenn unsichtbar
     */
    public boolean isVanished(UUID playerUuid) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Alle, die gerade unsichtbar sind.
     *
     * @return UUIDs der Unsichtbaren
     */
    public Set<UUID> vanished() {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
