package net.eichenhain.vaultlog.replay;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import net.eichenhain.vaultlog.storage.ItemCodec;

/**
 * Das Format von {@code position_blocks.payload}: eine Minute einer Person als Folge kleiner
 * Schritte. Gespeichert wird nur, was sich geändert hat, danach wird alles gepackt. Eine Minute
 * Laufen braucht damit rund ein halbes Kilobyte. (Opus 5.6)
 *
 * <p>Aufbau nach dem Entpacken: ein Byte Formatnummer, dann Sätze. Art 1 ist eine Messung
 * (Zeitabstand in ms, x, y, z in 1/64 Block, Blick in 1/1024 Umdrehung, Haltung), Art 2 ein
 * Wechsel der Welt, Art 3 ein Wechsel des Items in der Hand, Art 4 sagt, dass die nächste
 * Messung nach einem Teleport kam. Zahlen sind Differenzen zum vorigen Satz als Varint mit
 * Vorzeichen.
 */
public final class Track {

    public static final int SNEAKING = 1;
    public static final int SPRINTING = 2;
    public static final int SWIMMING = 4;
    public static final int GLIDING = 8;
    public static final int ON_GROUND = 16;
    public static final int RIDING = 32;
    public static final int INVISIBLE = 64;
    public static final int SLEEPING = 128;

    private static final int FORMAT = 1;
    private static final double GRID = 64;
    private static final double TURN = 1024 / 360.0;

    /**
     * Eine Messung.
     *
     * @param at Epoch-Millisekunden (UTC)
     * @param held Material in der Haupthand, zum Beispiel {@code torch} oder {@code air}
     * @param pose Haltung aus den Konstanten oben, addiert
     * @param jumped kam die Person seit der vorigen Messung durch einen Teleport hierher?
     */
    public record Point(
            long at, String world, double x, double y, double z, float yaw, float pitch, int pose, String held,
            boolean jumped) {

        public Point(
                long at, String world, double x, double y, double z, float yaw, float pitch, int pose, String held) {
            this(at, world, x, y, z, yaw, pitch, pose, held, false);
        }
    }

    /** Zeit der ersten Messung. Wer in derselben Minute neu beitritt, bekommt einen zweiten Block. */
    private final long startAt;
    private final ByteArrayOutputStream out = new ByteArrayOutputStream(512);
    private long lastAt;
    private long x;
    private long y;
    private long z;
    private long yaw;
    private long pitch;
    private int pose = -1;
    private String world;
    private String held = "";
    private int samples;

    public Track(long startAt, String world) {
        this.startAt = startAt;
        this.world = world;
        this.lastAt = startAt;
        out.write(FORMAT);
    }

    /** Nimmt eine Messung auf; {@code false}, wenn sich nichts geändert hat. */
    public boolean add(Point point) {
        long nx = Math.round(point.x() * GRID);
        long ny = Math.round(point.y() * GRID);
        long nz = Math.round(point.z() * GRID);
        long nyaw = Math.round(point.yaw() * TURN);
        long npitch = Math.round(point.pitch() * TURN);
        boolean sameWorld = point.world().equals(world);
        boolean sameHeld = point.held().equals(held);
        if (samples > 0 && sameWorld && sameHeld && nx == x && ny == y && nz == z && nyaw == yaw
                && npitch == pitch && point.pose() == pose) {
            return false;
        }
        if (!sameWorld) {
            world = point.world();
            out.write(2);
            text(world);
        }
        if (!sameHeld) {
            held = point.held();
            out.write(3);
            text(held);
        }
        if (point.jumped()) {
            out.write(4);
        }
        out.write(1);
        number(point.at() - lastAt);
        number(nx - x);
        number(ny - y);
        number(nz - z);
        number(nyaw - yaw);
        number(npitch - pitch);
        out.write(point.pose());
        lastAt = point.at();
        x = nx;
        y = ny;
        z = nz;
        yaw = nyaw;
        pitch = npitch;
        pose = point.pose();
        samples++;
        return true;
    }

    public long startAt() {
        return startAt;
    }

    public int samples() {
        return samples;
    }

    public byte[] payload() {
        return ItemCodec.deflate(out.toByteArray());
    }

    /** Macht aus einer Zeile der Datenbank wieder Messungen. */
    public static List<Point> read(long startAt, String world, byte[] payload) {
        byte[] raw = ItemCodec.inflate(payload);
        if (raw.length == 0 || raw[0] != FORMAT) {
            throw new IllegalArgumentException("Unbekanntes Format der Bewegungsdaten");
        }
        List<Point> points = new ArrayList<>();
        int[] at = {1};
        long time = startAt;
        long x = 0;
        long y = 0;
        long z = 0;
        long yaw = 0;
        long pitch = 0;
        String held = "";
        boolean jumped = false;
        while (at[0] < raw.length) {
            int kind = raw[at[0]++];
            switch (kind) {
                case 1 -> {
                    time += number(raw, at);
                    x += number(raw, at);
                    y += number(raw, at);
                    z += number(raw, at);
                    yaw += number(raw, at);
                    pitch += number(raw, at);
                    int pose = raw[at[0]++] & 0xff;
                    points.add(new Point(
                            time, world, x / GRID, y / GRID, z / GRID, (float) (yaw / TURN), (float) (pitch / TURN),
                            pose, held, jumped));
                    jumped = false;
                }
                case 2 -> world = text(raw, at);
                case 3 -> held = text(raw, at);
                case 4 -> jumped = true;
                default -> throw new IllegalArgumentException("Unbekannter Satz " + kind);
            }
        }
        return points;
    }

    private void number(long value) {
        long zigzag = (value << 1) ^ (value >> 63);
        while ((zigzag & ~0x7fL) != 0) {
            out.write((int) (zigzag & 0x7f | 0x80));
            zigzag >>>= 7;
        }
        out.write((int) zigzag);
    }

    private static long number(byte[] raw, int[] at) {
        long zigzag = 0;
        int shift = 0;
        byte part;
        do {
            part = raw[at[0]++];
            zigzag |= (long) (part & 0x7f) << shift;
            shift += 7;
        } while (part < 0);
        return (zigzag >>> 1) ^ -(zigzag & 1);
    }

    private void text(String value) {
        byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
        number(bytes.length);
        out.write(bytes, 0, bytes.length);
    }

    private static String text(byte[] raw, int[] at) {
        int length = (int) number(raw, at);
        String value = new String(raw, at[0], length, StandardCharsets.UTF_8);
        at[0] += length;
        return value;
    }
}
