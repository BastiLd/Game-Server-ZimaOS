# VaultLog – Architektur und Entscheidungen

(Opus 5.5) VaultLog ist das geplante Server-Plugin hinter VAULT-OS 95. Es soll auf dem
Minecraft-Server EICHENHAIN mitschreiben, was mit Items, Spielern und Blöcken passiert, damit das
Personal Vorfälle später als Akte, Zeugenliste und Replay nachvollziehen kann. In dieser Runde
gibt es nur das Skelett im Ordner `plugin/` und die Web-Oberfläche mit Beispieldaten. (Opus 5.6:
Seit dem 25.12.2026 zeichnet das Plugin wirklich auf, siehe „Stand der Umsetzung“.) Dieses
Dokument hält fest, was bei der Planung entschieden wurde, warum, und was daraus für die
Einstellungen (`config.yml`, siehe PLAN 9.20) und das Datenbankschema (`DB-SCHEMA.md`) folgt.

## Begriffe

- **Plugin**: eine Erweiterung, die der Minecraft-Server (hier Paper) beim Start lädt.
- **Haupt-Thread**: der eine Ablauf, in dem der Server 20-mal pro Sekunde die Welt berechnet.
  Alles, was ihn aufhält, spüren alle Spieler als Ruckeln.
- **Chunk**: ein Weltausschnitt von 16 × 16 Blöcken Grundfläche. Admins denken in Chunks, darum
  stellt man das Radar in Chunks ein.
- **Item-DNA**: eine unsichtbare Kennung im Item, zum Beispiel `#DNA-88492`, mit der sich ein
  einzelnes Werkzeug über Truhen und Spieler hinweg verfolgen lässt.
- **Charge**: eine Menge gleicher, stapelbarer Items (zum Beispiel 64 Diamanten), die gemeinsam
  verfolgt wird, zum Beispiel `#BATCH-4410-QTY64`.
- **Hopper**: ein Trichterblock, der Items automatisch weiterreicht, oft viele pro Sekunde.

## Entscheidungen

Die Einträge 9, 10, 12 und 13 waren als Empfehlung markiert. Alle vier sind übernommen; der
Grund steht jeweils dabei. Die übrigen gelten fest.

### 1. Lazy Tagging

- **Entscheidung**: Ein Item bekommt seine DNA erst bei der ersten Interaktion: aufheben,
  ablegen, in einen Behälter legen, handeln.
- **Warum**: Auf einem Server liegen Millionen Items unberührt herum. Interessant sind nur die,
  die sich bewegen. Alles sofort zu markieren kostet Rechenzeit und füllt die Datenbank mit
  Zeilen, die nie jemand abfragt.
- **Folge**: Die Herkunft vor der ersten Markierung kann unbekannt sein, und das ist ein gültiger
  Zustand. `items.tagged_at` liegt dann nach dem Zeitpunkt der Herstellung, `items.created_at`
  bleibt leer.
- **Config**: `dna.enabled`, `dna.tag-non-stackables`, `dna.lazy-tagging`.
- **Tabellen**: `items`, `item_events`.

### 2. Chargen statt Einzel-IDs für stapelbare Items

- **Entscheidung**: Stapelbare Items bekommen keine Einzelkennung, sondern werden als Charge mit
  Menge geführt (`#BATCH-NNNN-QTYnn`). Wird ein Stapel geteilt, entsteht eine Tochter-Charge.
- **Warum**: Stapel verschmelzen und teilen sich ständig. Eine Kennung pro Diamant ließe sich
  nicht halten, sobald zwei Stapel zusammenfallen.
- **Folge**: Der Nachweis ist mengenbasiert, nicht stückgenau: „10 Diamanten aus Charge 4410“,
  nicht „dieser eine Diamant“.
- **Config**: `dna.batch-stackables`.
- **Tabellen**: `item_batches` (mit `parent_batch_id` für den Stammbaum), `item_events.quantity`.

### 3. Block-Protokoll plus Backups statt Schnappschuss je Ereignis

- **Entscheidung**: Jede Blockänderung wird als Zeile mit Vorher und Nachher gespeichert. Zum
  Zurückrollen größerer Schäden dienen zusätzlich regelmäßige Backups.
- **Warum**: Ein Abbild der Umgebung bei jeder Änderung wäre riesig. Die Änderungsliste reicht,
  um gezielt zurückzurollen, und für den Rest gibt es die Backups.
