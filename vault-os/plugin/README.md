# VaultLog

VaultLog ist das Paper-Plugin hinter VAULT-OS 95. Es zeichnet auf, wer auf dem Server was getan hat,
beantwortet Fragen dazu im Spiel und setzt Schäden zurück, alles mit `/vl`. (Opus 5.6)
Fertig sind Aufzeichnen (Etappe 1), Zurücksetzen (2) und VAULT-OS im Browser mit echten Daten (3).
Blöcke, Behälter, Wesen, Chat, Befehle, Sitzungen, Bewegungen und Inventare landen in einer
SQLite-Datei unter `plugins/VaultLog/`. Ein Trichter-, Item- oder WorldEdit-Protokoll gibt es noch nicht.
Noch nicht fertig: Item-DNA, Zeugenradar, 3D-Replay und Akten (4). Diese Klassen werfen „Skelett, noch
nicht umgesetzt“.
Entscheidungen stehen in `../docs/ARCHITEKTUR.md`, Tabellen in `../docs/DB-SCHEMA.md`.

## Im Spiel

| Befehl | Wirkung | Recht |
| --- | --- | --- |
| `/vl i` | Nachsehen an oder aus. Linksklick: Geschichte des Blocks. Rechtsklick: Truhe, Tür oder die Stelle davor | `vaultlog.inspect` |
| `/vl near` | Was ist im Umkreis von 5 Blöcken passiert? | `vaultlog.lookup` |
| `/vl l u:Name t:2h r:20 a:break i:diamond_ore e:stone` | Protokoll durchsuchen | `vaultlog.lookup` |
| `/vl page 2` | in der letzten Suche blättern | eines von beiden |
| `/vl rollback u:Name t:2h r:20` | Schäden zurücksetzen, erst als Vorschau (`/vl confirm`, `/vl cancel`) | `vaultlog.rollback` |
| `/vl undo` | das letzte Zurücksetzen zurücknehmen | `vaultlog.rollback` |
| `/vl restore u:Name t:2h` | nur einen Teil davon wiederherstellen | `vaultlog.rollback` |
| `/vl inv Name` | frühere Inventare ansehen und zurückgeben | `vaultlog.inventory` |
| `/vl web` | VAULT-OS im Browser öffnen, siehe unten | `vaultlog.web` |
| `/vl status` | Läuft alles, wie groß ist die Datenbank? | `vaultlog.use` |

Die Kürzel sind dieselben wie bei CoreProtect. `u:#tnt` sucht nach dem Auslöser statt nach einer Person,
`u:*` nach allen Personen, also ohne Waldbrände und Laubfall.
Ohne Rechte-Plugin dürfen das alles nur Operatoren.

## Zurücksetzen

- **Erst schauen, dann ändern:** Nur wer den Befehl tippt, sieht die Vorschau. Die Welt bleibt gleich,
  bis `/vl confirm` kommt. Nach zwei Minuten läuft die Vorschau ab.
- **Fremdes bleibt stehen:** Hat an einer Stelle später jemand anderes gebaut oder etwas in die Truhe
  gelegt, bleibt sie. `#force` am Ende des Befehls setzt sie trotzdem zurück.
- **Zeit und Ziel sind Pflicht:** `t:` und dazu `u:` oder `r:`. So setzt niemand aus Versehen alles zurück.
- **Mit Inhalt:** Truhen, Schilder, Banner, Köpfe, Tiere, Rahmen, Bilder und Rüstungsständer kommen
  vollständig wieder. Was aus einer gesprengten Truhe noch am Boden liegt, verschwindet dabei.
- **Nicht möglich:** Items im Inventar der Person, die gestohlen hat, bleiben dort und sind danach
  doppelt vorhanden. Flüssigkeiten fließen nach dem Zurücksetzen von selbst nach.
- **Nach einem Absturz mittendrin:** `/vl undo` und dann noch einmal zurücksetzen.
- **Inventare zurückgeben löscht nichts:** Was die Person schon trägt, bleibt; was nicht passt, liegt
  vor ihren Füßen.

## VAULT-OS im Browser

`/vl web` schickt dir einen Link, den nur du siehst. Er gilt fünf Minuten und nur einmal. Beim ersten Mal
wählst du eine PIN mit mindestens vier Ziffern, danach fragt VAULT-OS jedes Mal nach ihr.

