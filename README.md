# CraftControl

Ein selbst gehostetes Game-Server-Panel fuer Minecraft, vorgesehen fuer ZimaOS.
Das Panel ist eine Web-Oberflaeche (HTML/CSS/JS) plus FastAPI-Backend, das
ueber den Docker-Socket Container vom Image `itzg/minecraft-server` startet,
stoppt und ueberwacht.

## Projektstruktur

```
.
├── backend/
│   ├── main.py             # FastAPI-Anwendung
│   ├── extras.py           # v1.3.0: Plugins & Mods, Datei-Browser, Zugriff, Software-Wechsel
│   └── requirements.txt
├── web/
│   ├── index.html          # Frontend-Markup (single-page)
│   ├── style.css           # Styles (ausgelagert, v1.1.0)
│   ├── app.js              # Frontend-Logik (ausgelagert, v1.1.0)
│   ├── ext.js              # v1.3.0: Erweiterungen der Oberflaeche (laedt nach app.js)
│   └── ext.css             # v1.3.0: Styles dazu
├── dev/                    # Testaufbau ohne Docker und ohne Internet (siehe unten)
├── vault-os/               # VAULT-OS 95: klickbarer Prototyp (nur Mock-Daten), eigener Bauplan in PLAN.md
├── Dockerfile
├── docker-compose.yml
└── README.md
```

## Schnellstart

```bash
docker compose up -d --build
```

Anschliessend ist das Panel unter <http://HOST:8080> erreichbar.

## Wichtige Endpunkte

| Methode | Pfad                              | Zweck                          |
| ------- | --------------------------------- | ------------------------------ |
| GET     | `/api/servers`                    | Liste aller Server             |
| POST    | `/api/servers`                    | Neuen Server anlegen + starten |
| POST    | `/api/servers/{id}/start`         | Server starten                 |
| POST    | `/api/servers/{id}/stop`          | Server stoppen                 |
| POST    | `/api/servers/{id}/restart`       | Server neustarten              |
| DELETE  | `/api/servers/{id}`               | Container loeschen (Volume per `?purge=true|false`) |
| GET     | `/api/servers/{id}/logs?tail=200` | Letzte Konsolen-Zeilen         |
| POST    | `/api/servers/{id}/command`       | RCON-Befehl senden             |
| GET     | `/api/servers/{id}/plugins/search?query=&type=auto` | Modrinth-Suche (auto/mod/plugin) |
| POST    | `/api/servers/{id}/plugins/install` | Plugin/Mod von Modrinth installieren |
| GET     | `/api/servers/{id}/plugins/installed` | Installierte .jar-Dateien     |
| DELETE  | `/api/servers/{id}/plugins/installed/{filename}` | Erweiterung entfernen |
| POST    | `/api/servers/{id}/plugins/upload` | Eigene `.jar` hochladen (multipart) |
| GET     | `/api/servers/{id}/backups`       | Backups auflisten              |
| POST    | `/api/servers/{id}/backups`       | Backup von `/data` erstellen (tar.gz) |
| GET     | `/api/servers/{id}/backups/{name}` | Backup herunterladen          |
| DELETE  | `/api/servers/{id}/backups/{name}` | Backup loeschen               |
| POST    | `/api/servers/{id}/backups/{name}/restore` | Backup einspielen (Server-Stopp+Start) |
| GET     | `/api/auth/check`                 | Prueft, ob/welcher Token noetig ist |
| GET/PUT | `/api/app/config`                 | Erlaubte Cross-Origins (externer Zugriff) lesen/setzen |
| GET     | `/api/servers/{id}/players`       | Online-Spieler (RCON `list`)   |
| POST    | `/api/servers/{id}/players/op`    | OP vergeben                    |
| POST    | `/api/servers/{id}/players/deop`  | OP entziehen                   |
| POST    | `/api/servers/{id}/players/kick`  | Spieler kicken                 |
| POST    | `/api/servers/{id}/players/ban`   | Spieler bannen                 |
| GET     | `/api/servers/{id}/files`         | Liste editierbarer Dateien     |
| GET     | `/api/servers/{id}/files/{name}`  | Datei lesen (Web-FTP)          |
| PUT     | `/api/servers/{id}/files/{name}`  | Datei schreiben (Web-FTP)      |
| PUT     | `/api/servers/{id}/optimizer`     | RAM-Optimierer aktivieren      |
| GET     | `/api/servers/{id}/tunnel`        | playit.gg Tunnel-Status        |
| POST    | `/api/servers/{id}/tunnel/start`  | playit.gg Tunnel starten       |
| POST    | `/api/servers/{id}/tunnel/stop`   | playit.gg Tunnel stoppen       |
| GET     | `/api/servers/{id}/ext/browse`    | v1.3.0: Modrinth durchsuchen (Kategorie, Sortierung, Seiten, nur passende Version) |
| GET     | `/api/servers/{id}/ext/project/{project}` | v1.3.0: Details, passende Versionen, Abhaengigkeiten |
| POST    | `/api/servers/{id}/ext/install`   | v1.3.0: Version installieren, benoetigte Abhaengigkeiten gleich mit |
| GET     | `/api/servers/{id}/ext/installed` | v1.3.0: Installierte .jar mit Modrinth-Zuordnung und Update-Pruefung |
| POST    | `/api/servers/{id}/ext/installed/toggle` | v1.3.0: Erweiterung deaktivieren/aktivieren (`.jar.disabled`) |
| DELETE  | `/api/servers/{id}/ext/installed?filename=` | v1.3.0: Erweiterung entfernen |
| POST    | `/api/servers/{id}/ext/update`    | v1.3.0: eine oder alle Erweiterungen aktualisieren |
| PUT     | `/api/servers/{id}/config`        | v1.3.0: Software, Version und RAM aendern (Container wird neu erstellt, Welt bleibt) |
| GET/DELETE | `/api/servers/{id}/fs?path=`   | v1.3.0: Ordner im Server-Verzeichnis auflisten / Eintrag loeschen |
| GET/PUT | `/api/servers/{id}/fs/file`       | v1.3.0: Textdatei lesen/schreiben (bis 1 MB) |
| POST    | `/api/servers/{id}/fs/mkdir`, `/fs/rename`, `/fs/upload` | v1.3.0: Ordner anlegen, umbenennen, hochladen |
| GET     | `/api/servers/{id}/fs/download?path=` | v1.3.0: Datei herunterladen |
| GET/POST | `/api/servers/{id}/access`       | v1.3.0: Whitelist, Operatoren, Bans lesen/aendern |
| GET     | `/api/app/info`                   | v1.3.0: Version, Kategorien, ob der Prototyp enthalten ist |
| GET     | `/vault/`                         | v1.3.0: VAULT-OS-95-Prototyp (statisch, nur Mock-Daten) |
| GET     | `/api/stats`                      | Aggregierte Stats              |
| GET     | `/api/textures/overview`          | v1.5.0: Server mit aufgeloester Version, Versionen ab 1.13, was schon im Cache liegt |
| GET     | `/api/textures/{version}`         | v1.5.0: Block- und Item-Texturen und die Truhe einer Version als ZIP (von Mojang geladen, geprueft, gecached) |
| GET     | `/api/minecraft/versions`         | Release-Versionen (Mojang-Manifest, 12 h gecached, mit Fallback) |

