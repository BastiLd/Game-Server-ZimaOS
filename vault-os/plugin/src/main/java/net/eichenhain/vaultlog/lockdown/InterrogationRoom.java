package net.eichenhain.vaultlog.lockdown;

import org.bukkit.entity.Player;

/**
 * Der Verhörraum: bringt eine Person hinein, merkt sich ihren Ort und bringt sie danach zurück.
 * Ort aus {@code lockdown.interrogation-room}; Ein- und Austritt stehen in der Akte
 * ({@code case_entries}). (Opus 5.5)
 */
public final class InterrogationRoom {

    /**
     * Bringt eine Person in den Verhörraum.
     *
     * @param player die Person
     * @param lockdownId der Lockdown, zu dem der Aufenthalt gehört
     */
    public void bringIn(Player player, long lockdownId) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }

    /**
     * Bringt eine Person an den Ort zurück, an dem der Lockdown sie erfasst hat.
     *
     * @param player die Person
     * @param lockdownId der Lockdown
     */
    public void bringBack(Player player, long lockdownId) {
        throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");
    }
}
