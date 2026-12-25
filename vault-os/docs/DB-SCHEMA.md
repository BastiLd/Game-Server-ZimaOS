# VaultLog – Datenbankschema

(Opus 5.5) Das Plugin legt dieses Schema beim ersten Start an (Opus 5.6). Es verbindet die Typen der Web-App
(`web/src/data/types.ts`) mit dem späteren Plugin: Jede Entität aus `types.ts` hat hier eine
Tabelle oder eine benannte Ableitung (Abschnitt „Zuordnung zu `types.ts`“ am Ende). Dasselbe
Schema steht als `CREATE TABLE`-Anweisungen in
`plugin/src/main/resources/db/V001__init.sql`, ergänzt durch `V002__compact_log.sql`,
`V003__rollback.sql` und `V004__web.sql`.

## Beziehungen

```mermaid
erDiagram
    players ||--o{ position_blocks : "bewegt sich"
    players |o--o{ item_events : "handelt"
    items |o--o{ item_events : "Lebenslauf"
    players |o--o{ items : "hält zuletzt"
    players ||--o{ cases : "eröffnet"
    players |o--o{ cases : "ist Gegenstand"
    items |o--o{ cases : "ist Gegenstand"
    cases |o--o{ item_events : "belegt"
    players ||--o{ lockdowns : "ist betroffen"
    players ||--o{ lockdowns : "löst aus"
    cases ||--o{ lockdowns : "Akte"

    players {
        uuid uuid PK
        string name
        string role
        bigint first_seen_at
        bigint last_seen_at
    }
    position_blocks {
        uuid player_uuid PK, FK
        bigint minute_at PK
        string world
        int interval_ms
        blob payload "Delta-kodiert"
    }
    items {
        string dna_id PK
        string material
        bigint created_at
        bigint tagged_at
        string state
        uuid last_owner_uuid FK
    }
    item_events {
        bigint id PK
        bigint at
        string dna_id FK
        string batch_id FK
        string kind
        uuid actor_uuid FK
        int quantity
        string case_id FK
    }
    cases {
        string case_id PK
        string kind "ITM, LOG, LCK, PER"
        string status
        bigint opened_at
        uuid opened_by FK
        uuid subject_uuid FK
        string dna_id FK
    }
    lockdowns {
        bigint id PK
        bigint started_at
        bigint ended_at
        uuid target_uuid FK
        string mode
        uuid started_by FK
        string case_id FK
    }
```

## Regeln

- **Zeiten** stehen als `BIGINT` in Epoch-Millisekunden (UTC). Die Spalten heißen `at` oder enden
  auf `_at`. Angezeigt wird in Europe/Vienna (Entscheidung 13 in `ARCHITEKTUR.md`).
- **UUIDs** als `CHAR(36)` mit Bindestrichen, alle Namen in snake_case. Personen-Spalten heißen
  `player_uuid`, wo eine Tabelle nur eine Person kennt, sonst nach ihrer Rolle (`actor_uuid`,
  `speaker_uuid`, `target_uuid`).
- **Fortlaufende Nummern** sind in SQLite `INTEGER PRIMARY KEY` (zählt von selbst hoch). Beim
  Wechsel auf MariaDB wird daraus `BIGINT AUTO_INCREMENT PRIMARY KEY`, auf PostgreSQL
  `BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`. Weitere Unterschiede: `BLOB` wird `LONGBLOB`
  oder `BYTEA`, `BOOLEAN` in MariaDB `TINYINT(1)`. Sonst bleibt alles gleich.
- **JSON** steht als `TEXT` (Verzauberungen, Inventarinhalt, Behälter-Änderungen, Alarm-Felder).
  So bleibt das Schema ohne datenbankeigene JSON-Typen.
- **Fremdschlüssel** sind deklariert, und jede Tabelle steht hinter den Tabellen, auf die sie
  zeigt. Nur `voice_listeners` wird mit seinem Redebeitrag gelöscht (`ON DELETE CASCADE`), alles
  andere räumt der `RetentionJob` in fester Reihenfolge ab (siehe unten).
- **Indizes**: Jede Protokolltabelle hat einen Index auf der Zeitspalte und einen auf der
  Personen-Spalte zusammen mit der Zeitspalte. Bei `position_blocks` übernimmt der
  Primärschlüssel (`player_uuid`, `minute_at`) die zweite Rolle.
- **Startsystem** ist SQLite, eine Datei ohne eigenen Datenbankserver. Geprüft: Die Datei lädt
  in SQLite (`PRAGMA foreign_keys=ON`, keine Verstöße) und, mit den Typnamen oben, in
  PostgreSQL 16.
- **Ergänzt** gegenüber PLAN 13.5 sind `player_notes`, `places` und `alarms`, weil SPIELER.exe,
  KARTE.exe und ALARME.log sonst Daten ohne Tabelle zeigten.

## Übersicht

