# Changelog

Alle nennenswerten Aenderungen an CraftControl. Format lose angelehnt an
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionierung
nach [SemVer](https://semver.org/lang/de/).

## [Unveröffentlicht]

### Hinzugefügt
- **VaultLog 0.4.0: VAULT-OS mit echten Daten.** `/vl web` im Spiel öffnet VAULT-OS im
  Browser, direkt aus dem Plugin und ohne ZimaOS: Spieler, Chat, Karte mit Gelände und
  Wegen, Inventare, Protokoll, Auslastung und die Vorschau zum Zurücksetzen. Anmelden
  geht nur über den Link aus dem Spiel und eine PIN. Von Haus aus ist die Seite nur auf
  dem Server-Rechner erreichbar. Unter ZimaOS genügt `game-port: true` in
  `plugins/VaultLog/web.yml`, dann läuft sie über den Port des Spiels. Archiv, DNA-Suche,
  Replay und Alarme sagen, dass es dafür noch keine Daten gibt. `u:*` sucht nach allen
  Personen ohne Waldbrände und Laubfall. (Opus 5.6)
- **VaultLog 0.3.0: Schäden zurücksetzen.** `/vl rollback u:Name t:2h` zeigt erst nur
  der eigenen Person, wie es danach aussähe, und ändert nach `/vl confirm` die Welt:
  Blöcke, Truheninhalte, Schilder, Tiere, Rahmen und Bilder. Was andere später dort
  gebaut haben, bleibt stehen. `/vl undo` nimmt das letzte Zurücksetzen zurück, und
  `/vl inv Name` zeigt frühere Inventare und gibt sie zurück. (Opus 5.6)
- **VaultLog 0.2.0: das Minecraft-Plugin zeichnet auf** (`vault-os/plugin`, eigenes
  Jar, nicht Teil des Images). Wer hat welchen Block, welche Truhe, welches Tier
  verändert, dazu Chat, Befehle, Sitzungen, Bewegungen und Inventare. Im Spiel zeigt
  `/vl i` die Geschichte eines Blocks, `/vl l` durchsucht alles, auf Deutsch und
  Englisch. Läuft auf Paper ab 1.21.6 und den 26er-Versionen. Die Vorschau im Panel zeigt
  weiter Beispieldaten. (Opus 5.6)

## [1.5.1] - 2026-12-24

Nur die VAULT-OS-Vorschau ändert sich, das Panel selbst ist gleich wie in 1.5.0.

### Behoben
- **VAULT-OS: Kameras im 3D-Replay**. Drohne und Marker-Kamera sprangen in den
  Stollen von einer Seite der Figur zur anderen und mitten durch sie hindurch. In
  POV und Bodycam riss das Bild an jeder Ecke herum und stand stellenweise in der
  Wand, dann sah man durch den Fels in den Himmel. Die Kameras kennen jetzt den
  ganzen Weg der Figur und planen voraus. In der Auto-Regie dreht sich das Bild
  höchstens 213 statt 4.362 Grad pro Sekunde, und keines steht mehr in einem
  Block. (Opus 5.6)
- **VAULT-OS: Steuerung im Replay**. A und D der freien Kamera waren vertauscht,
  Ziehen mit der Maus drehte in die falsche Richtung. Beim Kamerawechsel blitzte
  das neue Bild kurz auf, und Anflüge gingen quer durch den Berg. (Opus 5.6)
- **VAULT-OS: Figuren im Replay** stehen nicht mehr halb in Wänden und Türpfosten,
  drehen den Kopf ruhiger, und die Beine passen zum gelaufenen Weg. (Opus 5.6)

### Hinzugefügt
- **VAULT-OS: Prüfung für ruhige Kameras** (`cameras/rig.test.ts`, läuft mit
  `npm test`): Das ganze Replay läuft Bild für Bild durch jede Kamera. Kein Bild
  darf springen, kreiseln, in einem Block stehen oder in der Figur stecken. (Opus 5.6)

## [1.5.0] - 2026-12-24

### Hinzugefügt
- **VAULT-OS: Aussehen je Server (TEXTUREN.exe, Reiter „Server“)**. Eigene
  Ressourcenpakete laden und je Server wählen, woher fehlende Texturen kommen:
  automatisch aus der Version des Servers oder aus einer festen Version wie
  `1.21.3`. Ein Schalter lässt alle Server wie die eigenen Pakete aussehen. Bei
  mehreren Paketen gilt alles aus dem ersten, aus dem zweiten kommt nur, was im
  ersten fehlt. Die Minecraft-Texturen holt das Panel erst nach Auswahl direkt
  bei Mojang (`backend/textures.py`), geprüft mit SHA-1, einmal je Version. (Opus 5.6)
- **VAULT-OS: alle bisher unfertigen Funktionen**. Dateien umbenennen, löschen,
  wiederherstellen und herunterladen; Text- und NBT-Editor speichern; Notizblock
  mit Öffnen, Speichern, Schriftart und Größe; rund 30 Konsolenbefehle mit
  Tab-Ergänzung; eigene Zeitpläne; Backups einspielen; Verwarnung, Mute, Kick und
  Ban mit Grund; Rundnachricht und Beobachten; Moderation im Forum; Items geben
  und entfernen; Akte als PDF; Karte als Bild; Karten für Nether und Ende;
  Zwei-Faktor-Anmeldung mit echtem QR-Code; erlaubte IP-Adressen; Symbole auf dem
  Desktop umbenennen. Alles wirkt nur in der Vorschau. (Opus 5.6)
- **VAULT-OS: neue Prüfungen** `check:ui` und `check:funktionen`. (Opus 5.6)

### Behoben
- **VAULT-OS: Abgeschnittenes und Hover-Markierungen**. Rund 90 Stellen in allen
  drei Themes: Auswahllisten und Tooltips, die der Fensterrand abschnitt, drei
  unsichtbare Menüs im Replay, Untermenüs außerhalb des Bildes, gekürzte Texte
  ohne Hinweis, Hover und Auswahl in derselben Farbe. (Opus 5.6)
- **VAULT-OS: Menüs**. Nach einer Wahl im Untermenü blieb das Hauptmenü offen, und
  ein Klick auf das Nachbarmenü schloss es sofort wieder. (Opus 5.6)
- **VAULT-OS: falsche Texte beim Laden**. „Kein Inventar gesichert“, „Kein Spieler
  online“ oder „0 Zeilen“ standen kurz da, obwohl noch geladen wurde. (Opus 5.6)
- **VAULT-OS: Truhe, Hüttendach und Lederstiefel** nehmen jetzt auch Paket und
  Minecraft-Version; bisher blieben Truhe und Dach immer beim Platzhalter. (Opus 5.6)
- **VAULT-OS: Namensschilder im Replay** lagen halb unter der Anzeige oben links. (Opus 5.6)

## [1.4.0] - 2026-12-12

Das Panel selbst (Backend und Weboberfläche) ist gegenüber 1.3.0 unverändert,
nur die Versionsnummer steigt. Alle Neuerungen betreffen die VAULT-OS-Vorschau
unter `/vault/` (weiter nur Mock-Daten, ALPHA 0.1) und ihre Prüfungen.

**Hinweis:** Wird das Panel von außerhalb des Heimnetzes erreichbar betrieben,
vorher `CRAFTCONTROL_TOKEN` setzen (siehe README, „Konfiguration ueber
Environment-Variablen“).

### Hinzugefügt
- **VAULT-OS: Ressourcenpakete (TEXTUREN.exe)**. Ein oder mehrere Pakete der
  Java Edition ab 1.13 als ZIP laden (Dateidialog oder Ziehen). Aus dem zweiten
  und jedem weiteren Paket kommen nur Texturen, die vorher fehlten; Reihenfolge,
  An/Aus, Entfernen und „stattdessen diese nehmen“ je Textur. DNA-Suche, Replay
  und Inventar zeigen die Paket-Bilder sofort. Die Dateien bleiben im Browser
  (IndexedDB), es wird nichts hochgeladen und kein Paket mitgeliefert. Siehe
  `vault-os/docs/TEXTUREN.md`. (Opus 5.5)
- **VAULT-OS: Welt als Text („vaultscene“)**. Das Replay liest den Tatort aus
  einer Textdatei (Palette und Lauflängen je Chunk-Spalte, auch gezippt) und
  baut die 3D-Welt erst im Browser in einem Web Worker. Im neuen Bereich WELT
  von REPLAY.exe wählt man nur die wichtigen Chunks, einen Radius von 1 bis 8
  Chunks oder alles. Format, Messwerte und Plugin-Entwurf in
  `vault-os/docs/WELTFORMAT.md`. (Opus 5.5)
- **VAULT-OS: Alpha-Export (Etappe 10)**. Die Vorschau lässt sich als statische
  Seite exportieren, mit leerem Basispfad oder unter einem Unterpfad wie
  `/vault`; Anleitung in `vault-os/docs/DEPLOY.md`. Dazu die Kennzeichnung
  ALPHA 0.1 mit Hinweisfenster beim ersten Besuch, der Mojang-Hinweis, Titel,
  Favicon und Vorschaubild. (Opus 5.5)
- **VAULT-OS: neue Prüfungen**: `check:export` (baut den Export, prüft ihn mit
  Basispfad und dass die Web Worker wirklich laufen), `check:alpha`,
  `check:texturen`, `check:welt` und in `check:archive` ein Abschnitt „hover“,
  der mit echter Maus misst. (Opus 5.5)

### Geändert
- **Trailer-Pegel**: Das Schnittskript `vault-os/web/scripts/trailer/edit.py`
  hat eine reproduzierbare Endstufe (fester Gain auf −14 LUFS, Limiter, Messung
  der fertigen MP4), `measure` meldet PASS oder FAIL mit Exit-Code. Die
  Trailer selbst liegen nicht im Repository. (Opus 5.5)
- VAULT-OS: Bildschirmfotos liegen nicht mehr im Repository
  (`vault-os/docs/screenshots/*.png` wird ignoriert, `INDEX.md` bleibt).
  (Opus 5.5)

### Behoben
- **VAULT-OS: Archiv-Hover und Klick**. Fährt die Maus über eine Akte, hebt
  sie sich gerade nach oben, statt zu kippen und nach unten zu rutschen.
  Getroffen wird die Akte, die man sieht: Vorher lag das Trefferziel oft
  hinter den Akten davor, ein Klick öffnete eine falsche oder gar keine Akte,
  und die Auswahl flackerte zwischen Nachbarn. Gilt in allen drei Themes.
  (Opus 5.5)
- **VAULT-OS: Fenster gleich nach dem Öffnen ziehen**. Wurde ein Fenster
  gezogen, während sein Programm noch lud, blieb es nach dem ersten Schritt
  stehen, weil die Titelleiste beim Laden ersetzt wurde. Verschieben und
  Größe ändern folgen dem Zeiger jetzt bis zum Loslassen. Das war die Ursache
  des seltenen Ausfalls von `check:os` im Pixel-Theme; der Check wartet nun auf
  Zustände statt auf feste Zeiten und prüft genau diesen Fall. (Opus 5.5)

## [1.3.0] - 2026-12-11

Enthaelt alle Aenderungen aus 1.2.4 und 1.2.5 (Render-/Simulationsdistanz,
Rechte-Fix fuer `server.properties`, RAM/CPU-Rechner).

### Added
- **VAULT-OS 95 Vorschau komplett**: alle zehn Etappen aus `vault-os/PLAN.md`
  (Desktop, Akten, 3D-Archiv, 3D-Replay, drei Themes, Sound, Hilfe,
  Task-Manager, Bildschirmschoner). Weiter nur Mock-Daten, siehe
  `vault-os/README.md` und `vault-os/docs/BUILD-LOG.md`. (Opus 5.5)
- **Plugins & Mods neu aufgebaut**: Reiter „Entdecken" und „Installiert".
  Entdecken zeigt Karten mit Icon, Autor, Beschreibung, Downloads und
  Kategorien; filterbar nach Art, Kategorie, Sortierung und „nur fuer meine
  Minecraft-Version", mit „Mehr laden". Ein Klick oeffnet die Details mit allen
  passenden Versionen, Abhaengigkeiten und Beschreibung.
- **Abhaengigkeiten werden mitinstalliert** (abschaltbar), bereits vorhandene
  werden erkannt und uebersprungen.
- **Installiert-Liste mit Namen statt Dateinamen**: Zuordnung ueber den
  SHA1-Hash bei Modrinth, Update-Pruefung, „Alle aktualisieren", einzelne
  Erweiterungen deaktivieren (`.jar.disabled`) statt loeschen.
- **Neustart-Hinweis** nach jeder Aenderung an Erweiterungen, mit direktem
  „Jetzt neu starten".
- **Datei-Browser** fuer den ganzen Server-Ordner: Ordner durchklicken,
  Dateien bearbeiten, anlegen, umbenennen, loeschen, hoch- und herunterladen.
  Zugriffe ausserhalb von `/data` werden abgelehnt.
- **Tab „Spieler & Zugriff"**: Whitelist, Operatoren und Bans als Listen mit
  Hinzufuegen/Entfernen.
- **Konsole**: Schnellbefehle und Befehlsverlauf (Pfeil hoch/runter).
- **Knopf „VAULT-OS Vorschau"** in der Kopfzeile: oeffnet den klickbaren
  Prototyp unter `/vault/` (nur Mock-Daten, keine Verbindung zum Server).
- `dev/`: Testaufbau ohne Docker und ohne Internet.

### Fixed
- **Software / Version uebernehmen** hat bisher nur die Anzeige im Browser
  geaendert. Jetzt wird der Container mit neuer Software, Version und RAM neu
  erstellt; Welt, Port und Daten-Volume bleiben erhalten.
- Bei Hybrid-Servern wird der Zielordner im Dialog gewaehlt statt ueber ein
  Browser-Eingabefenster.

## [1.2.5] - 2026-12-10

### Fixed
- **Server startete nach „Einstellungen speichern" in einer Schleife neu**
  (`AccessDeniedException: /data/server.properties`): Das Panel hat Dateien
  als `root` in den Container gelegt, der Minecraft-Server läuft aber als
  UID 1000 und konnte `server.properties` danach nicht mehr schreiben. Dateien
  (Einstellungen, Datei-Editor, Plugins) gehören jetzt dem Server-User
  (`UID`/`GID` aus dem Container, Standard 1000). Einmal neu speichern repariert
  einen betroffenen Server.
- Speichern klappt jetzt auch, wenn der Server gestoppt ist oder hängt.

### Added
- **„Was brauche ich dafür?"** im Einstellungen-Tab: zeigt geschätzten RAM-
  und CPU-Bedarf für Render-/Simulationsdistanz und Spielerzahl. Der Regler
  lässt sich nur so weit hochziehen, wie der zugewiesene RAM reicht (10 %
  Puffer). Zu hohe gespeicherte Werte werden angezeigt und beim Speichern
  gesenkt. Simulations-Distanz ist auf die Render-Distanz begrenzt.

## [1.2.4] - 2026-12-10

### Added
- **Render-Distanz und Simulations-Distanz einstellbar**: Im Tab
  „Einstellungen" gibt es zwei Schieberegler (3 bis 32 Chunks, Standard 10),
  die `view-distance` und `simulation-distance` in `server.properties`
  schreiben. Werte werden auf den gültigen Bereich begrenzt.
- Button **„Speichern & neu starten"**: speichert die Einstellungen und startet
  einen laufenden Server direkt neu, damit die Änderung sofort greift.

## [1.2.3] - 2026-12-10

### Fixed
- **playit-Tunnel blieb ewig bei „Agent läuft – Domain wird erkannt"**: Der
  aktuelle Agent (playitd 2.x) startet nur mit einem gültigen Secret-Key. Der
  32-stellige „Setup Code" aus dem playit-Wizard (Third Party App) ist keiner,
  der Agent hing dann in einer Schleife mit `Auth(InvalidAgentKey)`, das Panel
  erkannte das nicht.

### Added
- **Automatische Verknüpfung**: Feld leer lassen → „Tunnel starten" zeigt (und
  öffnet) einen Link `playit.gg/claim/<code>`. Nach dem Bestätigen holt das Panel
  den Secret-Key über die offizielle playit-API, speichert ihn, startet den Agent
  und legt automatisch einen Minecraft-Java-Tunnel an. Die Adresse kommt direkt
  aus der playit-API statt aus den Logs.
