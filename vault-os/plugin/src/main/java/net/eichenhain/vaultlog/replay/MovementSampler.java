package net.eichenhain.vaultlog.replay;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import net.eichenhain.vaultlog.log.LogEntry;
import org.bukkit.Location;
import org.bukkit.entity.Player;

/**
 * Misst Position und Blick der Spieler im Abstand {@code replay.sample-interval-ms} und packt
 * jede Minute je Spieler in einen Block ({@code position_blocks}, Entscheidung 9, Format in
 * {@link Track}). Messungen ohne Änderung entfallen. Schalter {@code logging.movement}.
 * (Opus 5.6)
 */
public final class MovementSampler {

    private static final long MINUTE = 60_000;

    private final Consumer<LogEntry> log;
    private final int intervalMs;
    private final Map<UUID, Track> tracks = new HashMap<>();
    private final Map<UUID, String> worlds = new HashMap<>();
    private final Set<UUID> jumped = new HashSet<>();

    public MovementSampler(Consumer<LogEntry> log, int intervalMs) {
        this.log = log;
        this.intervalMs = intervalMs;
    }

    /**
     * Nimmt eine Messung auf, wenn sich Position oder Blick seit der letzten geändert haben.
     *
     * @param player die Person
     * @param at Zeitpunkt in Epoch-Millisekunden (UTC)
     */
    public void sample(Player player, long at) {
        Location place = player.getLocation();
        sample(player.getUniqueId(), new Track.Point(
                at, place.getWorld().getName(), place.getX(), place.getY(), place.getZ(), place.getYaw(),
                place.getPitch(), pose(player), player.getInventory().getItemInMainHand().getType().getKey().getKey(),
                jumped.remove(player.getUniqueId())));
    }

    /** Die nächste Messung liegt hinter einem Teleport: Dazwischen ist niemand gelaufen. */
    public void jump(UUID player) {
        jumped.add(player);
    }

    void sample(UUID player, Track.Point point) {
        Track track = tracks.get(player);
        if (track != null && track.startAt() / MINUTE != point.at() / MINUTE) {
            finish(player);
            track = null;
        }
        if (track == null) {
            track = new Track(point.at(), point.world());
            tracks.put(player, track);
            worlds.put(player, point.world());
        }
        track.add(point);
    }

    /** Schließt die laufende Minute einer Person ab, zum Beispiel beim Verlassen. */
    public void finish(UUID player) {
        Track track = tracks.remove(player);
        String world = worlds.remove(player);
        if (track != null && track.samples() > 0) {
            log.accept(new LogEntry.Movement(
                    track.startAt(), player, world, intervalMs, track.samples(), track.payload()));
        }
    }

    public void finishAll() {
        Map.copyOf(tracks).keySet().forEach(this::finish);
    }

    @SuppressWarnings("deprecation") // isOnGround meldet der Client selbst, fürs Replay reicht das.
    private static int pose(Player player) {
        return (player.isSneaking() ? Track.SNEAKING : 0)
                | (player.isSprinting() ? Track.SPRINTING : 0)
                | (player.isSwimming() ? Track.SWIMMING : 0)
                | (player.isGliding() ? Track.GLIDING : 0)
                | (player.isOnGround() ? Track.ON_GROUND : 0)
                | (player.isInsideVehicle() ? Track.RIDING : 0)
                | (player.isInvisible() ? Track.INVISIBLE : 0)
                | (player.isSleeping() ? Track.SLEEPING : 0);
    }
}