| Tabelle | Inhalt | Interface in `types.ts` | Aufbewahrung |
| --- | --- | --- | --- |
| `players` | Spieler und Personal | `Player` | dauerhaft |
| `items` | markierte Einzel-Items (DNA) | `ItemRecord` | dauerhaft |
| `item_batches` | Chargen stapelbarer Items | `BatchNode` | `retention.block-log-days` |
| `cases` | Akten | `CaseFile` | dauerhaft (`retention.case-files`, gesperrt) |
| `case_entries` | Einträge einer Akte | Seiten von `ArchiveFile` (`PageSpec`), `TimelineNode`, Verhör und Protokoll von `LockdownRecord` | dauerhaft |
| `sessions` | Beitritt und Verlassen | `Session`, `DossierSession` | dauerhaft |
| `player_notes` | Verwarnungen und Notizen des Personals (nur Plugin, ergänzt) | `DossierNote` | dauerhaft |
| `places` | benannte Orte (ergänzt) | `Place` | dauerhaft |
| `position_blocks` | Bewegungsspur, ein Block je Spieler und Minute | `MovementTrack`, `Waypoint`, `ReplayWaypoint` | `retention.movement-days` |
| `vanish_events` | Unsichtbar-Wechsel des Personals | Kennzeichen `vanished` in `Witness` und `RadarRow` | `retention.movement-days` |
| `chat_messages` | Chat | `ChatLine` (Kanal `chat` und `system`), `ArchiveChatLine` | `retention.chat-days` |
| `commands` | eingegebene Befehle | Konsole und Inspect in ADMIN_TOOLS | `retention.chat-days` |
| `voice_events` | Sprechen, nur Metadaten | `ChatLine` (Kanal `voice`) | `retention.chat-days` |
| `voice_listeners` | wer in Hörweite war | `ChatLine.voice.listeners` | wie `voice_events` (wird mitgelöscht) |
| `item_events` | Lebenslauf von Items und Chargen | `ItemEvent` | markierte Items dauerhaft, Chargen `retention.block-log-days` |
| `block_changes` | Block-Protokoll | `RollbackChange`, `InspectEntry` | `retention.block-log-days` |
| `container_access` | Zugriffe auf Truhen und andere Behälter | Truhen-Ereignisse in KARTE und ROLLBACK | `retention.block-log-days` |
| `inventory_snapshots` | Inventar-Momentaufnahmen | `InventorySnapshot`, `InventoryMoment`, `InvItem` | `retention.inventory-snapshot-days` |
| `case_witness_snapshots` | eingefrorene Zeugenliste einer Akte | `Witness`, `RadarRow` | dauerhaft |
| `lockdowns` | Lockdown-Vorgänge | `LockdownRecord` | dauerhaft |
| `alarms` | Alarme (ergänzt) | `Alarm` | dauerhaft |
| `staff_accounts` | Zugänge des Personals | nur Plugin | dauerhaft |
| `audit_log` | wer hat was im Werkzeug getan | `AuditEntry` | dauerhaft, nur anhängen |

## Tabellen

Die Reihenfolge entspricht `V001__init.sql`: Jede Tabelle steht hinter den Tabellen, auf die ihre Fremdschlüssel zeigen.

### `players`

Spieler und Personal. Interface: `Player`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `uuid` | CHAR(36) | PK, NOT NULL | Minecraft-UUID |
| `name` | VARCHAR(16) | NOT NULL | Spielername, höchstens 16 Zeichen |
| `role` | VARCHAR(8) | NOT NULL, Vorgabe `'player'` | `player` oder `staff` |
| `first_seen_at` | BIGINT | NOT NULL | erster Beitritt |
| `last_seen_at` | BIGINT | NOT NULL | letzter Beitritt oder letztes Verlassen |
| `watchlist` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | steht auf der Beobachtungsliste (SPIELER.exe) |

Indizes: `idx_players_name` (name).

### `items`

Markierte Einzel-Items (DNA). Interface: `ItemRecord`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `dna_id` | VARCHAR(24) | PK, NOT NULL | Kennung wie `#DNA-88492` |
| `material` | VARCHAR(64) | NOT NULL | Material, zum Beispiel `IRON_SHOVEL` |
| `display_name` | VARCHAR(128) | NOT NULL | angezeigter Name |
| `enchantments` | TEXT | NOT NULL, Vorgabe `'[]'` | JSON-Liste wie `["efficiency:3"]` |
| `durability_current` | INTEGER | leer erlaubt | verbleibende Haltbarkeit, leer ohne Haltbarkeit |
| `durability_max` | INTEGER | leer erlaubt | höchste Haltbarkeit |
| `created_at` | BIGINT | leer erlaubt | Herstellung, leer wenn vor der Markierung unbekannt (Entscheidung 1) |
| `tagged_at` | BIGINT | NOT NULL | Markierung bei der ersten Interaktion |
| `state` | VARCHAR(12) | NOT NULL | `held`, `container`, `entity` oder `destroyed` |
| `last_owner_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | letzter bekannter Halter |

Indizes: `idx_items_tagged` (tagged_at), `idx_items_owner` (last_owner_uuid, tagged_at).

### `item_batches`

Chargen stapelbarer Items. Interface: `BatchNode`. Aufbewahrung: `retention.block-log-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `batch_id` | VARCHAR(40) | PK, NOT NULL | Kennung wie `#BATCH-4410-QTY64` |
| `parent_batch_id` | VARCHAR(40) | FK → `item_batches.batch_id`, leer erlaubt | Charge, von der diese abgeteilt wurde |
| `material` | VARCHAR(64) | NOT NULL | Material |
| `quantity` | INTEGER | NOT NULL | Menge bei der Entstehung |
| `created_at` | BIGINT | NOT NULL | Entstehung |
| `note` | TEXT | NOT NULL, Vorgabe `''` | Kurztext für den Stammbaum |

Indizes: `idx_item_batches_created` (created_at), `idx_item_batches_parent` (parent_batch_id).

### `cases`

Akten. Interface: `CaseFile`. Aufbewahrung: dauerhaft (`retention.case-files`, gesperrt).

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `case_id` | VARCHAR(20) | PK, NOT NULL | Kennung wie `2026-ITM-88492` |
| `kind` | CHAR(3) | NOT NULL | `ITM`, `LOG`, `LCK` oder `PER` |
| `title` | VARCHAR(160) | NOT NULL | Titel |
| `status` | VARCHAR(8) | NOT NULL, Vorgabe `'open'` | `open`, `closed` oder `archived` |
| `opened_at` | BIGINT | NOT NULL | Eröffnung |
| `opened_by` | CHAR(36) | FK → `players.uuid`, NOT NULL | wer die Akte eröffnet hat |
| `subject_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | um wen es geht |
| `dna_id` | VARCHAR(24) | FK → `items.dna_id`, leer erlaubt | betroffenes Item |
| `event_at` | BIGINT | leer erlaubt | Zeitpunkt des Ereignisses, Mitte des Replay-Fensters (11.1) |

Indizes: `idx_cases_opened` (opened_at), `idx_cases_subject` (subject_uuid, opened_at), `idx_cases_dna` (dna_id).

### `case_entries`

Einträge einer Akte. Interface: Seiten von `ArchiveFile` (`PageSpec`), `TimelineNode`, Verhör und Protokoll von `LockdownRecord`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `case_id` | VARCHAR(20) | FK → `cases.case_id`, NOT NULL | Akte |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `kind` | VARCHAR(16) | NOT NULL | zum Beispiel `note`, `stamp`, `timeline`, `interrogation`, `protocol`, `link` |
| `body` | TEXT | NOT NULL | Inhalt, Text oder JSON je nach Art |
| `author_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer ihn geschrieben hat, leer beim System |