- Status `invalid_secret` mit klarer Meldung; „Tunnel stoppen" vergisst einen
  abgelehnten Key, damit der nächste Start neu verknüpft.
- Setup-Codes werden beim Einfügen erkannt und mit Erklärung abgelehnt.
- `POST /api/servers/{id}/tunnel/reset` setzt die Verknüpfung zurück.

## [1.2.2] - 2026-06-01

### Fixed
- **Tunnel-Status faelschlich „Auth required"**: Die Log-Heuristik matchte mit
  `account` und `register` versehentlich die Erfolgs-Logzeile
  `AgentRegistered { ... account_id: ... }` des aktuellen Agents (v1.x) und
  meldete dadurch „Token/Auth noetig", obwohl der Agent erfolgreich verbunden war.
  Auth-Hinweis-Regex auf echte Claim-Aufforderungen eingegrenzt; `agent registered`
  und `udp session details` als Healthy-/Aktiv-Marker ergaenzt. Ein verbundener
  Agent ohne Tunnel zeigt jetzt korrekt „Agent laeuft – Domain wird erkannt".

## [1.2.1] - 2026-06-01

### Fixed
- **playit.gg Tunnel `Auth(InvalidAgentKey)`**: Das bisher genutzte Docker-Hub-Image
  `playitcloud/playit:latest` haengt auf v0.15.19 (~2 Jahre alt) fest. Dessen alte
  Agent-Generation wird von playit serverseitig mit `Auth(InvalidAgentKey)`
  abgelehnt – unabhaengig davon, ob der Secret-Key korrekt ist. Umgestellt auf das
  offizielle, gepflegte Image `ghcr.io/playit-cloud/playit-agent:latest`
  (gleiche Generation wie der native Agent v1.0.5). Image ist weiterhin per
  `CRAFTCONTROL_PLAYIT_IMAGE` ueberschreibbar; `docker-compose.yml` setzt es
  explizit, damit der Fix auch ohne Rebuild greift.

