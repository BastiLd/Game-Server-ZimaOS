# VaultLog (Skelett)

VaultLog ist das geplante Paper-Plugin hinter VAULT-OS 95. Dieser Ordner ist nur das Gerüst.
Beim Start legt das Plugin `config.yml` an und schreibt eine Zeile ins Log. `/vaultlog` antwortet
mit „Skelett, noch keine Funktion.“ Sonst tut es nichts.
Es fehlt die ganze Logik: keine Listener, keine Aufgaben, keine Datenbank, kein offener Port.
Alle anderen Klassen sind Signaturen mit Javadoc, ihre Rümpfe werfen „Skelett, noch nicht umgesetzt“.
`config.yml` ist die einzige Quelle; die Web-App liest sie über `web/scripts/sync-config.mjs`.
`db/V001__init.sql` enthält das Schema als Text, es wird nicht ausgeführt.
Weiter geht es mit `../docs/ARCHITEKTUR.md`: Entscheidungen und empfohlene Reihenfolge.
Tabellen und Spalten stehen in `../docs/DB-SCHEMA.md`. (Opus 5.5)

## Bauen

Voraussetzung ist ein JDK 25 (Paper-Doku, Seite Project setup). Dann im Ordner `plugin/`:

```sh
./gradlew build
```

Das Jar liegt danach in `build/libs/VaultLog-0.1.0.jar` und gehört nicht ins Repository.

## Auf einen Testserver kopieren

1. Einen Paper-Testserver der Version 26.3 einrichten, nie den Live-Server.
2. `build/libs/VaultLog-0.1.0.jar` nach `plugins/` des Testservers kopieren und den Server
   starten.
3. Im Log steht „VaultLog 0.1.0, Skelett geladen, keine Funktion aktiv“, und
   `plugins/VaultLog/config.yml` ist angelegt. `/vaultlog` (oder `/vl`) als OP eingeben.

## Pakete

| Paket | Inhalt | Fenster in VAULT-OS 95 |
| --- | --- | --- |
| `config/` | `PluginSettings`: die `config.yml` als Objekt | EINSTELLUNGEN |
| `dna/` | `ItemDna`, `DnaTagger`, `BatchLedger`: Item-DNA und Chargen | DNA_SUCHE, INVENTAR |
| `log/` | `EventLog`, `LogEntry`, `LogWriter`: Protokolle und Schreib-Warteschlange | ONLINE_TRACKER, CHAT_INTERCEPT, ROLLBACK |
| `radar/` | `WitnessRadar`, `RadarQuery`: Zeugen aus Positionen | ARCHIV, REPLAY |
| `replay/` | `MovementSampler`, `ReplayExporter`: Bewegungen und Replay-Daten | REPLAY, KARTE |
| `voice/` | `VoiceMetadataLogger`: Sprechen nur als Metadaten | CHAT_INTERCEPT |
| `security/` | `TwoFactorService`, `SessionGuard`, `AuditLog` | Anmeldung, ADMIN_TOOLS |
| `lockdown/` | `LockdownManager`, `InterrogationRoom` | LOCKDOWN |
| `vanish/` | `VanishRegistry` | ADMIN_TOOLS, REPLAY |
| `cases/` | `CaseFileService`: Akten | ARCHIV, SPIELER |
| `storage/` | `Database`, `Migrations`, `RetentionJob` | (alle) |
| `api/` | `ApiServer`: Schnittstelle für das Dashboard | (alle) |
| `commands/` | `VaultLogCommand`: Unterbefehle von `/vaultlog` | Konsole |
