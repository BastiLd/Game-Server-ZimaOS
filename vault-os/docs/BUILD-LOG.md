# BUILD-LOG

Bautagebuch des Prototyps VAULT-OS 95. Vorgabe ist `PLAN.md` (Abschnitt 14).
Nach jeder Etappe steht hier: fertig, offen, Entscheidungen, Credits, Commit.

## Etappenplan

| Etappe | Titel | Inhalt | Status |
| --- | --- | --- | --- |
| 0 | Fundament | Repo, Next.js, Playwright, Vitest, BUILD-LOG, CREDITS, Marke, Schriften | fertig |
| 1 | Design-System, Themes, Sound | Abschnitte 6 und 7, `/styleguide` | fertig |
| 2 | OS-Hülle | Boot, Login, Sicherheitsdialoge, Desktop, Taskleiste, Fenster-Manager, Registry (9.1 bis 9.7) | fertig |
| 3 | Daten und P0-Fenster in 2D | Abschnitt 5, MockProvider, 9.9 bis 9.12 | offen |
| 4 | P1-Fenster | 9.14 bis 9.22, config.yml mit Sync | offen |
| 5 | 3D-Archiv | 9.8, Abschnitt 10, Grafikschicht, Texturen | offen |
| 6 | 3D-Replay | 9.13, Abschnitt 11, Welt, Choreografie, Kameras | offen |
| 7 | 3D-Themes, Sound, Leistung | Rest von Abschnitt 12, Sound-Durchgang, Budgets | offen |
| 8 | Plugin-Skelett und Doku | Abschnitt 13 | offen |
| 9 | P2, Querschnitt, Abnahme | 9.23, 9.24, Abschnitt 15, README | offen |

Verfeinerung gegenüber Abschnitt 14: keine Etappe gestrichen. Jede Etappe
folgt dem Rhythmus aus 14.2 (Plan, Bau, typecheck/lint/build, Screenshots in
drei Themes ansehen, BUILD-LOG und INDEX, Commit `Etappe N: Titel`).

## Übergreifende Entscheidungen

1. **Ort im Repository.** Der Auftrag kam zusammen mit Verbesserungen am
   CraftControl-Panel und dem Wunsch nach einem Knopf im Panel, der den
   Prototyp öffnet. Der Baum aus Abschnitt 4 (`web/`, `plugin/`, `docs/`,
   `PLAN.md`, `README.md`) liegt deshalb unverändert im Unterordner `vault-os/`
   des Panel-Repositories. Ein eigenes `git init` mit Zweig `main` entfällt,
   weil das Repository schon besteht; gearbeitet wird auf dem Zweig
   `claude/panel-ux-und-vault-os-prototyp`.
2. **Statischer Export.** Der Prototyp hat kein Backend (Abschnitt 2). Next.js
   baut deshalb mit `output: 'export'` reine Dateien nach `web/out/`. Das Panel
   liefert sie unter `/vault/` aus, der Knopf „VAULT-OS Vorschau" in der
   Kopfzeile des Panels öffnet sie. `VAULT_BASE_PATH` ist lokal leer und im
   Panel-Image `/vault`; Dateien aus `public/` laufen über `asset()` in
   `config/brand.ts`.
3. **Browser für Playwright.** Verwendet wird `playwright-core`. `shoot.mjs`
   versucht zuerst das Playwright-Chromium und nimmt sonst ein vorhandenes
   Chrome/Chromium (`CHROME_PATH` oder Systempfade). In der Bauumgebung ist es
   „Chrome for Testing" unter `/usr/bin/google-chrome`, gestartet mit
   Software-GL (`--use-angle=swiftshader --enable-unsafe-swiftshader`).
4. **Telemetrie aus.** `next.config.mjs` setzt `NEXT_TELEMETRY_DISABLED=1`,
   damit auch der Build keine Anfragen nach außen stellt (Abschnitt 3, Hygiene).
5. **Higgsfield.** Das Konto zeigt mehr Guthaben als das Budget aus Abschnitt 8.
   Es gilt das Budget: 50 Credits, höchstens 30 ausgeben. Gezählt wird in
   `docs/CREDITS.md` ab dem Startstand.