## [1.2.0] - 2026-06-01

### Added
- **Mehrsprachigkeit (i18n)**: Englisch ist jetzt Standard, Deutsch umschaltbar
  ueber den Sprach-Schalter im Header (Auswahl in `localStorage`). Saemtliche
  Oberflaechentexte inkl. Toasts, Tooltips, Dialoge und Modals sind uebersetzt.
- **Einstellungen-Tab** (pro Server): Aternos-artige `server.properties`-Optionen
  (max-players, gamemode, difficulty, whitelist, online-mode/„Gecrackt", pvp,
  command-blocks, flight, monsters, nether, force-gamemode, spawn-protection,
  MOTD, resource-pack) ueber die bestehende Datei-API. Unbekannte Zeilen bleiben
  erhalten. Plus globale App-Einstellungen (Sprache, externer Zugriff).
- **Performance-Tab** (eigener Tab statt Status-Untertab): umschaltbar
  **Normal/Detailliert** und **Diagramme an/aus**. Detailliert zeigt einen Balken
  **pro CPU-Kern** sowie Netzwerk-I/O, Disk-I/O, Prozesse und Laufzeit.
- **Backend-Metriken**: per-core CPU, Netz-RX/TX, Disk-Read/Write, PID-Anzahl,
  Uptime im Server-DTO (per-core nur bei cgroup v1 verfuegbar).