- **Folge**: ROLLBACK.exe arbeitet auf der Änderungsliste; was älter als die Frist ist, geht nur
  noch über ein Backup.
- **Config**: `retention.block-log-days`, `retention.backups-keep`,
  `retention.backups-max-age-days`.
- **Tabellen**: `block_changes` (`material_before`, `material_after`), `container_access`.

### 4. Zeugen werden berechnet, nicht gespeichert

- **Entscheidung**: Wer Zeuge war, wird bei der Abfrage aus den gespeicherten Positionen
  ausgerechnet. Erst beim Anlegen einer Akte wird das Ergebnis eingefroren.
- **Warum**: Die Positionen sind die Wahrheit. Eine gespeicherte Zeugenliste wäre falsch, sobald
  jemand die Radarwerte ändert.
- **Folge**: Änderungen an `radar.*` wirken rückwirkend auf alle Abfragen, aber nicht auf
  bestehende Akten.
- **Config**: `radar.*`.
- **Tabellen**: `position_blocks`, `vanish_events`, `case_witness_snapshots`.

### 5. Radar-Geometrie

- **Entscheidung**: Ein Zeuge steht waagrecht höchstens `radar.horizontal-chunks` × 16 Blöcke
  entfernt (Standard 8, also 128 Blöcke) und senkrecht im Fenster von
  `radar.vertical-chunks` × 16 Blöcken nach oben und unten (Standard 2, also 32 Blöcke). Die
  Entfernung ist der echte Abstand im Raum (3D).
- **Warum**: Ein Zeuge muss nah genug sein und darf nicht in einem ganz anderen Stockwerk oder
  tief unter der Erde stehen. Chunks sind für Admins eine vertraute Einheit.
- **Folge**: Wer außerhalb des Höhenfensters steht, erscheint gedämpft in der Liste und zählt
  nicht als Zeuge. Die Hörweite von 48 Blöcken dient nur der Anzeige („IN HÖRWEITE“).
- **Config**: `radar.horizontal-chunks`, `radar.vertical-chunks`, `radar.include-staff`,
  `radar.mark-vanished`, `replay.voice-range-blocks`.
- **Tabellen**: `case_witness_snapshots` (`distance`, `muted`, `in_voice_range`).

### 6. Stimme nur als Metadaten

- **Entscheidung**: Vom Sprach-Chat wird nur festgehalten, wer wann wie lange gesprochen hat und
  wer in Hörweite war. Es gibt keine Tonaufnahmen.
- **Warum**: Tonaufnahmen von Gesprächen sind in Österreich und der EU rechtlich heikel, und für
  die Aufklärung reichen die Metadaten. Weniger Daten heißt auch weniger Risiko.
- **Folge**: `voice.record-audio` ist gesperrt und bleibt `false`. Das Schema hat keine Spalte,
  in der Ton liegen könnte.
- **Config**: `voice.log-metadata`, `voice.record-audio` (gesperrt).
- **Tabellen**: `voice_events`, `voice_listeners`.

### 7. Hopper-Verkehr wird gebündelt

- **Entscheidung**: Bewegungen durch Hopper werden je Zeitfenster zu einem Ereignis mit Menge
  zusammengefasst.
- **Warum**: Item-Farmen schieben pausenlos Items durch Hopper. Eine Zeile pro Bewegung würde
  das Protokoll fluten.
- **Folge**: Im Lebenslauf eines Items steht „5 Sekunden, 37 Stück durch Hopper“ statt 37
  Einzelzeilen.
- **Config**: `dna.hopper-aggregate-seconds` (Standard 5).
- **Tabellen**: `item_events` mit der Art `hopper_batch`.

### 8. Aufbewahrung mit nächtlichem Löschauftrag

- **Entscheidung**: Ein nächtlicher Auftrag (`RetentionJob`) löscht Protokolle, deren Frist
  abgelaufen ist. Akten bleiben für immer.
- **Warum**: So wenig und so kurz speichern wie nötig, aus Gründen des Datenschutzes und des
  Speicherplatzes.
- **Folge**: Alle Zeitspalten sind indexiert, damit das Löschen schnell geht. Zeilen, auf die
  eine Akte zeigt, bleiben stehen. Die Reihenfolge steht in `DB-SCHEMA.md`.
