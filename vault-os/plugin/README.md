# VaultLog

VaultLog ist das Paper-Plugin hinter VAULT-OS 95. Es zeichnet auf, wer auf dem Server was getan hat,
und beantwortet Fragen dazu im Spiel mit `/vl`. (Opus 5.6)
Fertig ist Etappe 1: Blöcke, Behälter, Wesen, Chat, Befehle, Sitzungen, Bewegungen und Inventare
landen in einer SQLite-Datei unter `plugins/VaultLog/`. Ein Trichter-, Item- oder WorldEdit-Protokoll
gibt es noch nicht.
Noch nicht fertig: Zurücksetzen von Schäden (Etappe 2), die Anbindung von VAULT-OS (3) sowie Item-DNA,
Zeugenradar und Replay (4). Diese Klassen werfen „Skelett, noch nicht umgesetzt“.
Entscheidungen stehen in `../docs/ARCHITEKTUR.md`, Tabellen in `../docs/DB-SCHEMA.md`.

## Im Spiel

| Befehl | Wirkung | Recht |
| --- | --- | --- |
| `/vl i` | Nachsehen an oder aus. Linksklick: Geschichte des Blocks. Rechtsklick: Truhe, Tür oder die Stelle davor | `vaultlog.inspect` |
| `/vl near` | Was ist im Umkreis von 5 Blöcken passiert? | `vaultlog.lookup` |
| `/vl l u:Name t:2h r:20 a:break i:diamond_ore e:stone` | Protokoll durchsuchen | `vaultlog.lookup` |
| `/vl page 2` | in der letzten Suche blättern | eines von beiden |
| `/vl status` | Läuft alles, wie groß ist die Datenbank? | `vaultlog.use` |

Die Kürzel sind dieselben wie bei CoreProtect. `u:#tnt` sucht nach dem Auslöser statt nach einer Person.
Ohne Rechte-Plugin dürfen das alles nur Operatoren.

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

Das Jar liegt danach in `build/libs/VaultLog-0.2.0.jar` und gehört nicht ins Repository.

## Prüfen auf einem echten Server

`dev/play.mjs` schickt zwei Testspieler auf einen leeren Testserver, `dev/check.py` vergleicht das
Protokoll mit dem, was sie getan haben. Nie auf dem Live-Server: Das Skript räumt den Spawn leer.

```sh
# Server: online-mode=false, flache Welt, spawn-protection=0, RCON mit dem Passwort "test"
npm i mineflayer            # in einem beliebigen Ordner
MINEFLAYER=<Ordner> node dev/play.mjs <Port> <RCON-Port> 1.21.11
python3 dev/check.py <Server>/plugins/VaultLog/vaultlog.db
```