- **playit.gg-UX**: Browser-`prompt()` ersetzt durch ein richtiges Secret-Key-Feld
  plus animiertes **Info-Popup ((i)-Button)**, das Schritt fuer Schritt erklaert,
  wie man kostenlos einen Secret-Key holt. Neuer Status `needs_secret` mit klarer
  Meldung; erweiterte Claim-Link-Erkennung.
- **Terminal-Copy**: Konsole **und** playit-Logs sind markierbar und per
  Kopieren-Button kopierbar (robuster Clipboard-Fallback fuer HTTP-Zugriff).
- **Externer Zugriff / Tailscale**: konfigurierbare erlaubte Origins
  (App-Einstellungen) mit dynamischem CORS und persistenter `.app-config.json`.
  Same-Origin-Zugriff (auch ueber Tailscale-Hostnamen) funktioniert ohne Konfig.

### Changed
- **playit-Sidecar**: Restart-Policy von `unless-stopped` auf `on-failure`
  (max. 3 Versuche), damit ein fehlkonfigurierter Agent die Logs nicht zuspammt.
- Theme-Switcher unveraendert, Sprache+Theme persistent.

## [1.1.1] - 2026-05-31

### Fixed
- **Container-Startfehler behoben**: `python-multipart` zu den Abhaengigkeiten
  hinzugefuegt. Ohne das Paket crasht FastAPI beim Import des `.jar`-Upload-
  Endpoints (`UploadFile`/`File`) und der Container startet gar nicht erst.