Indizes: `idx_case_entries_at` (at), `idx_case_entries_case` (case_id, at), `idx_case_entries_author` (author_uuid, at).

### `sessions`

Beitritt und Verlassen. Interface: `Session`, `DossierSession`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, NOT NULL | Person |
| `joined_at` | BIGINT | NOT NULL | Beitritt |
| `left_at` | BIGINT | leer erlaubt | Verlassen, leer solange online |
| `ip_hash` | CHAR(64) | NOT NULL | SHA-256 der IP-Adresse mit Server-Salz, nie die Adresse |
| `client_brand` | VARCHAR(64) | leer erlaubt | Client-Marke, zum Beispiel `vanilla` |
| `client_version` | VARCHAR(16) | leer erlaubt | Client-Version, zum Beispiel `1.21.4` |
| `world` | VARCHAR(64) | NOT NULL | Welt beim Beitritt |
| `spawn_x` | DOUBLE PRECISION | NOT NULL | Beitrittsort x |
| `spawn_y` | DOUBLE PRECISION | NOT NULL | Beitrittsort y |
| `spawn_z` | DOUBLE PRECISION | NOT NULL | Beitrittsort z |
| `leave_reason` | VARCHAR(16) | leer erlaubt | `quit`, `timeout`, `kick` oder `lockdown`, leer solange online |

Indizes: `idx_sessions_joined` (joined_at), `idx_sessions_player` (player_uuid, joined_at).

### `player_notes`

Verwarnungen und Notizen des Personals (nur Plugin, ergänzt). Interface: `DossierNote`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, NOT NULL | betroffene Person |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `kind` | VARCHAR(8) | NOT NULL | `warning`, `note`, `mute` oder `ban` |
| `author_uuid` | CHAR(36) | FK → `players.uuid`, NOT NULL | wer sie geschrieben hat |
| `text` | TEXT | NOT NULL | Text |
| `case_id` | VARCHAR(20) | FK → `cases.case_id`, leer erlaubt | zugehörige Akte |

Indizes: `idx_player_notes_at` (at), `idx_player_notes_player` (player_uuid, at).

### `places`

Benannte Orte (ergänzt). Interface: `Place`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | VARCHAR(32) | PK, NOT NULL | Kurzname, zum Beispiel `vault` |
| `name` | VARCHAR(64) | NOT NULL | Anzeigename |
| `world` | VARCHAR(64) | NOT NULL | Welt |
| `x` | DOUBLE PRECISION | NOT NULL | Bezugspunkt x |
| `y` | DOUBLE PRECISION | NOT NULL | Bezugspunkt y |
| `z` | DOUBLE PRECISION | NOT NULL | Bezugspunkt z |
| `min_x` | INTEGER | leer erlaubt | Kasten des Gebäudes, kleinstes x |
| `min_y` | INTEGER | leer erlaubt | kleinstes y |
| `min_z` | INTEGER | leer erlaubt | kleinstes z |
| `max_x` | INTEGER | leer erlaubt | größtes x |
| `max_y` | INTEGER | leer erlaubt | größtes y |
| `max_z` | INTEGER | leer erlaubt | größtes z |
| `underground` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | liegt unter der Erde |
| `description` | TEXT | NOT NULL, Vorgabe `''` | Beschreibung |
| `created_at` | BIGINT | NOT NULL | angelegt |

### `position_blocks`

Bewegungsspur, ein Block je Spieler und Minute. Interface: `MovementTrack`, `Waypoint`, `ReplayWaypoint`. Aufbewahrung: `retention.movement-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `player_uuid` | CHAR(36) | PK (zusammengesetzt), FK → `players.uuid`, NOT NULL | Person |
| `minute_at` | BIGINT | PK (zusammengesetzt), NOT NULL | Beginn der Minute |
| `world` | VARCHAR(64) | NOT NULL | Welt |
| `interval_ms` | INTEGER | NOT NULL | Messabstand (`replay.sample-interval-ms`) |
| `sample_count` | INTEGER | NOT NULL | Anzahl der Messungen im Block |
| `payload` | BLOB | NOT NULL | Delta-kodiert: erste Messung voll (x, y, z, Blick), danach nur Änderungen mit Zeitversatz; Messungen ohne Änderung entfallen (Entscheidung 9). Ein Teleport ist markiert, damit niemand quer durch die Welt läuft |

Indizes: `idx_position_blocks_minute` (minute_at), `idx_position_blocks_world` (world, minute_at).

### `vanish_events`

Unsichtbar-Wechsel des Personals. Interface: Kennzeichen `vanished` in `Witness` und `RadarRow`. Aufbewahrung: `retention.movement-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, NOT NULL | Person |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `state` | BOOLEAN | NOT NULL | `true` unsichtbar, `false` sichtbar |

Indizes: `idx_vanish_events_at` (at), `idx_vanish_events_player` (player_uuid, at).

### `chat_messages`

Chat. Interface: `ChatLine` (Kanal `chat` und `system`), `ArchiveChatLine`. Aufbewahrung: `retention.chat-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer schreibt, leer bei Systemzeilen |
| `channel` | VARCHAR(16) | NOT NULL | `global`, `staff`, `interrogation` oder `system` |
| `text` | TEXT | NOT NULL | Text; Systemzeilen als JSON (`SystemEvent`) |
| `case_id` | VARCHAR(20) | FK → `cases.case_id`, leer erlaubt | Akte, die die Zeile belegt |

Indizes: `idx_chat_messages_at` (at), `idx_chat_messages_player` (player_uuid, at).

### `commands`

Eingegebene Befehle. Interface: Konsole und Inspect in ADMIN_TOOLS. Aufbewahrung: `retention.chat-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer ihn eingegeben hat, leer bei der Konsole |
| `command_line` | TEXT | NOT NULL | Befehl mit Argumenten |