## Konfiguration ueber Environment-Variablen

| Variable                  | Default                          | Bedeutung                                    |
| ------------------------- | -------------------------------- | -------------------------------------------- |
| `CRAFTCONTROL_IMAGE`      | `itzg/minecraft-server:latest`   | Image, das fuer neue Server verwendet wird   |
| `CRAFTCONTROL_PORT_START` | `25565`                          | Untere Grenze des dynamischen Port-Bereichs  |
| `CRAFTCONTROL_PORT_END`   | `25600`                          | Obere Grenze                                 |
| `CRAFTCONTROL_WEB_DIR`    | `/app/web`                       | Pfad zum statischen Frontend                 |
| `CRAFTCONTROL_TOKEN`      | _(leer)_                         | Optionaler Zugriffs-Token. Wenn gesetzt, ist ein Login (Bearer-Token) noetig |
| `CRAFTCONTROL_CORS_ORIGINS` | _(leer)_                       | Kommagetrennte erlaubte Cross-Origins (Default: keine, Same-Origin) |
| `CRAFTCONTROL_BACKUP_ROOT` | `/var/lib/craftcontrol/backups` | Ablageort fuer Backups + Optimizer-Status (persistentes Volume) |
| `CRAFTCONTROL_MAX_UPLOAD_MB` | `100`                         | Maximale Groesse beim `.jar`-Upload          |
| `CRAFTCONTROL_STATS_INTERVAL` | `5`                          | Intervall (Sek.) des Hintergrund-Stats-Sammlers |

## Sprache, Einstellungen & Performance (v1.2.0)

- **Sprache**: Standard ist **Englisch**, oben rechts auf **Deutsch** umschaltbar
  (Auswahl wird im Browser gespeichert).
- **Einstellungen-Tab** (pro Server): komfortable Schalter fuer die wichtigsten
  `server.properties` (Spielmodus, Schwierigkeit, Whitelist, „Gecrackt"/Offline-
  Modus, PvP, MOTD, Resource-Pack u.v.m.). Aenderungen erfordern einen Neustart.
- **Performance-Tab**: Normal/Detailliert + optionale Diagramme; Detailliert zeigt
  einen Balken pro CPU-Kern sowie Netz-/Disk-I/O, Prozesse und Laufzeit.