## [1.1.0] - 2026-05-30

### Added
- **Optionaler Login-Token**: Mit `CRAFTCONTROL_TOKEN` verlangt das Panel einen
  `Authorization: Bearer`-Token. Neuer Login-Screen + Abmelden-Button im UI,
  Endpoint `GET /api/auth/check`. Ohne gesetzten Token bleibt alles wie bisher.
- **Echte Backups**: `/data` wird als `tar.gz` auf einem persistenten Panel-Volume
  gesichert. Erstellen, Auflisten, Herunterladen, Loeschen und Einspielen
  (Server-Stopp + Neustart) ueber neue Endpunkte unter `/api/servers/{id}/backups`.
- **Echter `.jar`-Upload**: `POST /api/servers/{id}/plugins/upload` (multipart),
  Frontend mit echtem Fortschrittsbalken. Die alte „nur visuelle" Dropzone ist weg.
- **Serversoftware**: Purpur und Arclight sind jetzt anlegbar (passend zu den
  bereits vorhandenen Modrinth-Profilen).
- **Healthcheck** im Docker-Image (nutzt `/api/health`).

### Changed
- **Frontend aufgeteilt**: `web/index.html` enthaelt nur noch Markup; Styles und
  Logik liegen in `web/style.css` bzw. `web/app.js` (ueber `/static` ausgeliefert).
