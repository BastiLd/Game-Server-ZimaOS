package net.eichenhain.vaultlog.replay;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.replay.Track.Point;
import org.junit.jupiter.api.Test;

class TrackTest {

    private static final long START = 1_800_000_000_000L;

    @Test
    void whatGoesInComesOut() {
        Track track = new Track(START, "world");
        List<Point> walked = new ArrayList<>();
        for (int i = 0; i < 240; i++) {
            Point point = new Point(
                    START + i * 250L, i < 200 ? "world" : "world_nether", -29_999_984 + i * 0.27, 64 + i % 3 * 0.5,
                    Math.sin(i / 20.0) * 40, i * 7 % 360 - 180, i % 90 - 45, i % 256, i < 100 ? "torch" : "air");
            walked.add(point);
            assertTrue(track.add(point));
        }
        List<Point> read = Track.read(START, "world", track.payload());
        assertEquals(240, read.size());
        for (int i = 0; i < 240; i++) {
            Point a = walked.get(i);
            Point b = read.get(i);
            assertEquals(a.at(), b.at());
            assertEquals(a.world(), b.world());
            assertEquals(a.held(), b.held());
            assertEquals(a.pose(), b.pose());
            assertEquals(a.x(), b.x(), 1 / 128.0);
            assertEquals(a.y(), b.y(), 1 / 128.0);
            assertEquals(a.z(), b.z(), 1 / 128.0);
            assertEquals(a.yaw(), b.yaw(), 0.2);
            assertEquals(a.pitch(), b.pitch(), 0.2);
        }
    }

    @Test
    void standingStillCostsNothing() {
        Track track = new Track(START, "world");
        assertTrue(track.add(new Point(START, "world", 1, 64, 1, 0, 0, 16, "air")));
        assertFalse(track.add(new Point(START + 250, "world", 1, 64, 1, 0, 0, 16, "air")));
        assertEquals(1, track.samples());
    }

    @Test
    void aTeleportIsMarkedOnce() {
        Track track = new Track(START, "world");
        track.add(new Point(START, "world", 1, 64, 1, 0, 0, 16, "air"));
        track.add(new Point(START + 20_000, "world", 500, 64, 1, 0, 0, 16, "torch", true));
        track.add(new Point(START + 20_250, "world", 501, 64, 1, 0, 0, 16, "torch"));
        List<Point> read = Track.read(START, "world", track.payload());
        assertEquals(List.of(false, true, false), read.stream().map(Point::jumped).toList());
        assertEquals(500, read.get(1).x());
    }

    @Test
    void everyMinuteIsItsOwnBlock() {
        List<LogEntry> written = new ArrayList<>();
        MovementSampler sampler = new MovementSampler(written::add, 250);
        UUID steve = new UUID(1, 1);
        for (int i = 0; i < 300; i++) {
            sampler.sample(steve, new Point(START + i * 250L, "world", i, 64, 0, 0, 0, 16, "air"));
        }
        sampler.finish(steve);
        // Wer in derselben Minute wiederkommt, überschreibt den ersten Teil nicht.
        sampler.sample(steve, new Point(START + 80_000, "world", 0, 64, 0, 0, 0, 16, "air"));
        sampler.finishAll();
        assertEquals(3, written.size());
        assertEquals(3, written.stream().map(LogEntry::at).distinct().count());
    }
}
