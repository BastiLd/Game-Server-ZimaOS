package net.eichenhain.vaultlog.config;

import java.util.List;
import java.util.Map;

/**
 * Die Werte aus {@code config.yml} als unveränderliches Objekt, ein Record je Abschnitt. Die
 * Grenzen stehen als Kommentar in der Datei; gesperrte Schalter werden gelesen, aber nie anders
 * als vorgegeben angewendet. (Opus 5.5)
 *
 * @param serverName {@code server-name}
 * @param radar Abschnitt {@code radar}
 * @param replay Abschnitt {@code replay}
 * @param voice Abschnitt {@code voice}
 * @param dna Abschnitt {@code dna}
 * @param logging Abschnitt {@code logging}
 * @param retention Abschnitt {@code retention}
 * @param security Abschnitt {@code security}
 * @param lockdown Abschnitt {@code lockdown}
 */
public record PluginSettings(
        String serverName,
        Radar radar,
        Replay replay,
        Voice voice,
        Dna dna,
        Logging logging,
        Retention retention,
        Security security,
        Lockdown lockdown) {

    /**
     * Schlüssel {@code radar.*}: Reichweite des Zeugenradars in Chunks (Entscheidung 5).
     *
     * @param horizontalChunks {@code radar.horizontal-chunks}, 1 bis 16
     * @param verticalChunks {@code radar.vertical-chunks}, 0 bis 8
     * @param includeStaff {@code radar.include-staff}
     * @param markVanished {@code radar.mark-vanished}
     */
    public record Radar(int horizontalChunks, int verticalChunks, boolean includeStaff, boolean markVanished) {}

    /**
     * Schlüssel {@code replay.*}: Zeitfenster, Messabstand und Hörweite (nur Anzeige).
     *
     * @param windowBeforeSeconds {@code replay.window-before-seconds}
     * @param windowAfterSeconds {@code replay.window-after-seconds}
     * @param sampleIntervalMs {@code replay.sample-interval-ms}
     * @param maxDurationMinutes {@code replay.max-duration-minutes}
     * @param voiceRangeBlocks {@code replay.voice-range-blocks}, nur Anzeige
     */
    public record Replay(
            int windowBeforeSeconds,
            int windowAfterSeconds,
            int sampleIntervalMs,
            int maxDurationMinutes,
            int voiceRangeBlocks) {}

    /**
     * Schlüssel {@code voice.*}: nur Metadaten, {@code record-audio} ist gesperrt.
     *
     * @param logMetadata {@code voice.log-metadata}
     * @param recordAudio {@code voice.record-audio}, gesperrt auf {@code false}
     */
    public record Voice(boolean logMetadata, boolean recordAudio) {}

    /**
     * Schlüssel {@code dna.*}: Markierung, Chargen und Hopper-Bündelung (Entscheidungen 1, 2, 7).
     *
     * @param enabled {@code dna.enabled}
     * @param tagNonStackables {@code dna.tag-non-stackables}
     * @param lazyTagging {@code dna.lazy-tagging}
     * @param batchStackables {@code dna.batch-stackables}
     * @param hopperAggregateSeconds {@code dna.hopper-aggregate-seconds}
     * @param watchMaterials {@code dna.watch-materials}
     */
    public record Dna(
            boolean enabled,
            boolean tagNonStackables,
            boolean lazyTagging,
            boolean batchStackables,
            int hopperAggregateSeconds,
            List<String> watchMaterials) {}

    /**
     * Schlüssel {@code logging.*}: welche Protokolle laufen.
     *
     * @param joinLeave {@code logging.join-leave}
     * @param chat {@code logging.chat}
     * @param commands {@code logging.commands}
     * @param containerAccess {@code logging.container-access}
     * @param blockChanges {@code logging.block-changes}
     * @param movement {@code logging.movement}
     * @param inventorySnapshots {@code logging.inventory-snapshots}
     * @param inventorySnapshotIntervalMinutes {@code logging.inventory-snapshot-interval-minutes}
     */
    public record Logging(
            boolean joinLeave,
            boolean chat,
            boolean commands,
            boolean containerAccess,
            boolean blockChanges,
            boolean movement,
            boolean inventorySnapshots,
            int inventorySnapshotIntervalMinutes) {}

    /**
     * Schlüssel {@code retention.*}: Fristen des {@code RetentionJob}, Akten bleiben immer.
     *
     * @param chatDays {@code retention.chat-days}
     * @param movementDays {@code retention.movement-days}
     * @param blockLogDays {@code retention.block-log-days}
     * @param inventorySnapshotDays {@code retention.inventory-snapshot-days}
     * @param backupsKeep {@code retention.backups-keep}
     * @param backupsMaxAgeDays {@code retention.backups-max-age-days}
     * @param caseFiles {@code retention.case-files}, gesperrt auf {@code forever}
     */
    public record Retention(
            int chatDays,
            int movementDays,
            int blockLogDays,
            int inventorySnapshotDays,
            int backupsKeep,
            int backupsMaxAgeDays,
            String caseFiles) {}

    /**
     * Schlüssel {@code security.*}: Zwei-Faktor und Audit-Log sind gesperrt und immer an.
     *
     * @param twoFactor {@code security.two-factor}, gesperrt auf {@code true}
     * @param ingameConfirmation {@code security.ingame-confirmation}
     * @param pinLength {@code security.pin-length}
     * @param pinMaxAttempts {@code security.pin-max-attempts}
     * @param pinLockSeconds {@code security.pin-lock-seconds}
     * @param sessionTimeoutMinutes {@code security.session-timeout-minutes}
     * @param auditLog {@code security.audit-log}, gesperrt auf {@code true}
     */
    public record Security(
            boolean twoFactor,
            boolean ingameConfirmation,
            int pinLength,
            int pinMaxAttempts,
            int pinLockSeconds,
            int sessionTimeoutMinutes,
            boolean auditLog) {}

    /**
     * Schlüssel {@code lockdown.*}: Modus, Verhörraum und was gesperrt wird.
     *
     * @param defaultMode {@code lockdown.default-mode}
     * @param interrogationWorld Welt aus {@code lockdown.interrogation-room}
     * @param interrogationX x aus {@code lockdown.interrogation-room}
     * @param interrogationY y aus {@code lockdown.interrogation-room}
     * @param interrogationZ z aus {@code lockdown.interrogation-room}
     * @param blocked {@code lockdown.blocked}
     * @param isolateChat {@code lockdown.isolate-chat}
     * @param antiCombatLog {@code lockdown.anti-combat-log}
     * @param npcCloneSeconds {@code lockdown.npc-clone-seconds}
     * @param autoReleaseMinutes {@code lockdown.auto-release-minutes}, 0 heißt nie
     */
    public record Lockdown(
            String defaultMode,
            String interrogationWorld,
            int interrogationX,
            int interrogationY,
            int interrogationZ,
            List<String> blocked,
            boolean isolateChat,
            boolean antiCombatLog,
            int npcCloneSeconds,
            int autoReleaseMinutes) {}

    /**
     * Liest die Einstellungen aus der geladenen Konfiguration, prüft die Grenzen aus den
     * Kommentaren und setzt gesperrte Schalter auf ihren festen Wert.
     *
     * @param raw Schlüssel und Werte der {@code config.yml}, verschachtelt wie in der Datei
     * @return die geprüften Einstellungen
     */
    public static PluginSettings fromMap(Map<String, Object> raw) {
        Section radar = new Section(raw.get("radar"));
        Section replay = new Section(raw.get("replay"));
        Section voice = new Section(raw.get("voice"));
        Section dna = new Section(raw.get("dna"));
        Section logging = new Section(raw.get("logging"));
        Section retention = new Section(raw.get("retention"));
        Section security = new Section(raw.get("security"));
        Section lockdown = new Section(raw.get("lockdown"));
        Section room = new Section(lockdown.values.get("interrogation-room"));
        return new PluginSettings(
                new Section(raw).text("server-name", "EICHENHAIN"),
                new Radar(
                        radar.number("horizontal-chunks", 8, 1, 16),
                        radar.number("vertical-chunks", 2, 0, 8),
                        radar.flag("include-staff", true),
                        radar.flag("mark-vanished", true)),
                new Replay(
                        replay.number("window-before-seconds", 60, 10, 300),
                        replay.number("window-after-seconds", 60, 10, 300),
                        replay.number("sample-interval-ms", 250, 50, 1000),
                        replay.number("max-duration-minutes", 30, 1, 120),
                        replay.number("voice-range-blocks", 48, 8, 128)),
                new Voice(voice.flag("log-metadata", true), false),
                new Dna(
                        dna.flag("enabled", true),
                        dna.flag("tag-non-stackables", true),
                        dna.flag("lazy-tagging", true),
                        dna.flag("batch-stackables", true),
                        dna.number("hopper-aggregate-seconds", 5, 1, 60),
                        dna.list("watch-materials")),
                new Logging(
                        logging.flag("join-leave", true),
                        logging.flag("chat", true),
                        logging.flag("commands", true),
                        logging.flag("container-access", true),
                        logging.flag("block-changes", true),
                        logging.flag("movement", true),
                        logging.flag("inventory-snapshots", true),
                        logging.number("inventory-snapshot-interval-minutes", 5, 1, 60)),
                new Retention(
                        retention.number("chat-days", 180, 7, 730),
                        retention.number("movement-days", 30, 1, 365),
                        retention.number("block-log-days", 90, 7, 365),
                        retention.number("inventory-snapshot-days", 14, 1, 90),
                        retention.number("backups-keep", 20, 1, 100),
                        retention.number("backups-max-age-days", 30, 1, 365),
                        "forever"),
                new Security(
                        true,
                        security.flag("ingame-confirmation", true),
                        security.number("pin-length", 4, 4, 8),
                        security.number("pin-max-attempts", 3, 1, 10),
                        security.number("pin-lock-seconds", 30, 10, 600),
                        security.number("session-timeout-minutes", 15, 5, 240),
                        true),
                new Lockdown(
                        lockdown.text("default-mode", "freeze"),
                        room.text("world", "world"),
                        room.number("x", 200, -30_000_000, 30_000_000),
                        room.number("y", 80, -2048, 2048),
                        room.number("z", 200, -30_000_000, 30_000_000),
                        lockdown.list("blocked"),
                        lockdown.flag("isolate-chat", true),
                        lockdown.flag("anti-combat-log", true),
                        lockdown.number("npc-clone-seconds", 300, 10, 600),
                        lockdown.number("auto-release-minutes", 0, 0, 1440)));
    }

    /** Ein Abschnitt der Datei; was fehlt oder die falsche Art hat, bekommt den Standardwert. */
    private static final class Section {
        private final Map<?, ?> values;

        Section(Object raw) {
            values = raw instanceof Map<?, ?> map ? map : Map.of();
        }

        int number(String key, int standard, int min, int max) {
            return values.get(key) instanceof Number number
                    ? Math.max(min, Math.min(max, number.intValue()))
                    : standard;
        }

        boolean flag(String key, boolean standard) {
            return values.get(key) instanceof Boolean flag ? flag : standard;
        }

        String text(String key, String standard) {
            return values.get(key) instanceof String text ? text : standard;
        }

        List<String> list(String key) {
            return values.get(key) instanceof List<?> list ? list.stream().map(String::valueOf).toList() : List.of();
        }
    }
}