Indizes: `idx_commands_at` (at), `idx_commands_player` (player_uuid, at).

### `voice_events`

Sprechen, nur Metadaten. Interface: `ChatLine` (Kanal `voice`). Aufbewahrung: `retention.chat-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `started_at` | BIGINT | NOT NULL | Beginn |
| `duration_ms` | INTEGER | NOT NULL | Dauer |
| `speaker_uuid` | CHAR(36) | FK → `players.uuid`, NOT NULL | wer spricht |
| `world` | VARCHAR(64) | NOT NULL | Welt |
| `x` | DOUBLE PRECISION | NOT NULL | Ort x |
| `y` | DOUBLE PRECISION | NOT NULL | Ort y |
| `z` | DOUBLE PRECISION | NOT NULL | Ort z |
| `level` | DOUBLE PRECISION | NOT NULL | mittlerer Pegel 0 bis 1, kein Ton |
| `case_id` | VARCHAR(20) | FK → `cases.case_id`, leer erlaubt | Akte, die den Beitrag belegt |

Indizes: `idx_voice_events_started` (started_at), `idx_voice_events_speaker` (speaker_uuid, started_at).

### `voice_listeners`

Wer in Hörweite war. Interface: `ChatLine.voice.listeners`. Aufbewahrung: wie `voice_events` (wird mitgelöscht).

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `voice_event_id` | BIGINT | PK (zusammengesetzt), FK → `voice_events.id` (mitgelöscht), NOT NULL | Redebeitrag |
| `listener_uuid` | CHAR(36) | PK (zusammengesetzt), FK → `players.uuid`, NOT NULL | Zuhörer |
| `distance` | DOUBLE PRECISION | NOT NULL | Abstand in Blöcken |

Indizes: `idx_voice_listeners_listener` (listener_uuid).

### `item_events`

Lebenslauf von Items und Chargen. Interface: `ItemEvent`. Aufbewahrung: markierte Items dauerhaft, Chargen `retention.block-log-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `dna_id` | VARCHAR(24) | FK → `items.dna_id`, leer erlaubt | Item, leer bei Chargen |
| `batch_id` | VARCHAR(40) | FK → `item_batches.batch_id`, leer erlaubt | Charge, leer bei Einzel-Items |
| `kind` | VARCHAR(16) | NOT NULL | `crafted`, `split`, `stored`, `taken`, `dropped`, `picked_up`, `destroyed`, `hopper_batch` |
| `actor_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer handelt, leer bei Hoppern und Redstone |
| `world` | VARCHAR(64) | NOT NULL | Welt |
| `x` | DOUBLE PRECISION | NOT NULL | Ort x |
| `y` | DOUBLE PRECISION | NOT NULL | Ort y |
| `z` | DOUBLE PRECISION | NOT NULL | Ort z |
| `quantity` | INTEGER | NOT NULL, Vorgabe `1` | Menge, 1 bei Einzel-Items |
| `container_ref` | VARCHAR(96) | leer erlaubt | Behälter als `welt:x,y,z` |
| `slot_from` | VARCHAR(32) | leer erlaubt | Ausgangsslot, zum Beispiel `Truhen-Slot 12` |
| `slot_to` | VARCHAR(32) | leer erlaubt | Zielslot, zum Beispiel `Hotbar-Slot 4` |
| `entity_id` | INTEGER | leer erlaubt | Entity-Nummer, solange das Item am Boden liegt |
| `ping_ms` | INTEGER | leer erlaubt | Ping der handelnden Person |
| `gamemode` | VARCHAR(10) | leer erlaubt | Spielmodus der handelnden Person |
| `yaw` | DOUBLE PRECISION | leer erlaubt | Blickrichtung waagrecht |
| `pitch` | DOUBLE PRECISION | leer erlaubt | Blickrichtung senkrecht |
| `case_id` | VARCHAR(20) | FK → `cases.case_id`, leer erlaubt | Akte, die das Ereignis belegt |

Indizes: `idx_item_events_at` (at), `idx_item_events_actor` (actor_uuid, at), `idx_item_events_dna` (dna_id, at), `idx_item_events_batch` (batch_id, at).

Prüfung: `CHECK (dna_id IS NOT NULL OR batch_id IS NOT NULL)`.

### `block_changes`

Block-Protokoll. Interface: `RollbackChange`, `InspectEntry`. Aufbewahrung: `retention.block-log-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer, leer bei Redstone und Explosionen |
| `world` | VARCHAR(64) | NOT NULL | Welt |
| `x` | INTEGER | NOT NULL | Block x |
| `y` | INTEGER | NOT NULL | Block y |
| `z` | INTEGER | NOT NULL | Block z |
| `action` | VARCHAR(12) | NOT NULL | `break`, `place`, `state`, `container` oder `explosion` |
| `material_before` | VARCHAR(160) | NOT NULL | Block vorher mit Zustand, zum Beispiel `redstone_lamp[lit=false]` |
| `material_after` | VARCHAR(160) | NOT NULL | Block nachher mit Zustand |
| `source` | VARCHAR(32) | NOT NULL, Vorgabe `'player'` | Auslöser: `player`, `redstone`, `explosion`, `piston` |

Indizes: `idx_block_changes_at` (at), `idx_block_changes_player` (player_uuid, at), `idx_block_changes_pos` (world, x, z, y, at).

### `container_access`