- **Config**: `retention.*`, `retention.case-files` (gesperrt).
- **Tabellen**: alle Protokolltabellen.

### 9. Bewegungen als komprimierte Minutenblöcke (Empfehlung, übernommen)

- **Entscheidung**: Bewegungen werden je Spieler und Minute als ein Block gespeichert, in dem
  nur die Änderungen stehen (Delta-Kodierung). Messungen ohne Änderung von Position und Blick
  entfallen.
- **Warum**: Bei einer Messung alle 250 ms und im Mittel 10 Spielern sind das 40 Messungen pro
  Sekunde, rund 3,5 Millionen Zeilen am Tag und gut 100 Millionen in 30 Tagen. Ein Block pro
  Minute macht daraus 14.400 Zeilen am Tag. Übernommen, weil Radar und Replay ohnehin ganze
  Zeitabschnitte lesen und nie eine einzelne Messung.
- **Folge**: Radar und Replay entpacken die Blöcke im Speicher.
- **Config**: `replay.sample-interval-ms`, `logging.movement`, `retention.movement-days`.
- **Tabellen**: `position_blocks`.

### 10. Nie im Haupt-Thread auf die Datenbank (Empfehlung, übernommen)

- **Entscheidung**: Ereignisse gehen in eine Warteschlange. Ein eigener Schreib-Thread speichert
  sie gebündelt.
- **Warum**: Wartet der Haupt-Thread auf die Datenbank, ruckelt der ganze Server. Übernommen,
  weil SQLite beim Schreiben die Datei kurz sperrt und das sonst direkt im Spiel zu spüren wäre.
- **Folge**: Beim Ausschalten wird die Warteschlange noch geleert. Die Oberfläche kann die Länge
  der Warteschlange anzeigen (TASK-MANAGER).
- **Config**: keine eigenen Schlüssel; betrifft alle `logging.*`-Schalter.
- **Tabellen**: alle; Klassen `LogWriter` und `Database`.

### 11. Sicherheit

- **Entscheidung**: Zwei-Faktor-Anmeldung und Audit-Log sind fest an. Kritische Aktionen
  (Lockdown, Rollback, Einstellungen) brauchen zusätzlich eine Bestätigung im Spiel. Geheimnisse
  stehen nur gehasht oder verschlüsselt in der Datenbank, IP-Adressen nur als Hash.
- **Warum**: Das Werkzeug zeigt sensible Daten. Wer es kapert, könnte Spielern zusehen oder
  Protokolle fälschen.
- **Folge**: Das Audit-Log wird nur ergänzt, nie geändert. Die PIN sperrt nach zu vielen
  Fehlversuchen. (Opus 5.6) Die zwei Faktoren sind das eigene Minecraft-Konto (der Link aus
  `/vl web` geht nur an die Person im Spiel, gilt 5 Minuten und einmal) und die PIN.
- **Config**: `security.two-factor` (gesperrt), `security.audit-log` (gesperrt),
  `security.ingame-confirmation`, `security.pin-length`, `security.pin-max-attempts`,
  `security.pin-lock-seconds`, `security.session-timeout-minutes`.
- **Tabellen**: `staff_accounts`, `audit_log`, `sessions.ip_hash`.

### 12. Das Dashboard spricht nur mit der API des Plugins (Empfehlung, übernommen)

- **Entscheidung**: Die Web-Oberfläche greift nie direkt auf die Datenbank zu, sondern nur auf
  eine API, die das Plugin bereitstellt.
- **Warum**: So gibt es genau eine Stelle, die Rechte prüft und ins Audit-Log schreibt.
  Übernommen, weil die Oberfläche schon heute alle Daten über eine Schnittstelle
  (`DataProvider`) holt und sich so ohne Umbau anschließen lässt.
- **Folge**: Im Plugin entsteht `ApiServer`, in der Web-App ein `ApiProvider`, der den
  `MockProvider` ersetzt. Die API ist nur lokal oder hinter TLS erreichbar.
- **Config**: `web.yml` neben der `config.yml`: `enabled`, `address`, `port`, `game-port`,
  `public-url`. (Opus 5.6)
  Eine eigene Datei, weil `config.yml` gleich PLAN 9.20 bleibt.
- **Tabellen**: keine eigenen; jede Anfrage schreibt nach `audit_log`.

