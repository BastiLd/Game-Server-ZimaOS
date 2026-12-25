# VaultLog

VaultLog ist das Paper-Plugin hinter VAULT-OS 95. Es zeichnet auf, wer auf dem Server was getan hat,
beantwortet Fragen dazu im Spiel und setzt Schäden zurück, alles mit `/vl`. (Opus 5.6)
Fertig sind Etappe 1 (Aufzeichnen) und Etappe 2 (Zurücksetzen): Blöcke, Behälter, Wesen, Chat,
Befehle, Sitzungen, Bewegungen und Inventare landen in einer SQLite-Datei unter `plugins/VaultLog/`.
Ein Trichter-, Item- oder WorldEdit-Protokoll gibt es noch nicht.
Noch nicht fertig: die Anbindung von VAULT-OS (3) sowie Item-DNA, Zeugenradar und Replay (4). Diese
Klassen werfen „Skelett, noch nicht umgesetzt“.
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
| `/vl status` | Läuft alles, wie groß ist die Datenbank? | `vaultlog.use` |

Die Kürzel sind dieselben wie bei CoreProtect. `u:#tnt` sucht nach dem Auslöser statt nach einer Person.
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

## Was es besonders macht

- **Kettenreaktionen kennen ihren Anfang:** Fackeln, Sand, Lava, Feuer und TNT stehen unter dem Namen
  der Person, die sie ausgelöst hat.
- **Truhen sind genau:** Sind zwei Leute gleichzeitig in einer Truhe, bleibt getrennt, wer was nahm. Was
  jemand nur kurz herausnimmt, erscheint nicht.
- **Items bleiben vollständig:** Namen, Verzauberungen und Inhalte werden mitgespeichert.
- **Passwörter bleiben draußen:** Von `/login` und den anderen Befehlen in `hidden-commands.txt` wird nur
  der Name gespeichert. IP-Adressen stehen nur als Hash in der Datenbank.

## Bauen

Mit JDK 21 im Ordner `plugin/`:

```sh
./gradlew build
```

Das Jar liegt danach in `build/libs/VaultLog-0.3.0.jar` und gehört nicht ins Repository.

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
```