Zugriffe auf Truhen und andere Behälter. Interface: Truhen-Ereignisse in KARTE und ROLLBACK. Aufbewahrung: `retention.block-log-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer, leer bei Hoppern |
| `world` | VARCHAR(64) | NOT NULL | Welt |
| `x` | INTEGER | NOT NULL | Block x |
| `y` | INTEGER | NOT NULL | Block y |
| `z` | INTEGER | NOT NULL | Block z |
| `container_type` | VARCHAR(32) | NOT NULL | zum Beispiel `chest`, `barrel`, `shulker_box` |
| `action` | VARCHAR(8) | NOT NULL | `open`, `close`, `take` oder `put` |
| `diff` | TEXT | NOT NULL, Vorgabe `'[]'` | JSON-Liste der Änderungen je Slot |

Indizes: `idx_container_access_at` (at), `idx_container_access_player` (player_uuid, at), `idx_container_access_pos` (world, x, z, y, at).

### `inventory_snapshots`

Inventar-Momentaufnahmen. Interface: `InventorySnapshot`, `InventoryMoment`, `InvItem`. Aufbewahrung: `retention.inventory-snapshot-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, NOT NULL | Person |
| `kind` | VARCHAR(8) | NOT NULL | `interval`, `join`, `leave` oder `event` |
| `note` | VARCHAR(64) | leer erlaubt | Kurztext, zum Beispiel `nach Entnahme` |
| `contents` | TEXT | NOT NULL | JSON mit Hotbar, Inventar, Rüstung, Zweithand und Endertruhe |

Indizes: `idx_inventory_snapshots_at` (at), `idx_inventory_snapshots_player` (player_uuid, at).

### `case_witness_snapshots`

Eingefrorene Zeugenliste einer Akte. Interface: `Witness`, `RadarRow`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `case_id` | VARCHAR(20) | PK (zusammengesetzt), FK → `cases.case_id`, NOT NULL | Akte |
| `at` | BIGINT | PK (zusammengesetzt), NOT NULL | Zeitpunkt der Abfrage |
| `player_uuid` | CHAR(36) | PK (zusammengesetzt), FK → `players.uuid`, NOT NULL | Zeuge |
| `distance` | DOUBLE PRECISION | NOT NULL | 3D-Abstand in Blöcken |
| `line_of_sight` | VARCHAR(5) | NOT NULL | `clear`, `wall` oder `earth` |
| `in_voice_range` | BOOLEAN | NOT NULL | in Hörweite (nur Anzeige) |
| `muted` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | außerhalb des Höhenfensters, zählt nicht als Zeuge |
| `sneaking` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | schlich |
| `vanished` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | war unsichtbar |
| `status` | VARCHAR(32) | NOT NULL | Kurztext wie `ZEUGE` |

Indizes: `idx_case_witness_snapshots_at` (at), `idx_case_witness_snapshots_player` (player_uuid, at).

### `lockdowns`

Lockdown-Vorgänge. Interface: `LockdownRecord`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `started_at` | BIGINT | NOT NULL | Beginn |
| `ended_at` | BIGINT | leer erlaubt | Ende, leer solange er läuft |
| `target_uuid` | CHAR(36) | FK → `players.uuid`, NOT NULL | betroffene Person |
| `mode` | VARCHAR(16) | NOT NULL | `freeze` oder `interrogation` |
| `started_by` | CHAR(36) | FK → `players.uuid`, NOT NULL | wer ihn ausgelöst hat |
| `reason` | TEXT | NOT NULL | Begründung |
| `case_id` | VARCHAR(20) | FK → `cases.case_id`, NOT NULL | Lockdown-Akte (`LCK`) |
| `world` | VARCHAR(64) | NOT NULL | Welt beim Zugriff |
| `x` | DOUBLE PRECISION | NOT NULL | Ort beim Zugriff x |
| `y` | DOUBLE PRECISION | NOT NULL | y |
| `z` | DOUBLE PRECISION | NOT NULL | z |
| `moved_at` | BIGINT | leer erlaubt | Zeitpunkt der Verlegung in den Verhörraum |
| `combat_left_at` | BIGINT | leer erlaubt | Verlassen während des Lockdowns |
| `combat_rejoined_at` | BIGINT | leer erlaubt | Wiederkehr |
| `inventory_locked` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | Inventar gesperrt |
| `npc_clone` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | NPC-Doppelgänger war aktiv |

Indizes: `idx_lockdowns_started` (started_at), `idx_lockdowns_target` (target_uuid, started_at).

### `alarms`

Alarme (ergänzt). Interface: `Alarm`. Aufbewahrung: dauerhaft.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `channel` | VARCHAR(16) | NOT NULL | `item-alarm`, `redstone-falle`, `lockdown`, `combat-log`, `sicherheit` oder `system` |
| `level` | VARCHAR(8) | NOT NULL | `critical`, `warning`, `notice` oder `info` |
| `title` | VARCHAR(160) | NOT NULL | Titel |
| `fields` | TEXT | NOT NULL, Vorgabe `'[]'` | JSON-Liste aus Beschriftung und Wert |
| `player_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | betroffene Person |
| `case_id` | VARCHAR(20) | FK → `cases.case_id`, leer erlaubt | Akte hinter „Akte öffnen“ |
| `has_replay` | BOOLEAN | NOT NULL, Vorgabe `FALSE` | Replay wird angeboten |
| `read_at` | BIGINT | leer erlaubt | gelesen am |
| `read_by` | CHAR(36) | FK → `players.uuid`, leer erlaubt | gelesen von |

Indizes: `idx_alarms_at` (at), `idx_alarms_player` (player_uuid, at).

### `staff_accounts`

Zugänge des Personals. Interface: nur Plugin. Aufbewahrung: dauerhaft.

(Opus 5.6) `V004__web.sql` legt die Tabelle neu an: Der erste Faktor ist der Link, den nur das eigene
Minecraft-Konto im Spiel bekommt, der zweite die PIN. `totp_secret_encrypted` darf deshalb leer sein
und bleibt vorerst unbenutzt.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `uuid` | CHAR(36) | PK, FK → `players.uuid`, NOT NULL | Person |
| `role` | VARCHAR(16) | NOT NULL | Rolle im Werkzeug, zum Beispiel `admin` |
| `totp_secret_encrypted` | BLOB | leer erlaubt | TOTP-Geheimnis, verschlüsselt (unbenutzt) |
| `pin_hash` | VARCHAR(160) | NOT NULL | PIN, gehasht mit eigenem Salz |
| `failed_attempts` | INTEGER | NOT NULL, Vorgabe `0` | Fehlversuche seit der letzten Anmeldung |
| `locked_until_at` | BIGINT | leer erlaubt | Sperre bis (`security.pin-lock-seconds`) |
| `created_at` | BIGINT | NOT NULL | angelegt |
| `last_login_at` | BIGINT | leer erlaubt | letzte Anmeldung |

### `audit_log`

Wer hat was im Werkzeug getan. Interface: `AuditEntry`. Aufbewahrung: dauerhaft, nur anhängen.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `actor_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer, leer beim System |
| `action` | VARCHAR(64) | NOT NULL | Aktion, zum Beispiel `archive.open` |
| `target` | VARCHAR(160) | leer erlaubt | Ziel, zum Beispiel eine Akte |
| `ok` | BOOLEAN | NOT NULL | erlaubt und ausgeführt |
| `ip_hash` | CHAR(64) | leer erlaubt | Hash der IP-Adresse, leer bei Aktionen im Spiel |

