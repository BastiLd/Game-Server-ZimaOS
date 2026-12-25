package net.eichenhain.vaultlog.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PluginSettingsTest {

    @Test
    void valuesStayWithinTheirLimitsAndLocksHold() {
        PluginSettings settings = PluginSettings.fromMap(Map.of(
                "server-name", "TEST",
                "radar", Map.of("horizontal-chunks", 99),
                "replay", Map.of("sample-interval-ms", 1),
                "voice", Map.of("record-audio", true),
                "logging", Map.of("chat", false, "commands", "vielleicht"),
                "retention", Map.of("block-log-days", 3, "case-files", "1 Tag"),
                "security", Map.of("two-factor", false, "audit-log", false),
                "lockdown", Map.of("blocked", List.of("movement"), "interrogation-room", Map.of("x", 5))));
        assertEquals("TEST", settings.serverName());
        assertEquals(16, settings.radar().horizontalChunks());
        assertEquals(50, settings.replay().sampleIntervalMs());
        assertFalse(settings.voice().recordAudio());
        assertFalse(settings.logging().chat());
        assertTrue(settings.logging().commands());
        assertEquals(7, settings.retention().blockLogDays());
        assertEquals("forever", settings.retention().caseFiles());
        assertTrue(settings.security().twoFactor());
        assertTrue(settings.security().auditLog());
        assertEquals(List.of("movement"), settings.lockdown().blocked());
        assertEquals(5, settings.lockdown().interrogationX());
        assertEquals(80, settings.lockdown().interrogationY());
    }
}