### 13. Zeiten in UTC speichern, in Wien anzeigen (Empfehlung, übernommen)

- **Entscheidung**: Alle Zeiten stehen als Millisekunden seit 1970 in UTC in der Datenbank und
  werden erst bei der Anzeige in die Zeitzone Europe/Vienna umgerechnet.
- **Warum**: Beim Wechsel zwischen Sommer- und Winterzeit gibt es sonst doppelte oder fehlende
  Stunden. Übernommen, weil die Oberfläche bereits so rechnet.
- **Folge**: Alle Zeitspalten sind `BIGINT`. Replay-Zeitcodes erscheinen als `hh:mm:ss.mmm`
  (PLAN 11).
- **Config**: keine.
- **Tabellen**: alle Spalten `at` und `*_at`.

## Datenfluss

```mermaid
flowchart LR
    S["Ereignisse im Server<br/>(Haupt-Thread)"] -->|ablegen, nie warten| Q["Warteschlange<br/>LogWriter"]
    Q -->|gebündelt| W["Schreib-Thread"]
    W --> DB[("Datenbank<br/>SQLite-Datei")]
    DB --> A["API des Plugins<br/>ApiServer"]
    A -->|nur lokal oder TLS| D["Dashboard<br/>VAULT-OS 95"]
    D -->|Aktion mit PIN und Bestätigung| A
    A -->|jede Anfrage| L["audit_log"]
```

1. Im Spiel passiert etwas: jemand nimmt ein Item aus einer Truhe. Der Haupt-Thread legt nur
   einen Eintrag in die Warteschlange und macht sofort weiter.
2. Der Schreib-Thread holt die Einträge in Bündeln ab und speichert sie.
3. Das Dashboard fragt die API. Die API prüft Sitzung und Rechte, liest aus der Datenbank,
   schreibt ins Audit-Log und antwortet.
4. Kritische Aktionen aus dem Dashboard (zum Beispiel ein Lockdown) laufen denselben Weg
   zurück und brauchen PIN und Bestätigung im Spiel.

## Fenster, Paket, Tabellen

Eine Zeile je Eintrag in `web/src/apps/registry.ts`. „Nur Oberfläche“ heißt: Das Fenster
braucht keine Daten aus dem Plugin.

| Fenster | Paket | Tabellen |
| --- | --- | --- |
| ARCHIV_2026.exe (`archive`) | `cases/`, `radar/` | `cases`, `case_entries`, `case_witness_snapshots`, `items` |
| DNA_SUCHE.exe (`dna`) | `dna/` | `items`, `item_batches`, `item_events`, `case_witness_snapshots` |
| ONLINE_TRACKER.exe (`tracker`) | `log/`, `radar/` | `sessions`, `players`, `position_blocks` |
| LOCKDOWN.exe (`lockdown`) | `lockdown/` | `lockdowns`, `case_entries`, `chat_messages` |
| CHAT_INTERCEPT.log (`chat`) | `log/`, `voice/` | `chat_messages`, `voice_events`, `voice_listeners` |
| REPLAY.exe (`replay`) | `replay/`, `radar/`, `vanish/` | `position_blocks`, `vanish_events`, `item_events`, `block_changes`, `chat_messages`, `voice_events` |
| SPIELER.exe (`players`) | `log/`, `cases/` | `players`, `sessions`, `player_notes`, `cases` |
| KARTE.exe (`map`) | `replay/`, `dna/` | `places`, `position_blocks`, `item_events`, `container_access`, `alarms` |
| INVENTAR.exe (`inventory`) | `log/`, `dna/` | `inventory_snapshots`, `items`, `item_batches` |
| ALARME.log (`alarms`) | `dna/`, `lockdown/`, `security/` | `alarms` |
| SERVER_PANEL.exe (`panel`) | `api/` (Live-Werte), sonst Server-Panel | keine |
| ROLLBACK.exe (`rollback`) | `log/`, `rollback/` | `block_changes`, `container_access` |
| ADMIN_TOOLS.exe (`admin`) | `security/`, `vanish/`, `commands/` | `audit_log`, `staff_accounts`, `vanish_events`, `block_changes`, `commands` |
| FORUM (`forum`) | außerhalb: eigene Forum-Software | keine |
| EINSTELLUNGEN.exe (`settings`) | `config/` | keine (`config.yml`) |
| PAPIERKORB (`trash`) | nur Oberfläche | keine |
| EIGENSCHAFTEN (`properties`) | nur Oberfläche | keine |
| ÜBER VAULT-OS 95 (`about`) | nur Oberfläche | keine |
| HILFE.hlp (`help`) | nur Oberfläche | keine |
| NOTIZBLOCK (`notepad`) | nur Oberfläche | keine |
| TASK-MANAGER (`taskmgr`) | `log/` (Länge der Warteschlange) | keine |
| EDITOR (`editor`) | `config/`, sonst Server-Panel | keine |
| NBT-EDITOR (`nbt`) | außerhalb: Dateien des Servers über das Server-Panel | keine |
| TEXTUREN.exe (`textures`) | Pakete bleiben im Browser (IndexedDB); Minecraft-Versionen je Server vom Panel (`GET /api/textures/...`) | keine |