Indizes: `idx_audit_log_at` (at), `idx_audit_log_actor` (actor_uuid, at).

## Sparsame Ablage (V002)

(Opus 5.6) Das Block- und das Behälter-Protokoll sind die größten Tabellen. `V002__compact_log.sql`
speichert dort Nummern statt Texte; gemessen sind es rund 110 Byte je Block samt Indizes. Die
Tabellen `block_changes` und `container_access` von oben gibt es weiter mit denselben Spalten, aber
als Sichten auf `block_log` und `container_log`. `container_access.action` kennt zusätzlich `spill`
für Items, die aus einem zerstörten Behälter fielen. `inventory_snapshots` bekommt die Spalte `data`
mit den vollständigen Items, `contents` bleibt die lesbare Liste. `position_blocks.minute_at` ist die
Zeit der ersten Messung im Block; ein Block endet spätestens mit der Minute.

### `meta`

Kleine Merkwerte des Plugins.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `name` | VARCHAR(32) | PK, NOT NULL | zum Beispiel `last_alive`, `last_cleanup` |
| `value` | TEXT | NOT NULL | Wert als Text |

### `log_words`

Wörterbuch für Welten, Blockzustände, Auslöser, Behälter und Wesen.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | Nummer |
| `word` | TEXT | eindeutig, NOT NULL | Text, zum Beispiel `oak_log[axis=y]` |

### `log_actors`

Nummern für Personen.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | Nummer |
| `uuid` | CHAR(36) | FK → `players.uuid`, eindeutig, NOT NULL | Person |

### `log_items`

Items mit allem, was sie tragen, jede Art einmal. Auch Truheninhalte und Schildtexte abgebauter Blöcke. Aufbewahrung: solange ein Protokoll darauf zeigt.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | Nummer |
| `material` | VARCHAR(64) | NOT NULL | Material, zum Beispiel `diamond_sword` |
| `hash` | BLOB | eindeutig, NOT NULL | SHA-256 von `data`, damit jede Art nur einmal vorkommt |
| `data` | BLOB | NOT NULL | das ganze Item mit Menge 1 im Format von Paper |

### `block_log`

Block-Protokoll, sichtbar als `block_changes`. Aufbewahrung: `retention.block-log-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `actor_id` | INTEGER | FK → `log_actors.id`, leer erlaubt | Person, leer wenn unbekannt |
| `world_id` | INTEGER | FK → `log_words.id`, NOT NULL | Welt |
| `x` | INTEGER | NOT NULL | Block x |
| `y` | INTEGER | NOT NULL | Block y |
| `z` | INTEGER | NOT NULL | Block z |
| `action` | INTEGER | NOT NULL | 1 abgebaut, 2 gesetzt, 3 verändert, 4 gesprengt |
| `before_id` | INTEGER | FK → `log_words.id`, NOT NULL | Block vorher mit Zustand |
| `after_id` | INTEGER | FK → `log_words.id`, NOT NULL | Block nachher mit Zustand |
| `source_id` | INTEGER | FK → `log_words.id`, NOT NULL | Auslöser: `player`, `tnt`, `fire`, `lava`, `creeper` … |
| `before_item` | INTEGER | FK → `log_items.id`, leer erlaubt | Inhalt, Schildtext oder Muster vorher |
| `after_item` | INTEGER | FK → `log_items.id`, leer erlaubt | dasselbe nachher |
| `undone` | INTEGER | NOT NULL, Vorgabe `0` | Nummer des Zurücksetzens (`rollbacks.id`), 0 solange die Zeile gilt |

### `container_log`

Behälter-Protokoll, eine Zeile je Item-Art, sichtbar als `container_access`. Aufbewahrung: `retention.block-log-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `actor_id` | INTEGER | FK → `log_actors.id`, leer erlaubt | Person, leer wenn unbekannt |
| `world_id` | INTEGER | FK → `log_words.id`, NOT NULL | Welt |
| `x` | INTEGER | NOT NULL | Block x |
| `y` | INTEGER | NOT NULL | Block y |
| `z` | INTEGER | NOT NULL | Block z |
| `type_id` | INTEGER | FK → `log_words.id`, NOT NULL | Art des Behälters oder Wesens |
| `action` | INTEGER | NOT NULL | 1 geöffnet, 2 genommen, 3 hineingelegt, 4 herausgefallen |
| `slot` | INTEGER | leer erlaubt | Platz im Behälter, leer beim Öffnen |
| `item_id` | INTEGER | FK → `log_items.id`, leer erlaubt | Item, leer wenn keines beteiligt ist |
| `amount` | INTEGER | NOT NULL, Vorgabe `0` | Menge |
| `source_id` | INTEGER | FK → `log_words.id`, NOT NULL | Auslöser: `player`, `tnt`, `fire`, `lava`, `creeper` … |
| `undone` | INTEGER | NOT NULL, Vorgabe `0` | Nummer des Zurücksetzens (`rollbacks.id`), 0 solange die Zeile gilt |

