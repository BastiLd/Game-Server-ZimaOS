package net.eichenhain.vaultlog.watch;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.IntSupplier;
import net.eichenhain.vaultlog.log.Spot;

/**
 * Merkt sich, wer eine Kettenreaktion ausgelöst hat: Fackeln, die mit dem Block fallen, Sand,
 * Lava, die weiterfließt, Feuer, das sich ausbreitet, und TNT, das später hochgeht. So steht
 * am Ende die Person im Protokoll und nicht nur „Feuer“. Nur im Haupt-Thread. (Opus 5.6)
 */
public final class CauseTracker {

    /** Für alles, was sofort nachkommt (Fackel fällt, Sand rutscht, Zuckerrohr bricht). */
    public static final int SHORT = 40;

    /** Für Flüssigkeiten, Feuer und TNT: 20 Minuten. */
    public static final int LONG = 24_000;

    private static final int LIMIT = 200_000;

    /**
     * @param player die Person am Anfang der Kette, {@code null} wenn unbekannt
     * @param source womit es begann, zum Beispiel {@code player}, {@code tnt} oder {@code lava}
     * @param since Tick, in dem die Ursache entstand; die jüngste gewinnt
     * @param until Tick, ab dem sie nicht mehr gilt
     */
    public record Cause(UUID player, String source, int since, int until) {}

    private final Map<Spot, Cause> spots = new HashMap<>();
    private final Map<UUID, Cause> entities = new HashMap<>();
    private final IntSupplier clock;

    public CauseTracker(IntSupplier clock) {
        this.clock = clock;
    }

    public void mark(Spot spot, UUID player, String source, int ticks) {
        if (spots.size() >= LIMIT) {
            sweep();
            if (spots.size() >= LIMIT) {
                return;
            }
        }
        int now = clock.getAsInt();
        spots.put(spot, new Cause(player, source, now, now + ticks));
    }

    public void mark(UUID entity, UUID player, String source) {
        int now = clock.getAsInt();
        entities.put(entity, new Cause(player, source, now, now + LONG));
    }

    public Cause of(UUID entity) {
        return alive(entities.get(entity));
    }

    public Cause at(Spot spot) {
        return alive(spots.get(spot));
    }

    /** Die jüngste Ursache an diesem Block oder an einem der sechs Nachbarn. */
    public Cause near(Spot spot) {
        Cause best = at(spot);
        best = newer(best, at(spot.plus(0, -1, 0)));
        best = newer(best, at(spot.plus(0, 1, 0)));
        best = newer(best, at(spot.plus(1, 0, 0)));
        best = newer(best, at(spot.plus(-1, 0, 0)));
        best = newer(best, at(spot.plus(0, 0, 1)));
        best = newer(best, at(spot.plus(0, 0, -1)));
        return best;
    }

    /** Vergisst Abgelaufenes; alle paar Sekunden aufrufen. */
    public void sweep() {
        int now = clock.getAsInt();
        spots.values().removeIf(cause -> cause.until() < now);
        entities.values().removeIf(cause -> cause.until() < now);
    }

    public int size() {
        return spots.size() + entities.size();
    }

    private Cause alive(Cause cause) {
        return cause == null || cause.until() < clock.getAsInt() ? null : cause;
    }

    private static Cause newer(Cause a, Cause b) {
        return a == null || (b != null && b.since() > a.since()) ? b : a;
    }
}