6. **Versionen** (Stand 10.12.2026): next 16.5, react 19.3, three 0.187,
   @react-three/fiber 9.8, drei 10.7, @react-three/postprocessing 3.2,
   postprocessing 6.39, zustand 5.1, TypeScript 6.0, ESLint 9, Vitest 5.
   Die Peer-Abhängigkeiten sind ohne Konflikt installiert. Keine Abhängigkeit
   über 5 MB außer `three` (vom Bauplan vorgegeben) und `next` selbst.

## Offene Fragen an den Auftraggeber (aus 16.2, nicht gestellt)

Gebaut wird mit der Standardantwort.

- Echter Servername und Name des Betriebssystems: offen. Standard: `EICHENHAIN` und `VAULT-OS 95`.
- Echte oder eigene Skins im Replay: offen. Standard: erfundene Skins.
- Erreichbarkeit des späteren Dashboards (lokal, VPN, öffentlich): offen. Standard: nur lokal.
- Voice-Chat-Lösung des Servers: offen, wird in `ARCHITEKTUR.md` vermerkt.
- Datenbanksystem im Echtbetrieb: offen. Standard: SQLite für den Start.
- Mehr als 30 der 50 Credits freigeben: offen. Standard: nein.

## Etappe 0: Fundament
Status:          fertig                          Datum: 2026-12-10
Fertig:          Baum nach Abschnitt 4 unter `vault-os/`; Next.js (App Router, TypeScript strict,
                 `noUncheckedIndexedAccess`), ESLint (flat config, 0 Warnungen erlaubt), Prettier;
                 Skripte dev, build, lint, typecheck, test, shoot; `scripts/shoot.mjs` mit
                 `--route --name --themes --script --wait-for --full`, Konsolen- und Netzprüfung,
                 Exitcode 1 bei Fund, startet bei Bedarf selbst `next dev`; Vitest eingerichtet
                 (noch ohne Tests, `--passWithNoTests`); `config/brand.ts`; `i18n/de.ts`;
                 neun OFL-Schriften lokal über `@fontsource`; Startseite als Platzhalter;
                 `docs/CREDITS.md`, `docs/screenshots/INDEX.md`, README; leeres `plugin/`;
                 Panel-Image baut den Prototyp mit und liefert ihn unter `/vault/` aus.
Offen:           nichts.
Entscheidungen:  siehe „Übergreifende Entscheidungen" 1 bis 6. `shoot.mjs` setzt das Theme
                 zusätzlich über `localStorage` (`vaultos.theme`) vor dem Start der Seite, damit
                 ab Etappe 1 schon der erste Frame im richtigen Theme ist.
Geprüft:         `npm run typecheck`, `npm run lint`, `npm run build` ohne Fehler;
                 `npm run shoot -- --route / --name start` schreibt drei Bilder, keine Funde.
                 Bilder angesehen: Schriften laden lokal, Theme-Attribut greift.
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md
Commit:          siehe `git log --grep "Etappe 0"`

## Etappe 1: Design-System, Themes und Sound
Status:          fertig                          Datum: 2026-12-10
Fertig:          Theme-Engine (`theme/tokens.css`, `effects.css`, `store.ts`, `ThemeProvider.tsx`):
                 alle Farben, Kanten, Schriften, Radien, Zeiten, Cursor und Bildschirmeffekte als
                 CSS-Variablen je `[data-theme]`; Wechsel live ohne Neuladen mit eigenem Übergang
                 je Theme (CRT-Flackern 120 ms, Auswaschen 400 ms, Auflösen 300 ms); Speicherung
                 in `localStorage` (`vaultos.theme`), `?theme=` als Startwert; `ThemeScope` für
                 Teilbäume mit eigenem Theme. Komponenten in `src/ui/`: Window (Titel, Menüleiste,
                 Werkzeugleiste, Statusleiste, acht Griffe), Dialog (Hinweis, Warnung, Fehler,
                 Frage), Button, Checkbox, Radio, TextField, PasswordField, TextArea,
                 NumberStepper, TimeField, Select, Slider, ProgressBar, Tabs, GroupBox, Panel,
                 Badge, ConsoleBlock, Tooltip, Balloon, Toolbar, Divider, Led, ListView (sortierbar),
                 Table, TreeView, IconGrid, Menu, MenuBar, ContextMenu. 38 eigene Icons aus
                 16×16-Rastern (`ui/icons/art.ts`) in drei Zeichenweisen. Sound-Engine
                 (`audio/engine.ts`, `audio/recipes.ts`): 20 Klänge mal 3 Themes, rein synthetisch
                 über Web Audio, Begrenzer, höchstens 8 Stimmen, Lautstärke und Stumm gespeichert.
                 Route `/styleguide` mit den Ansichten Alles, Vergleich (drei Themes nebeneinander)
                 und Icons; alle Klänge einzeln abspielbar.