### `entity_log`

Tiere, Dorfbewohner, Rahmen, Rüstungsständer, Fahrzeuge und getötete Spieler. Monster ohne Namen fehlen. Aufbewahrung: `retention.block-log-days`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | fortlaufende Nummer |
| `at` | BIGINT | NOT NULL | Zeitpunkt |
| `actor_id` | INTEGER | FK → `log_actors.id`, leer erlaubt | Person, leer wenn unbekannt |
| `world_id` | INTEGER | FK → `log_words.id`, NOT NULL | Welt |
| `x` | INTEGER | NOT NULL | Block x |
| `y` | INTEGER | NOT NULL | Block y |
| `z` | INTEGER | NOT NULL | Block z |
| `action` | INTEGER | NOT NULL | 1 getötet, 2 aufgestellt, 3 zerstört, 4 Item genommen, 5 Item gegeben, 6 gedreht |
| `type_id` | INTEGER | FK → `log_words.id`, NOT NULL | Art des Behälters oder Wesens |
| `name` | VARCHAR(128) | leer erlaubt | Name des Wesens oder der getöteten Person |
| `item_id` | INTEGER | FK → `log_items.id`, leer erlaubt | Item, leer wenn keines beteiligt ist |
| `source_id` | INTEGER | FK → `log_words.id`, NOT NULL | Auslöser: `player`, `tnt`, `fire`, `lava`, `creeper` … |
| `data` | BLOB | leer erlaubt | Abbild des Wesens, gepackt, zum Wiederherstellen |
| `undone` | INTEGER | NOT NULL, Vorgabe `0` | Nummer des Zurücksetzens (`rollbacks.id`), 0 solange die Zeile gilt |

## Zurücksetzen (V003)

(Opus 5.6) `V003__rollback.sql` ergänzt, was `/vl rollback` und `/vl undo` brauchen: Die Spalte
`undone` in `block_log`, `container_log` und `entity_log` enthält die Nummer des Zurücksetzens, das
die Zeile erledigt hat. `container_log.undone_amount` hält fest, wie viele Items wirklich bewegt
wurden, denn manchmal ist ein Teil schon weg. `entity_log.entity_uuid` ist die Kennung des Wesens,
damit sich ein aufgehängter Rahmen wieder abnehmen lässt; ein zurückgeholtes Wesen bekommt eine neue.

### `rollbacks`

Eine Zeile je Zurücksetzen. Nach einem Absturz mittendrin stehen die Zahlen auf 0, `/vl undo` findet
es trotzdem über `undone`.

| Spalte | Typ | Schlüssel und Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, NOT NULL | Beginn in Millisekunden, zugleich die Nummer |
| `actor_uuid` | CHAR(36) | FK → `players.uuid`, leer erlaubt | wer, leer für die Konsole |
| `query` | VARCHAR(240) | NOT NULL | der Befehl, wie er eingetippt wurde |
| `blocks` | INTEGER | NOT NULL | geänderte Blöcke |
| `items` | INTEGER | NOT NULL | bewegte Items |
| `entities` | INTEGER | NOT NULL | zurückgeholte oder entfernte Wesen |
| `reverted` | INTEGER | NOT NULL, Vorgabe `0` | 1, wenn es mit `/vl undo` zurückgenommen wurde |

## Aufbewahrung und Löschreihenfolge

Der nächtliche `RetentionJob` (Entscheidung 8) löscht nach den Fristen aus `retention.*` in
dieser Reihenfolge, damit kein Fremdschlüssel ins Leere zeigt:

1. `voice_events` nach `chat-days` (die Zuhörer in `voice_listeners` gehen mit), dann
   `chat_messages` und `commands` nach `chat-days`.
2. `position_blocks` und `vanish_events` nach `movement-days`.
3. `inventory_snapshots` nach `inventory-snapshot-days`.
4. `block_log`, `container_log` und `entity_log` nach `block-log-days`, danach die `item_events` von
   Chargen (`batch_id` gesetzt, `dna_id` leer) und zuletzt `item_batches` ohne verbleibende
   Ereignisse und ohne abgeteilte Chargen.
5. Nie gelöscht: `players`, `items` und ihre `item_events`, `cases`, `case_entries`,
   `case_witness_snapshots`, `lockdowns`, `player_notes`, `places`, `alarms`,
   `staff_accounts`, `audit_log`. Zeilen, auf die eine Akte zeigt (Spalte `case_id`), bleiben
   auch nach Ablauf ihrer Frist, weil Akten für immer bleiben (`retention.case-files`).
6. Backups (`backups-keep`, `backups-max-age-days`) liegen außerhalb der Datenbank.

Bitten von Personen um Löschung sind kein Teil des nächtlichen Laufs. Wie sie umgesetzt werden,
steht in `ARCHITEKTUR.md` unter „Datenschutz vor dem Echtbetrieb“.

## Zuordnung zu `types.ts`

Jede Schnittstelle aus `web/src/data/types.ts` mit ihrer Tabelle oder ihrer Ableitung. „Live“
heißt: Das Plugin liest den Wert beim Abruf aus dem laufenden Server und speichert ihn nicht.
„Außerhalb“ heißt: Die Daten gehören nicht dem Plugin.

