# VAULT-OS 95

Klickbarer Prototyp eines Retro-Ermittlungs-Betriebssystems für einen
Minecraft-Server. Gebaut ist nur das Visuelle: 24 Fenster, zwei 3D-Szenen,
drei Themes und Sounds, ausschließlich mit erfundenen Mock-Daten. Nichts davon
spricht mit einem echten Server. Eine zweite Fassung mit echten Daten steckt im
Plugin [VaultLog](./plugin/README.md). (Opus 5.6) Der Bauplan steht in [`PLAN.md`](./PLAN.md),
der Stand jeder Etappe in [`docs/BUILD-LOG.md`](./docs/BUILD-LOG.md).

**Stand: ALPHA 0.1** (Etappe 10). Die Kennzeichnung steht im Boot-Logo, in der
Taskleiste und im Fenster „Über VAULT-OS“. Beim ersten Besuch erscheint vor der
Anmeldung einmal der Hinweis „Alpha 0.1. Alle Daten sind erfunden. Gib keine
echten Passwörter ein.“ Wie man die Vorschau als Webseite veröffentlicht, steht
Schritt für Schritt in [`docs/DEPLOY.md`](./docs/DEPLOY.md).

## Start

Voraussetzung ist Node.js 20.9 oder neuer (gebaut und geprüft mit Node.js 22).

```bash
cd web
npm install
npm run dev          # http://localhost:3000
```

Mehr ist nicht nötig: Schriften, Texturen und Töne liegen im Projekt oder
entstehen zur Laufzeit, es gibt keine Anfragen nach außen.

| Skript | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver auf Port 3000 |
| `npm run build` | statischer Export nach `web/out/` |
| `npm run build:plugin` | die Fassung mit echten Daten nach `web/out-plugin/`, Gradle packt sie ins Plugin |
| `npm run start` | liefert `web/out/` aus (nach `build`) mit dem fest eingetragenen Paket `serve` 14.2.8 aus den devDependencies |
| `npm run typecheck` / `npm run lint` / `npm run format:check` | Prüfungen |
| `npm test` | Vitest (Choreografie, Mock-Daten, Config-Prüfung, Auto-Qualität) |
| `npm run shoot -- --route / --name start` | Screenshots in allen drei Themes nach `docs/screenshots/` (von Git ignoriert), mit Konsolen- und Netzprüfung |
| `npm run tour` | der Rundgang unten als Skript, `--theme pixel` für ein Theme |
| `npm run check:os`, `check:p0`, `check:p1`, `check:p2` | Prüfskripte der Etappen 2, 3, 4 und 9 |
| `npm run check:archive`, `check:replay`, `check:themes`, `check:gfx`, `check:states` | Prüfskripte der 3D-Etappen 5 bis 7 |
| `npm run check:plugin` | statische Prüfung von Plugin, Schema und Architektur |
| `npm run check:export` | prüft den gebauten Ordner `out/` ohne Entwicklungsserver, `-- --base-path /vault-os-demo --build` für einen Unterordner (Etappe 10) |
| `npm run check:alpha` | Alpha-Kennzeichnung, Hinweis vor der Anmeldung, Mojang-Hinweis (Etappe 10) |
| `npm run check:texturen` | Ressourcenpakete in TEXTUREN.exe: zwei im Test erzeugte Pakete, Duplikat-Regel, DNA-Suche, Replay, Inventar, alle Themes |
| `npm run check:welt` | Bereich WELT in REPLAY.exe: Auswahl der Chunks, „3D-Welt erstellen“, Akten-Assistent, alle Themes |
| `npm run check:ui` | jedes Fenster in drei Größen und drei Themes: nichts abgeschnitten, jedes Bedienelement reagiert auf die Maus, Listen und Menüs ganz sichtbar. `-- --themes pixel --apps panel` für einen Teil |
| `npm run check:funktionen` | klickt jede Funktion durch, die etwas ändert (Dateien, Konsole, Zeitpläne, Sanktionen, 2FA, Downloads), `-- --themes realistic,watercolor,pixel` für alle Themes |
| `npm run scene:export` | schreibt die Beispieldatei `public/scenes/tatort-demo.vaultscene.json` aus dem Diorama-Generator (Seed 88492) |
| `npm run scene:measure` | Größenmessung mit einer großen Testwelt (32 × 32 Chunk-Spalten, Höhe −64 bis 320), dauert einige Minuten |
| `npm run og-image` | nimmt das Vorschaubild `public/og-image.png` neu auf |
| `npm run clips` | nimmt den Rundgang je Theme als Video nach `docs/clips/` auf (nicht im Repository, braucht ffmpeg) |