Offen:           nichts aus Etappe 1. `notAvailable(featureName)` und die Systemdialoge als
                 Dienst kommen wie geplant mit der OS-Hülle in Etappe 2 (der Dialog selbst und
                 die Texte in `i18n/de.ts` sind fertig).
Entscheidungen:  1. **Jersey 15 statt Pixelify Sans** als Oberflächenschrift im Theme Realistisch.
                 Pixelify Sans war in 13 bis 15 px schlecht lesbar (das „Z" las sich als „8").
                 Nach einem Vergleich mehrerer OFL-Pixelschriften fiel die Wahl auf Jersey 15
                 in 15 px. Die übrigen Schriften bleiben wie im Bauplan.
                 2. **Schriftgrößen:** Realistisch 15 px, Aquarell 16 px (Titel 22 px), Pixel
                 Text 18 px (VT323), Titel und Buttons 14 px. Nichts unter 12 px, im Theme Pixel
                 nichts unter 14 px.
                 3. **Haut auf `::before`.** Hintergrund, Kanten und der Zitterfilter des
                 Aquarell-Themes liegen auf einem Pseudo-Element (`.skin::before`), damit der
                 Filter nie Text verzerrt. Komponenten enthalten keine theme-spezifischen
                 Selektoren, alles läuft über Variablen.
                 4. **Icons** sind als Zeichenraster im Code hinterlegt und werden je Theme
                 anders gezeichnet: Realistisch mit Pixelkante in 16 Farben, Aquarell mit
                 verlaufender Füllung und Tuschelinie, Pixel mit höchstens vier Farben.
                 5. **Eigene Kontrastprüfung** (`npm run check:styleguide`): axe kann Hintergründe
                 auf Pseudo-Elementen nicht bewerten, deshalb rechnet das Skript den Kontrast
                 selbst (Text gegen Fläche des Elements oder dessen `::before`). Ausgenommen
                 sind gesperrte Bedienelemente, gedämpfte Zeilen und die Titelzeile inaktiver
                 Fenster (2,9:1, bewusst wie im Vorbild ausgegraut; WCAG nimmt inaktive
                 Bedienelemente aus).
                 6. **Theme-Wechsel und Scrollposition:** geprüft per Skript. Eingaben bleiben
                 erhalten, es gibt keine Navigation. Die Scrollposition bleibt am selben Inhalt
                 (der Browser gleicht die andere Zeilenhöhe per Scroll-Anker aus, 640 px werden
                 zu 665 bzw. 683 px und zurück zu 640 px).
                 7. **Rollbalken** sind je Theme gestaltet, in Headless-Screenshots aber nur
                 sichtbar, wenn Inhalt überläuft; sie werden in Etappe 2 in echten Fenstern
                 gegengeprüft.
                 8. Neue Entwicklungsabhängigkeit `@axe-core/playwright` (unter 5 MB).