## Datenschutz vor dem Echtbetrieb

Dieser Abschnitt ist keine Rechtsberatung. Er nennt, was vor dem Einschalten mindestens erledigt
sein sollte; im Zweifel klärt das eine fachkundige Person.

- **Vorher informieren**: Spieler erfahren in den Serverregeln und beim Beitritt (Nachricht im
  Chat, Link zu den Regeln), dass Bewegungen, Chat, Befehle, Item-Bewegungen und
  Sprach-Metadaten protokolliert werden, wozu und wie lange.
- **Fristen einhalten**: Die Werte aus `retention.*` gelten, der nächtliche Löschauftrag läuft.
  Wer die Fristen verlängert, braucht einen Grund.
- **IP-Adressen nur gehasht**: In der Datenbank steht nie eine IP-Adresse, nur ihr Hash mit
  einem Salz des Servers (`sessions.ip_hash`, `audit_log.ip_hash`).
- **Keine Tonaufnahmen**: siehe Entscheidung 6.
- **Auskunft und Löschung**: Auf Wunsch bekommt eine Person ihre gespeicherten Daten als Export
  (alle Zeilen mit ihrer UUID). Eine Löschbitte wird umgesetzt, indem ihre Protokollzeilen
  gelöscht und ihr Name in `players` unkenntlich gemacht wird. Wie mit Akten umzugehen ist, in
  denen die Person vorkommt, muss vor dem Echtbetrieb geklärt sein.
- **Zugriff begrenzen**: Nur Personal mit Zwei-Faktor-Anmeldung sieht die Daten; jeder Zugriff
  steht im Audit-Log.

## Stand der Umsetzung

(Opus 5.6) Gebaut wird in fünf Etappen. Etappe 1 deckt die Punkte 1 und 2 der Liste unten ab,
Etappe 2 kam dazu, damit das Plugin auch ohne VAULT-OS nützt.

| Etappe | Inhalt | Stand |
| --- | --- | --- |
| 1 | Aufzeichnen und im Spiel nachsehen (`storage/`, `log/`, `watch/`, `commands/`, `replay/Track`) | fertig |
| 2 | Schäden nach Person, Zeit und Gebiet zurücksetzen, Inventare wiederherstellen (`rollback/`) | fertig |
| 3 | echte Daten in VAULT-OS, die Oberfläche kommt mit dem Plugin (`api/`, `security/`, in der Web-App `src/live/`) | fertig |
| 4 | Item-DNA, Zeugenradar, 3D-Replay, Akten | offen |
| 5 | Beta auf Modrinth | offen, braucht eine Lizenz |

Wie `watch/` arbeitet: Ein Ereignis sagt nur, was der Server vorhat. `BlockWatch` hält darum das
Vorher fest, liest das Nachher am Anfang des nächsten Ticks und protokolliert nur echte Änderungen.
`CauseTracker` merkt sich, wer eine Kettenreaktion begonnen hat. `ContainerWatch` vergleicht den
Inhalt vor und nach jedem Klick, so bleiben zwei Leute in derselben Truhe getrennt.

Wie `rollback/` arbeitet: `RollbackPlan` rechnet neben dem Spiel aus, welcher Zustand je Stelle vor
der ältesten passenden Änderung galt, und lässt Stellen aus, an denen später jemand anderes gebaut
hat. `RollbackService` zeigt das als Vorschau und wartet auf die Bestätigung. `RollbackTask` setzt den
Plan in Stücken von höchstens 20 ms je Tick um und meldet jedes Stück sofort als erledigt.