## Externer Zugriff (Tailscale & Co.)

Der Zugriff vom **selben Origin** – also direkt ueber die Panel-Adresse, z.B. den
**Tailscale-Hostnamen** (`http://<host>.<tailnet>.ts.net:8080`) oder die
Tailscale-IP – funktioniert **ohne zusaetzliche Konfiguration**, da Frontend und
API vom selben Host ausgeliefert werden.

Nur wenn das Frontend von einem **anderen** Host/Port als das Backend geladen
wird (echtes Cross-Origin), traegt man die erlaubten Origins unter
**Einstellungen → Externer Zugriff** ein (oder per ENV `CRAFTCONTROL_CORS_ORIGINS`).
Tipp fuer den Betrieb von aussen: zusammen mit `CRAFTCONTROL_TOKEN` absichern.

## Wie erkennt das Panel "seine" Container?

Jeder vom Panel erzeugte Container traegt das Label
`craftcontrol.managed=true` plus weitere Labels fuer Name, Software, Version
und RAM-Allokation. Ein Neustart des Panels findet seine Server somit
zuverlaessig wieder.

## Volumes

Pro Server wird ein Docker-Volume `craftcontrol-<name>-data` angelegt, das
unter `/data` in den Minecraft-Container gemountet wird. Welt, Plugins und
`server.properties` ueberleben damit Container-Updates.

## Sicherheitshinweise

Das Panel hat ueber den Docker-Socket faktisch Root-Rechte auf dem Host.
Es ist daher nicht fuer den ungeschuetzten Betrieb in einem oeffentlichen Netz
gedacht. Seit v1.1.0 kann ein optionaler Zugriffs-Token gesetzt werden
(`CRAFTCONTROL_TOKEN`); dann verlangt das Panel einen Login. Fuer den Betrieb
im Internet wird zusaetzlich ein Reverse-Proxy mit TLS empfohlen, ansonsten
LAN/VPN.

## Bekannte Einschraenkungen

- Crafatar braucht UUIDs, daher liefert v1.0.4+ die Avatare ueber mc-heads.net.
- playit.gg-Tunnel benoetigt beim ersten Start eine Verknuepfung ueber
  https://playit.gg/claim oder einen `SECRET_KEY`.
- Performance-Verlauf ist client-seitig (im Browser-State) - bei Reload des
  Tabs startet die History neu.

## Entwickeln ohne Docker (v1.3.0)

`dev/run.sh` startet das Panel gegen einen nachgebauten Docker-Client
(`dev/fakedocker`, drei Beispiel-Server) und einen kleinen Modrinth-Ersatz
(`dev/fake_modrinth.py`). So lassen sich alle Screens ohne Docker-Daemon und
ohne Internet durchklicken:

```bash
python -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
PY=.venv/bin/python dev/run.sh      # Panel: http://localhost:8899
```

`dev/fake_mojang.py` (v1.5.0) stellt dazu ein paar Minecraft-Versionen mit
einfarbigen Texturen bereit; `python -m pytest dev/test_textures.py` prueft damit
den Texturen-Endpunkt. Die Adresse des Manifests ist ueber
`CRAFTCONTROL_MOJANG_MANIFEST` einstellbar.

Die Modrinth-Adresse ist ueber `CRAFTCONTROL_MODRINTH_BASE` einstellbar, der
Ordner des Prototyps ueber `CRAFTCONTROL_VAULT_DIR` (Standard `/app/vault`).

## Aenderungen

Versionsuebersicht in [`CHANGELOG.md`](./CHANGELOG.md). Highlights v1.5.1:
ruhige Kameras und richtige Steuerung im 3D-Replay der VAULT-OS-Vorschau.
Highlights v1.5.0:
VAULT-OS-Vorschau überarbeitet (nichts mehr abgeschnitten, alle Knöpfe tun etwas)
und Aussehen je Server in TEXTUREN.exe (eigene Pakete, Texturen der Serverversion
oder einer festen Version wie 1.21.3). Highlights v1.3.0:
neuer Tab „Plugins & Mods" (Entdecken mit Kategorien, Details, Abhaengigkeiten,
Updates, Deaktivieren), echter Software-/Versionswechsel, Datei-Browser fuer den
ganzen Server-Ordner, Tab „Spieler & Zugriff" und der Knopf zum
VAULT-OS-Prototyp. Highlights v1.2.0:
Mehrsprachigkeit (EN/DE), Einstellungen- & Performance-Tab (mit Pro-Kern-CPU),
playit-Secret-Key-Feld + animiertes Info-Popup, Terminal-Copy in beiden Terminals
und konfigurierbarer externer Zugriff (Tailscale/Cross-Origin).