- **Von Haus aus nur auf dem Server-Rechner:** In `plugins/VaultLog/web.yml` steht `address: 127.0.0.1`.
- **Von anderen Geräten, der einfache Weg:** dort `game-port: true` eintragen und den Server neu starten.
  VAULT-OS ist dann über denselben Port erreichbar wie das Spiel. Das passt für Docker, ZimaOS, Panels
  und Mietserver, weil kein zweiter Port freigegeben werden muss. Nicht hinter Velocity oder BungeeCord.
- **Oder mit eigenem Port:** `address: 0.0.0.0`, in Docker muss zusätzlich der Port 8095 freigegeben sein.
- **Nicht offen ins Internet:** Die Verbindung ist nicht verschlüsselt. Von außen nur über einen
  Reverse-Proxy mit HTTPS, dessen Adresse als `public-url` in die `web.yml` kommt.
- **Rechte wie im Spiel:** Wer `vaultlog.inventory` nicht hat, sieht auch im Browser keine Inventare. Wer
  sein Recht verliert, ist nach wenigen Sekunden abgemeldet.
- **Nur ansehen:** ROLLBACK.exe zeigt, was zurückgesetzt würde, und schickt die Vorschau ins Spiel.
  Geändert wird die Welt erst mit `/vl confirm`.
- **Jeder Zugriff steht im Protokoll:** ADMIN_TOOLS.exe, Reiter „Wer hat nachgesehen?“.
- **PIN vergessen:** In der Server-Konsole `vl web reset Name`. Nach drei falschen PINs ist die Person
  30 Sekunden gesperrt und braucht einen neuen Link.

Die Seite fragt nur dein Plugin und lädt nichts aus dem Internet.

## Was es besonders macht

- **Kettenreaktionen kennen ihren Anfang:** Fackeln, Sand, Lava, Feuer und TNT stehen unter dem Namen
  der Person, die sie ausgelöst hat.
- **Truhen sind genau:** Sind zwei Leute gleichzeitig in einer Truhe, bleibt getrennt, wer was nahm. Was
  jemand nur kurz herausnimmt, erscheint nicht.
- **Items bleiben vollständig:** Namen, Verzauberungen und Inhalte werden mitgespeichert.
- **Passwörter bleiben draußen:** Von `/login` und den anderen Befehlen in `hidden-commands.txt` wird nur
  der Name gespeichert. IP-Adressen stehen nur als Hash in der Datenbank.

## Bauen

Mit JDK 21 und Node.js, zuerst die Oberfläche, dann das Plugin:

```sh
cd web && npm ci && npm run build:plugin
cd ../plugin && ./gradlew build
```

Das Jar liegt danach in `build/libs/VaultLog-0.4.0.jar` und gehört nicht ins Repository. Fehlt der erste
Schritt, warnt Gradle, und das Plugin läuft ohne VAULT-OS.

## Prüfen auf einem echten Server

`dev/play.mjs` schickt zwei Testspieler auf einen leeren Testserver, `dev/check.py` vergleicht das
Protokoll mit dem, was sie getan haben. Nie auf dem Live-Server: Das Skript räumt den Spawn leer.

```sh
# Server: online-mode=false, flache Welt, spawn-protection=0, RCON mit dem Passwort "test"
npm i mineflayer            # in einem beliebigen Ordner
MINEFLAYER=<Ordner> node dev/play.mjs <Port> <RCON-Port> 1.21.11
python3 dev/check.py <Server>/plugins/VaultLog/vaultlog.db

# Alex verwüstet ein Haus, Steve setzt es zurück, verglichen wird Block für Block
MINEFLAYER=<Ordner> node dev/undo.mjs <Port> <RCON-Port> 1.21.11

# nach play.mjs: Wer kommt in VAULT-OS hinein, wer nicht, und stimmen die Antworten?
MINEFLAYER=<Ordner> node dev/web.mjs <Port> <RCON-Port> 1.21.11 [Web-Port]
# jedes Fenster im Browser durchklicken, Bilder in den Ordner (braucht npm ci in web/)
MINEFLAYER=<Ordner> node dev/windows.mjs <Port> <RCON-Port> 1.21.11 <Bilder-Ordner> [Themes]
```
