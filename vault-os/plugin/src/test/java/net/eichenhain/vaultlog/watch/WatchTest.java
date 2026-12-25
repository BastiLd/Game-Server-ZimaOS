package net.eichenhain.vaultlog.watch;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Set;
import java.util.UUID;
import net.eichenhain.vaultlog.log.Spot;
import org.junit.jupiter.api.Test;

class WatchTest {

    private static final UUID STEVE = new UUID(1, 1);
    private static final UUID ALEX = new UUID(2, 2);

    private int tick;

    @Test
    void theLatestNeighbourIsTheCause() {
        CauseTracker causes = new CauseTracker(() -> tick);
        Spot torch = new Spot("world", 0, 64, 0);
        causes.mark(torch.plus(0, -1, 0), STEVE, "player", CauseTracker.LONG);
        tick = 10;
        causes.mark(torch.plus(1, 0, 0), ALEX, "player", CauseTracker.SHORT);
        assertEquals(ALEX, causes.near(torch).player());
        tick = 100;
        assertEquals(STEVE, causes.near(torch).player());
        assertNull(causes.near(new Spot("world_nether", 0, 64, 0)));
        tick = 30_000;
        assertNull(causes.near(torch));
        causes.sweep();
        assertEquals(0, causes.size());
    }

    @Test
    void passwordsNeverReachTheLog() {
        Set<String> hidden = Set.of("login", "register");
        assertEquals("/login ***", PlayerListener.hide("/login geheim", hidden));
        assertEquals("/LOGIN ***", PlayerListener.hide("/LOGIN geheim", hidden));
        assertEquals("/authme:login ***", PlayerListener.hide("/authme:login geheim", hidden));
        assertEquals("/login", PlayerListener.hide("/login", hidden));
        assertEquals("/tp Steve", PlayerListener.hide("/tp Steve", hidden));
    }

    @Test
    void addressesAreHashedWithTheSaltOfTheServer() {
        String here = PlayerListener.hash("a", "192.0.2.1");
        assertEquals(64, here.length());
        assertEquals(here, PlayerListener.hash("a", "192.0.2.1"));
        assertNotEquals(here, PlayerListener.hash("b", "192.0.2.1"));
    }
}