Die Skripte für die Trailer liegen in `web/scripts/trailer/`. `python3 edit.py measure
<datei.mp4>` prüft die Pegel einer fertigen Datei, die Ziele und Werte stehen in
[`docs/TRAILER.md`](./docs/TRAILER.md).

Die `check:*`-Skripte und `tour` brauchen den laufenden Entwicklungsserver.
Mit Software-Rendering (ohne Grafikkarte) dauern die 3D-Prüfungen 5 bis 15 Minuten.

`npm run clips` filmt die Seite so, wie der Browser sie gerade zeichnet. Ohne
Grafikkarte ruckeln die 3D-Szenen dabei. Eine Aufnahme mit OBS am eigenen Rechner
läuft flüssiger.

**Kontakt-Konstanten.** In `web/src/config/brand.ts` stehen `FEEDBACK_URL`,
`DISCORD_URL` und `CONTACT_EMAIL`. Alle drei sind leer. Ein leerer Wert blendet
den Eintrag aus. Ist `FEEDBACK_URL` gesetzt, erscheint „Feedback geben“ im
Startmenü und in HILFE.hlp. `DISCORD_URL` zeigt „Community“ in HILFE.hlp und im
Über-Dialog. `CONTACT_EMAIL` zeigt einen Mail-Link im Über-Dialog und unter der
Anmeldung.

**Ressourcenpakete.** TEXTUREN.exe (Startmenü, Gruppe System) lädt ein oder
mehrere Ressourcenpakete der Java Edition ab 1.13 als ZIP, per Dateidialog oder
per Ziehen auf das Fenster. Aus dem zweiten und jedem weiteren Paket kommen nur
Texturen, die vorher noch fehlten. DNA-Suche, Replay und Inventar zeigen danach
die Bilder aus den Paketen. Die Dateien bleiben im Browser (IndexedDB), es wird
nichts hochgeladen, und mit der App wird kein Paket ausgeliefert. Was geht und
was nicht, steht in [`docs/TEXTUREN.md`](./docs/TEXTUREN.md).

**Welt als Text.** Das Replay liest den Tatort aus einer Textdatei
(„vaultscene“, JSON oder JSON.gz mit Palette und Lauflängen je Chunk-Spalte) und
baut die 3D-Welt erst im Browser, in einem Web Worker. Im Bereich WELT von
REPLAY.exe wählt man, welche Chunks gebaut werden (nur wichtige, Radius 1 bis 8
oder alle). Format, Messwerte und der Entwurf für das Plugin stehen in
[`docs/WELTFORMAT.md`](./docs/WELTFORMAT.md).

Im CraftControl-Panel öffnet der Knopf „VAULT-OS Vorschau“ den Prototyp unter
`/vault/`. Das Panel-Image baut ihn dafür mit `VAULT_BASE_PATH=/vault`.

Nützliche Adressen im Entwicklungsmodus:

- `/?start=desktop` springt über Boot und Login direkt auf den Desktop,
  `&open=archive,replay` öffnet dazu Fenster.
- `&state=loading`, `empty` oder `error` erzwingt den Zustand aller Fenster
  (im Produktionsbuild ohne Wirkung).
- `&quality=hoch|mittel|niedrig|aus` legt die 3D-Qualität fest, `&debug` zeigt
  die Bildrate und öffnet `window.__gfx`.
- `/styleguide` und `/styleguide/gfx` zeigen alle Bausteine und die 3D-Regler.

## Struktur

```
vault-os/
├─ web/          Next.js-App (alles Visuelle)
│  ├─ src/os/        Hülle: Boot, Login, Desktop, Fenster, Taskleiste, Dialoge
│  ├─ src/apps/      die Programme, ein Ordner je Fenster
│  ├─ src/live/      Fenster für echte Daten aus dem Plugin
│  ├─ src/archive3d/ 3D-Archiv (Aktenschrank, Schreibtisch, CRT-Monitor)
│  ├─ src/replay3d/  3D-Replay (Welt, Figuren, Kameras, Zeitleiste, Minikarte)
│  ├─ src/theme/     Tokens, Themes, 3D-Profile und Post-Ketten
│  ├─ src/data/      Mock-Provider und die Daten des Falls
│  ├─ src/i18n/      alle sichtbaren Texte (de.ts und Teilblöcke)
│  └─ scripts/       Screenshots, Prüfskripte, Rundgang
├─ plugin/       Paper-Plugin „VaultLog“, zeichnet auf, setzt zurück und zeigt VAULT-OS mit echten Daten (Etappe 3 von 5)
├─ docs/         BUILD-LOG, CREDITS, DB-SCHEMA, ARCHITEKTUR, screenshots/INDEX.md
├─ PLAN.md       Bauplan, wird nicht geändert
└─ README.md
```

## Themes