- **Nicht-blockierende Stats**: CPU/RAM werden von einem Hintergrund-Thread
  gesammelt und gecached; `/api/servers` blockiert nicht mehr pro Container.
- **Theme-Switcher reaktiviert** und Auswahl in `localStorage` persistiert.
- **Optimizer-Status** wird persistiert (ueberlebt Panel-Neustarts).
- **CORS** standardmaessig auf Same-Origin beschraenkt (`CRAFTCONTROL_CORS_ORIGINS`).
- **`players_max`** wird echt aus der RCON-`list`-Antwort uebernommen statt fix 20.
- FastAPI-Startup auf `lifespan` umgestellt (statt deprecated `on_event`).

### Fixed
- **XSS-Haertung**: Konsolen-Logzeilen (inkl. Spieler-Chat) werden vor der
  Einfaerbung HTML-escaped; Servername/Software/Version in den Karten escaped.

### Security
- Token-Auth (optional) und eingeschraenktes CORS reduzieren die Angriffsflaeche
  des Panels, das ueber den Docker-Socket Root-aequivalente Rechte hat.

## [1.0.7] - 2026-05-24

### Fixed
- **playit.gg Tunnel**: Image strikt auf `playitcloud/playit:latest` umgestellt
  (offizielles Docker-Image). `playitgg/playit` und `ghcr.io/playit-cloud/playit-cli`
  sind komplett raus, kein Fallback. Image-Pull-Fehler liefern jetzt `ok:false`
  + verständliche Message statt 500 ohne Details.