| Interface | Tabelle oder Ableitung |
| --- | --- |
| `Player` | `players`; `playtimeHours` als Summe aus `sessions`, `banned` und `warned` aus `player_notes`, `caseRole` aus der Akte, `skin` und `colorIndex` nur Oberfläche |
| `SkinSpec` | nicht gespeichert: Die Oberfläche erzeugt Platzhalter-Skins aus der UUID (keine Mojang-Daten) |
| `Session` | `sessions`; `lastPosition` aus dem letzten Block in `position_blocks` |
| `PresenceRow`, `PresenceResult` | Abfrage auf `sessions` und `players` für einen Zeitraum |
| `PresenceBand`, `PresenceDay` | Abfrage auf `sessions`, nach Person und Tag gruppiert |
| `OnlinePlayer` | live (Spielmodus, Welt, Position, Ping) plus offene Zeile in `sessions` |
| `CaseFile` | `cases`; `hasReplay`, wenn für `event_at` Blöcke in `position_blocks` vorhanden sind |
| `ItemRecord` | `items`; `caseId` über `cases.dna_id` |
| `ItemHit` | Abfrage auf `items` und `item_batches` mit dem letzten `item_events`-Eintrag |
| `ItemEvent` | `item_events`; `actorName` aus `players`, `place` aus `places`, `look.label` aus `yaw` und `pitch` berechnet |
| `Witness` | `case_witness_snapshots`, sonst live aus `position_blocks` berechnet (Entscheidung 4) |
| `SideEvent` | Abfrage auf `block_changes`, `container_access` und `chat_messages` rund um ein Ereignis |
| `ItemFile` | zusammengesetzt aus `items`, `item_events`, `chat_messages`, `case_witness_snapshots`, `item_batches`, `position_blocks`, `places` |
| `ItemEventFile` | zusammengesetzt aus `item_events`, `items`, `players`, `case_witness_snapshots` |
| `ItemQuery` | Suchparameter, nicht gespeichert |
| `BatchNode` | `item_batches` über `parent_batch_id` als Baum |
| `ChatLine` | `chat_messages` und `voice_events` (mit `voice_listeners`) als ein Strom |
| `SystemEvent` | `chat_messages` mit Kanal `system`, Inhalt als JSON in `text` |
| `ChatFilter` | Suchparameter, nicht gespeichert |
| `LockdownRecord` | `lockdowns`; `interrogation` und `protocol` als `case_entries` der Lockdown-Akte (Arten `interrogation` und `protocol`), `interrogationRoom` aus `lockdown.interrogation-room` |
| `Place` | `places` |
| `Waypoint`, `MovementTrack` | aus `position_blocks` entpackt, `behaviour` als Text aus `case_entries` (Art `timeline`) |
| `ConsoleTemplate` | nur Mock: Die echte Konsole kommt live vom Server |
| `WorldInfo`, `ServerInfo` | live vom Server über die API |
| `MetricPoint` | live vom Server über die API, nicht gespeichert |
| `FileNode`, `NbtNode` | außerhalb: Dateien des Servers, über das Server-Panel |
| `Backup`, `Schedule` | außerhalb: Server-Panel; nur die Grenzen `retention.backups-*` stehen in der `config.yml` |
| `DossierSession` | `sessions` |
| `DossierNote` | `player_notes` |
| `DossierStats` | gezählt aus `sessions`, `block_changes`, `chat_messages`, `container_access`; Tode live aus der Statistik des Servers |
| `PlayerDossier` | zusammengesetzt aus `players`, `sessions`, `player_notes`, `cases`, `position_blocks`; `ip` wird nie angezeigt, nur `sessions.ip_hash` gespeichert |
| `InvItem` | Eintrag im JSON von `inventory_snapshots.contents`; `dnaId` und `batchId` verweisen auf `items` und `item_batches` |
| `InventoryMoment`, `InventorySnapshot` | `inventory_snapshots`; Art `live` kommt live vom Server |
| `MapMarker` | Abfrage auf `item_events`, `block_changes`, `lockdowns`, `container_access`, `alarms` |
| `MapData` | zusammengesetzt aus `places`, `position_blocks` und den Markern |
| `RollbackQuery` | Suchparameter, nicht gespeichert |
| `RollbackChange`, `RollbackPreview` | `block_changes` |
| `AuditEntry` | `audit_log` |
| `InspectEntry` | `block_changes` für einen Block |
| `Alarm` | `alarms` |
| `ForumSection`, `ForumPost`, `ForumTopic`, `ForumMember`, `ForumData` | außerhalb: eigene Forum-Software mit eigener Datenbank; Akten-Verweise über `cases.case_id` |
| `TimelineNode` | `case_entries` (Art `timeline`) |
| `CaseLink` | `case_entries` (Art `link`) |
| `PlanMark` | `places` und `item_events` einer Akte |
| `ArchiveChatLine` | `chat_messages` und `voice_events` einer Akte (Spalte `case_id`) |
| `RadarRow` | `case_witness_snapshots`; `bearing` aus den Positionen berechnet |
| `PageSpec` | Seiten einer Akte, zusammengesetzt aus `cases`, `case_entries`, `case_witness_snapshots`, `items`, `item_events` |
| `ArchiveFile` | `cases` (Schublade aus `kind` und Jahr) mit den Seiten aus `PageSpec` |
| `ReplayWaypoint`, `ReplayFigure` | aus `position_blocks`, `players` und `vanish_events` |
| `ReplayEvent` | Abfrage auf `item_events`, `block_changes`, `chat_messages`, `voice_events`, `lockdowns` |
| `DirectorCue` | nur Oberfläche: Kamera-Vorschlag, aus den Ereignissen berechnet |
| `ReplayItemPhase` | aus `item_events` des Items |
| `ReplayData` | Ergebnis von `ReplayExporter` (Paket `replay/`) |

Die Wertelisten aus `types.ts` (`PlayerRole`, `CaseKind`, `CaseStatus`, `ItemState`,
`ItemEventKind`, `ChatChannel`, `LockdownMode`, `LeaveReason`, `NoteKind`, `RollbackAction`,
`AlarmLevel`, `AlarmChannel`) sind die `CHECK`-Listen der jeweiligen Spalten. Zwei weichen
bewusst ab: `ChatChannel` `chat` heißt in der Datenbank `global` (es gibt dort auch `staff` und
`interrogation`), Sprache steht in eigener Tabelle; `ItemEventKind` hat zusätzlich
`hopper_batch` (Entscheidung 7).