`realistic` (Standard, Windows-95-Behörden-OS), `watercolor` (Skizzenbuch mit
Tintenlinien) und `pixel` (EGA-16-Palette mit Raster). Die drei Knöpfe rechts
in der Taskleiste schalten ohne Neuladen um, auch bei offenen 3D-Fenstern. Das
Attribut `data-theme` sitzt am `<html>`-Element, die Wahl bleibt im Browser
gespeichert.

## Rundgang (etwa zehn Minuten)

Dieselben Schritte führt `npm run tour` aus und legt je Schritt ein Bild
`docs/screenshots/tour-NN-<schritt>-<theme>.png` ab.

1. `http://localhost:3000` öffnen, eine Taste drücken, den Boot mit einer
   weiteren Taste überspringen. Im Login beliebige Werte eingeben (nur ein
   leeres Feld, das Passwort `falsch` und der Code `000000` werden abgelehnt)
   und mit dem sechsstelligen 2FA-Code bestätigen: der Desktop erscheint.
2. ARCHIV_2026.exe per Doppelklick öffnen, die Sicherheits-PIN eingeben
   (alles außer `0000`), im Suchfeld `88492` suchen: die Schublade 2026 öffnet
   sich, die Akte leuchtet.
3. Mit Enter die Akte öffnen und mit der Pfeiltaste rechts bis zur Seite 5
   (Zeugen-Radar) blättern.
4. „[3D-TATORT-REPLAY GENERIEREN]“ drücken: erst der Fortschrittsdialog, dann
   öffnet REPLAY.exe mit dem Fall.
5. Im Replay mit den Tasten 1 bis 5 alle Kameras durchschalten, mit X das
   Röntgenbild an- und wieder ausschalten und die Zeitleiste auf
   00:33:40.412 setzen. Die Taste K zeigt die Minikarte.
6. Rechts in der Taskleiste auf Aquarell und dann auf Pixel umschalten, während
   ARCHIV und REPLAY offen sind.
7. ONLINE_TRACKER öffnen, dann LOCKDOWN öffnen, SpielerX wählen und den
   Lockdown auslösen wollen: der PIN-Dialog erscheint, mit Esc abbrechen.
8. KARTE öffnen, auf den Mineneingang doppelklicken (er wird zur Mitte) und
   rechts die Höhe „Y 12 (Tunnel)“ wählen.
9. EINSTELLUNGEN öffnen und links den Reiter config.yml zeigen.
10. Alle Fenster schließen (Alt+Q), mit Rechtsklick auf die Taskleiste den
    Task-Manager öffnen und wieder schließen.

## Tastenkürzel

`Alt+W` nächstes Fenster, `Alt+Q` aktives Fenster schließen, `Alt+M`
minimieren, `F1` Hilfe zum aktiven Fenster, `Esc` schließt das oberste Menü
oder den obersten Dialog. Vom Browser belegte Kürzel (Alt+Tab, Alt+F4, F5)
bleiben frei. Die Tasten im Archiv und im Replay stehen in der Hilfe
(HILFE.hlp, Thema Tastenkürzel).

## Bekannte Lücken

- **Nur Oberfläche.** Alle Daten sind erfunden, keine Aktion ändert etwas
  außerhalb des Browsers. Seit 1.5.0 wirkt jede Funktion in der Vorschau selbst:
  Dateien umbenennen und speichern, Befehle in der Konsole, Zeitpläne, Sanktionen,
  Items geben. Nach dem Neuladen der Seite ist alles wieder wie am Anfang. Erhalten
  bleiben nur der Notizblock, eigene Namen auf dem Desktop, Darstellung und Pakete.
- **Plugin noch nicht verbunden.** `plugin/` zeichnet auf einem Paper-Server schon auf,
  beantwortet Fragen im Spiel und setzt Schäden zurück (`/vl`), VAULT-OS liest diese Daten aber noch nicht.
  Der Build braucht JDK 21 und Zugriff auf `repo.papermc.io`. (Opus 5.6)
- **Keine generierten Assets.** Texturen, Skins und Bilder entstehen prozedural
  zur Laufzeit. Higgsfield wurde nur für die Trailer-Musik genutzt (20,94 von 50
  Credits, siehe `docs/CREDITS.md`), der Prototyp selbst enthält keine generierten
  Assets.
- **Sound** ist synthetisch (Web Audio) und startet erst nach der ersten Eingabe.
- **Kleine Bildschirme.** Unter 1280×720 erscheint ein Hinweis, die Oberfläche
  ist für Maus und Tastatur am Desktop gebaut, nicht für Touch.
- **Ohne WebGL 2** zeigen ARCHIV eine 2D-Liste und REPLAY die Draufsicht der Karte.
- Die Abweichungen von der Abnahme-Checkliste (PLAN Abschnitt 15) stehen mit
  Begründung im BUILD-LOG unter Etappe 9.