Geprüft:         `npm run typecheck`, `npm run lint`, `npm run build`, `npm test` ohne Fehler;
                 `npm run shoot` für `/styleguide`, `?view=icons`, `?view=compare` ohne Funde;
                 `npm run check:styleguide`: Kontrast in drei Themes in Ordnung (je 229
                 Textstellen), Schriftgrößen in Ordnung, 20 Klänge je Theme abgespielt,
                 60 Rezepte, höchster Pegel 0,54 (keine Übersteuerung). Alle Bilder angesehen
                 und mit Abschnitt 6 verglichen.
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md
Commit:          siehe `git log --grep "Etappe 1"`

## Etappe 2: OS-Hülle
Status:          fertig                          Datum: 2026-12-10
Plan:            1. `apps/registry.ts` mit allen Programmen, Platzhalterfenster je Programm.
                 2. Zustand der Hülle (`os/store.ts`): Phasen, Fenster, Fokus, Arbeitsfläche.
                 3. Dialogdienst (`os/dialogs.ts`, `DialogHost`): Systemdialoge, Fortschritt,
                    `notAvailable`, Sicherheits-PIN, In-Game-Bestätigung.
                 4. Boot und Login, danach Desktop, Taskleiste, Tray, Startmenü.
                 5. Fensterrahmen `AppFrame` mit den Zuständen loading, empty, error.
                 6. Prüfskript `check:os`, Screenshots, Leistung mit zehn Fenstern.
Fertig:          Boot (9.1): Startbildschirm „Beliebige Taste drücken", BIOS mit Speichertest bis
                 640 K und Geräteliste, Startlogo mit wanderndem Blockbalken, etwa 6 s, jede Taste
                 überspringt; je Theme eigene Gestalt (grüne Terminalschrift, verlaufende Tinte auf
                 Papier, DOS-Prompt). Login (9.2) mit Banner, Benutzername, Passwort, sechs
                 Einzelfeldern für den 2FA-Code, Fehlerdialog mit Wackeln und Zähler, Sperre nach
                 drei Fehlversuchen, Fortschritt „Profil wird geladen…". Sicherheits-PIN (9.3) mit
                 vier maskierten Feldern, Ziffernblock, rotem Blinken, Zähler und 30-Sekunden-Sperre.
                 In-Game-Bestätigung (9.4) mit `/auth 482913`, Zeitbalken, Sanduhr, „Bestätigt" nach
                 4 s, „Code abgelaufen" mit „Neuen Code anfordern". Desktop (9.5): 16 Symbole im
                 90-px-Raster, Auswahl, Doppelklick, Aufziehrahmen, Ziehen mit Einrasten,
                 Kontextmenüs, Wasserzeichen. Taskleiste (9.6): Start, Fensterknöpfe, Tray mit
                 Theme-Schalter, Lautstärke und Stumm, Alarmglocke mit Zähler 3, „DB: ONLINE",
                 Mock-Uhr ab 19:20. Startmenü mit Namensbalken und Untermenüs. Fenster-Manager
                 (9.7): ziehen, acht Griffe, Mindestgrößen, minimieren mit Flug zur Taskleiste
                 (150 ms), maximieren (auch per Doppelklick), schließen, Kaskade, Fokus;
                 Systemdialoge Info, Warnung, Fehler, Frage, Fortschritt, „nicht verfügbar",
                 Banner „Verbindung zum Server getrennt", Hinweis „Bildschirm zu klein".
                 Registry mit 21 Einträgen (15 Programme, 6 P2-Fenster). Kürzel Alt+W, Alt+Q,
                 Alt+M, F1. Zustände loading, empty, error per `?state=` (nur Entwicklung).
Offen:           nichts aus Etappe 2. Die P2-Fenster haben Registry-Einträge und Platzhalter, ihr
                 Inhalt folgt wie geplant in Etappe 9.