- **Modrinth-Plugin-Filter**: Kein `project_type:plugin` mehr - Plugins werden
  über Loader-Kategorien (`paper/spigot/bukkit/purpur/sponge/folia`) gefiltert,
  Mods über `fabric/forge/neoforge/quilt`. Hybrid-Software (Mohist/Arclight/Magma)
  feuert beide Suchen und mergt deduped.
- **Optionale Config-Dateien**: Fehlende `bukkit.yml`/`spigot.yml`/`paper-global.yml`
  zeigen keine roten Fehler mehr. Editor öffnet leer mit Hinweisbanner
  *"Datei existiert noch nicht. Beim Speichern wird sie erstellt."*

### Added
- **Tunnel-Wizard**: 4-Schritte-Statusleiste *Image gezogen → Agent gestartet →
  Token/Auth nötig → Tunnel aktiv*. Claim-Link wird aus den playit-Logs extrahiert,
  Logauszug ist aufklappbar.
- **`GET /api/minecraft/versions`**: Mojang piston-meta-Manifest
  (`version_manifest_v2.json`) mit 12 h Cache + statischem Fallback. ~85
  Release-Versionen von 1.21.10 zurueck bis 1.0.
- **Plugin-Karten**: Klassifizierungs-Badge `PLUGIN/MOD/HYBRID/UNKNOWN`, Loader-
  Pills (paper, spigot, fabric, ...), Anzeige des Zielordners
  (`/data/plugins` vs `/data/mods`), Warnung bei Client-only-Mods
  (`server_side: unsupported`).
- **Hybrid-Install**: Bei Hybrid-Erweiterungen fragt das UI "plugins" vs "mods"
  ab und sendet das Ziel über `target` an `/api/servers/{id}/plugins/install`.
- Neuer Filter-Wert *Alle kompatiblen* im Plugin-Store-Dropdown.

### Changed
- `SOFTWARE_PROFILE` erweitert: Purpur/Magma sind jetzt benannte Profile,
  Mohist/Arclight nutzen Hybrid-Loader-Liste.
- Tunnel-Container-Naming: `craftcontrol-playit-<server_id>`,
  Config-Volume `craftcontrol-playit-<server_id>:/etc/playit` (überlebt Neustarts).
- `network_mode` per `CRAFTCONTROL_PLAYIT_NETWORK` ENV (`host` oder Legacy
  `container:<name>`).
- FastAPI-`version` auf `1.0.7` angehoben.

## [1.0.6] - 2026-05-23

### Added
- Terminal-Output ist jetzt markierbar/kopierbar (`user-select: text` ueberschreibt das globale `none`).
- Neuer Header-Button **`[Kopieren]`**: kopiert die Auswahl oder das ganze Terminal in die Zwischenablage (mit `execCommand`-Fallback).
- Neuer Header-Button **`[Log herunterladen]`**: lädt den Terminal-Inhalt als
  `craftcontrol-<server>-terminal-<YYYY-MM-DD_HH-mm-ss>.log` rein clientseitig herunter.

### Changed
- `renderConsoleLogs` ueberspringt einen Repaint, solange der Nutzer Text im Terminal markiert hat — die Auswahl bleibt erhalten.
- Optik des Terminals (Farben, Schrift, Header, Scrollbar, Layout) bewusst unveraendert.
- FastAPI-`version` auf `1.0.6` angehoben.

## [1.0.5]
- Hotfix-Bundle: playit-Image, Hybrid-Mods (Mohist/Arclight), CPU-Skalierung,
  neuer Performance-Verlauf-Sub-Tab.

## [1.0.4]
- Spieler-API + RCON-Aktionen, Web-FTP, RAM-Optimierer, playit.gg-Tunnel,
  Overload-Warnung.

## [1.0.3]
- Server-Loeschen + Verbindungs-Info-Block.

## [1.0.2]
- Modrinth-Integration fuer Plugin/Mod-Suche, -Installation und -Verwaltung.

## [1.0.1]
- Fix: DELETE `/api/servers/{id}` darf bei Status 204 keinen Body senden.

## [1.0.0]
- Erstes Release: FastAPI-Backend + Frontend, Docker-Setup fuer ZimaOS.
