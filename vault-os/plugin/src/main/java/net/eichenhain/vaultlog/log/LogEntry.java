package net.eichenhain.vaultlog.log;

import java.util.UUID;
import org.bukkit.inventory.ItemStack;

/**
 * Ein Protokolleintrag auf dem Weg vom Haupt-Thread zur Datenbank, eine Art je Tabelle aus
 * {@code docs/DB-SCHEMA.md}. Zeiten sind Epoch-Millisekunden (UTC). {@code actor} ist die
 * handelnde Person oder {@code null}, {@code source} der Auslöser ({@code player},
 * {@code tnt}, {@code creeper}, {@code fire} …). Items sind Kopien; verpackt werden sie erst im
 * Schreib-Thread. (Opus 5.6, ersetzt die Fassung des Skeletts mit einer Map je Zeile)
 */
public sealed interface LogEntry {

    long at();

    /** Was mit einem Block geschah; {@code code} steht in der Spalte {@code action}. */
    enum BlockAction {
        BREAK(1), PLACE(2), STATE(3), EXPLOSION(4);

        public final int code;

        BlockAction(int code) {
            this.code = code;
        }
    }

    /** Was mit einem Behälter geschah. {@code SPILL}: herausgefallen, weil er zerstört wurde. */
    enum ContainerAction {
        OPEN(1), TAKE(2), PUT(3), SPILL(4);

        public final int code;

        ContainerAction(int code) {
            this.code = code;
        }
    }

    /** Was mit einem Tier, Rahmen, Rüstungsständer, Fahrzeug oder Spieler geschah. */
    enum EntityAction {
        KILL(1), PLACE(2), BREAK(3), TAKE(4), PUT(5), ROTATE(6);

        public final int code;

        EntityAction(int code) {
            this.code = code;
        }
    }

    /** {@code before} und {@code after} mit Zustand, zum Beispiel {@code oak_log[axis=y]}. */
    record BlockChange(
            long at, UUID actor, Spot spot, BlockAction action, String before, String after, String source,
            ItemStack beforeTile, ItemStack afterTile) implements LogEntry {}

    /** Je Eintrag eine Item-Art; {@code item} ist {@code null} beim Öffnen. */
    record Container(
            long at, UUID actor, Spot spot, String type, ContainerAction action, Integer slot,
            ItemStack item, int amount, String source) implements LogEntry {}

    /** {@code data} ist ein Abbild des Wesens als Text, damit es sich wiederherstellen lässt. */
    record EntityChange(
            long at, UUID actor, Spot spot, EntityAction action, String type, UUID entity, String name,
            ItemStack item, String source, String data) implements LogEntry {}

    record Chat(long at, UUID player, String channel, String text) implements LogEntry {}

    record CommandLine(long at, UUID player, String line) implements LogEntry {}

    /** Legt die Person an. {@code world} ist {@code null}, wenn Sitzungen nicht erwünscht sind. */
    record Join(
            long at, UUID player, String name, boolean staff, String ipHash, String clientVersion,
            String world, double x, double y, double z) implements LogEntry {}

    record Leave(long at, UUID player, String reason, String clientBrand) implements LogEntry {}

    record Movement(
            long at, UUID player, String world, int intervalMs, int samples, byte[] payload) implements LogEntry {}

    /** {@code items} in fester Reihenfolge: 41 Plätze der Person, dann 27 der Endertruhe. */
    record Inventory(long at, UUID player, String kind, String note, ItemStack[] items) implements LogEntry {}

    /**
     * Beginn und Ende eines Zurücksetzens; {@code at} ist zugleich seine Nummer.
     *
     * @param reverted {@code true}, sobald es mit {@code /vl undo} ungeschehen gemacht wurde
     */
    record Rollback(
            long at, UUID actor, String query, int blocks, int items, int entities, boolean reverted)
            implements LogEntry {}

    /**
     * Zeilen, die ein Zurücksetzen erledigt hat.
     *
     * @param table {@code b}, {@code c} oder {@code e} wie in {@link LogQuery.Row#table}
     * @param amounts wie viele Items wirklich bewegt wurden, {@code null} außer bei {@code c}
     * @param rollback Nummer des Zurücksetzens, {@code 0} wenn die Zeilen wieder gelten
     */
    record Undone(long at, char table, long[] rows, int[] amounts, long rollback) implements LogEntry {}

    /** Ein wiederhergestelltes Wesen hat eine neue Kennung. */
    record Reborn(long at, UUID before, UUID after) implements LogEntry {}

    /** {@code ipHash} nur bei Aktionen in der Weboberfläche, sonst {@code null}. */
    record Audit(long at, UUID actor, String action, String target, boolean ok, String ipHash) implements LogEntry {

        public Audit(long at, UUID actor, String action, String target, boolean ok) {
            this(at, actor, action, target, ok, null);
        }
    }
}