Entscheidungen:  1. **Platzhalter mit Sicherheitsprobe.** Jedes Platzhalterfenster zeigt Gruppe,
                 Startgröße und Absicherung aus der Registry. Programme mit Absicherung haben den
                 Knopf „Sicherheitsabfrage zeigen", damit sich Stufe 2 und 3 schon jetzt
                 durchklicken lassen. ARCHIV_2026.exe fragt die PIN beim Öffnen, einmal pro Sitzung.
                 2. **Ein Fenster je Programm.** Ein zweiter Start fokussiert das vorhandene
                 Fenster (9.24 verlangt das für ARCHIV und REPLAY, hier gilt es einheitlich).
                 3. **Registry-Feld heißt `title`** statt `titel` (Code auf Englisch, Abschnitt 3).
                 Die Programme werden per `React.lazy` geladen, damit später jede 3D-Szene erst
                 beim Öffnen ins Haus kommt.
                 4. **Startgrößen** stehen unverändert in der Registry und werden beim Öffnen auf
                 die Arbeitsfläche begrenzt. Geprüft: alle 21 Fenster passen auf 1280×720.
                 5. **Zusätzliche URL-Parameter:** `?start=boot|login|desktop` springt in die
                 Abfolge, `?open=a,b` öffnet Programme, `?banner=offline` zeigt das
                 Verbindungsbanner, `?auth=timeout` lässt den Code ablaufen. Sie dienen den
                 Screenshots und dem schnellen Ansehen; `?state=` bleibt auf die Entwicklung
                 beschränkt.
                 6. **Hinweis im Login und im PIN-Dialog**, welche Eingaben die Vorschau annimmt
                 (alles außer `falsch`, `000000` und `0000`), weil der Prototyp zum Ansehen
                 gedacht ist. Der Benutzername ist mit ADMIN_01 vorbelegt.
                 7. **Login-Sperre:** Nach dem dritten Fehlversuch ist die Anmeldung 30 s gesperrt
                 (im Bauplan nur für die PIN genannt, hier gleich gehalten).
                 8. **Herunterfahren** endet auf einem eigenen Bildschirm („VAULT-OS 95 wurde
                 beendet."), jede Taste startet neu. Kein nachgebauter Originaltext.
                 9. **Leistung:** Jedes Fenster ist eine eigene Compositor-Ebene
                 (`will-change: transform`). Ohne das brauchte das Aquarell-Theme mit zehn
                 Fenstern im Mittel 97 ms je Bild beim Ziehen (die Kantenfilter wurden ständig
                 neu gerechnet), mit Ebene 21 ms im Software-Renderer. Kontextmenüs werden
                 deshalb in den nächsten Theme-Bereich gehängt statt in das Fenster.
                 10. **Escape und Tab** in Dialogen hängen am Dokument, damit sie auch gehen,
                 wenn das fokussierte Element gerade verschwunden ist. Enter im PIN-Dialog wird
                 abgefangen, sonst träfe der Tastendruck den Standardknopf des Folgedialogs.
                 11. Symbol ROLLBACK im Pixel-Theme auf Hellcyan geändert (war auf dem blauen
                 Desktop kaum zu sehen).
Geprüft:         `npm run typecheck`, `lint`, `build`, `test` ohne Fehler. `npm run check:os` in
                 allen drei Themes: Boot per Taste überspringbar, Login mit Fehlerfällen, Desktop
                 mit 16 Symbolen, Fenster ziehen, Größe ändern, Mindestgröße, maximieren,
                 minimieren, Taskleiste folgt, Kürzel, PIN einmal pro Sitzung, Sperre nach drei
                 Fehlversuchen, `/auth`-Ablauf samt abgelaufenem Code, Theme-Wechsel mit offenen
                 Fenstern, Symbole ziehen und einrasten, Aufziehrahmen, Kontextmenüs, Lautstärke,
                 Tastatur im Startmenü, Abmelden, Herunterfahren, Zustände, Banner, kleiner
                 Bildschirm, reduzierte Bewegung. Kontrast und Schriftgröße auf jedem dieser
                 Screens gemessen (je Theme rund 410 Textstellen, keine unter 4,5:1).
                 Zehn Fenster beim Ziehen: Realistisch 16,7 ms, Pixel 16,7 ms, Aquarell 20,8 ms je
                 Bild im Mittel (Software-Renderer). `npm run check:styleguide` weiterhin grün.
                 Statischer Export unter `/vault/` im Panel geöffnet, ohne Funde.
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md
Commit:          siehe `git log --grep "Etappe 2"`