Wie `api/` arbeitet: `ApiServer` ist der Webserver, der in Java steckt. Er liefert die Oberfläche aus
dem Jar und unter `/api` die Daten. `Api` prüft bei jeder Anfrage Sitzung und Recht, `LogReports` liest
aus der Datenbank, `LiveView` fragt den laufenden Server, `Terrain` malt die Karte aus schon erzeugten
Chunks. `SessionGuard` vergisst eine Person, sobald sie im Spiel das Recht verliert. Die Oberfläche
liest nur: Auch ein Zurücksetzen startet hier bloß die Vorschau, ausgeführt wird es mit `/vl confirm`.

Aus der Web-App entstehen zwei Fassungen. `npm run build` baut die Vorschau mit dem Beispielfall,
`npm run build:plugin` die Oberfläche für das Plugin nach `web/out-plugin/`. Der Schalter ist
`NEXT_PUBLIC_VAULT_LIVE`; was nur zur anderen Fassung gehört, kommt gar nicht erst in die Dateien.

| Fenster im Plugin | Stand |
| --- | --- |
| Tracker, Chat, Spieler, Karte, Inventar, Server-Panel, Rollback, Admin-Tools, Einstellungen, Task-Manager | echte Daten |
| Texturen, Notizblock, Hilfe, Über, Eigenschaften | wie in der Vorschau, ohne Beispieldaten |
| Archiv, DNA-Suche, Replay, Alarme, Lockdown, Forum | sagen, was noch fehlt und was stattdessen geht |
| Papierkorb, Editor, NBT-Editor | ausgeblendet |

## Empfohlene Reihenfolge der späteren Umsetzung

1. Datenbank und Schreib-Thread (`storage/`, `log/LogWriter`), dazu `Migrations` mit
   `V001__init.sql`.
2. Protokollierung (`log/EventLog`): Beitritt und Verlassen, Chat, Befehle, Blöcke, Behälter,
   Inventare, Bewegungen.
3. Item-DNA (`dna/`): Markierung, Chargen, Hopper-Bündelung.
4. Radar und Replay (`radar/`, `replay/`, `vanish/`, `voice/`).
5. Sicherheit (`security/`): Konten, Zwei-Faktor, Sitzungen, Audit-Log.
6. Lockdown (`lockdown/`, `cases/`).
7. API und Anbindung des Dashboards (`api/`, in der Web-App ein `ApiProvider`).

## Offen

- **Voice-Chat-Lösung**: Welche Sprach-Mod oder welches Sprach-Plugin der Server nutzt, ist
  offen. Davon hängt ab, wie `VoiceMetadataLogger` an Beginn, Ende und Zuhörer kommt.
- **Datenbanksystem im Echtbetrieb**: Start mit SQLite. Ob später MariaDB oder PostgreSQL
  nötig wird, hängt von Spielerzahl und Fristen ab; das Schema ist darauf vorbereitet.
- **Hosting der API**: entschieden (Opus 5.6). Das Plugin liefert die Oberfläche selbst aus und lauscht
  von Haus aus nur auf `127.0.0.1`. Mit `game-port: true` in der `web.yml` nimmt es Browser auch am
  Port des Spiels an (`api/GamePort`): Beginnt eine Verbindung mit `GET` oder `POST`, geht sie an den
  eigenen Webserver, alles andere unverändert an Minecraft. Das ist der Weg für ZimaOS, denn das Panel
  gibt je Server nur diesen Port frei. Für das Internet gehört ein Reverse-Proxy mit TLS davor.
- **Akten und Löschbitten**: siehe Datenschutz.
- **Paper-Version**: entschieden (Opus 5.6). Gebaut wird gegen `paper-api` 1.21.4 mit Java 21, damit
  dasselbe Jar auch auf den 26er-Versionen mit Java 25 läuft. Auf echten Servern geprüft: 1.21.6,
  1.21.11, 26.1.2 und 26.3. Folia wird nicht unterstützt.
- **WorldEdit und Trichter**: Änderungen durch WorldEdit, `/fill` und `/setblock` stehen nur als
  Befehl im Protokoll, Trichter gar nicht. WorldEdit gehört zu Etappe 2, Trichter zu Etappe 4.
