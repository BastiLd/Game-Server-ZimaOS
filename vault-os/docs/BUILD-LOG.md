# BUILD-LOG

Bautagebuch des Prototyps VAULT-OS 95. Vorgabe ist `PLAN.md` (Abschnitt 14).
Nach jeder Etappe steht hier: fertig, offen, Entscheidungen, Credits, Commit.

## Etappenplan

| Etappe | Titel | Inhalt | Status |
| --- | --- | --- | --- |
| 0 | Fundament | Repo, Next.js, Playwright, Vitest, BUILD-LOG, CREDITS, Marke, Schriften | fertig |
| 1 | Design-System, Themes, Sound | Abschnitte 6 und 7, `/styleguide` | fertig |
| 2 | OS-Hülle | Boot, Login, Sicherheitsdialoge, Desktop, Taskleiste, Fenster-Manager, Registry (9.1 bis 9.7) | fertig |
| 3 | Daten und P0-Fenster in 2D | Abschnitt 5, MockProvider, 9.9 bis 9.12 | fertig |
| 4 | P1-Fenster | 9.14 bis 9.22, config.yml mit Sync | fertig |
| 5 | 3D-Archiv | 9.8, Abschnitt 10, Grafikschicht, Texturen | fertig |
| 6 | 3D-Replay | 9.13, Abschnitt 11, Welt, Choreografie, Kameras | fertig (Opus 5.5) |
| 7 | 3D-Themes, Sound, Leistung | Rest von Abschnitt 12, Sound-Durchgang, Budgets | fertig (Opus 5.5) |
| 8 | Plugin-Skelett und Doku | Abschnitt 13 | fertig (Opus 5.5) |
| 9 | P2, Querschnitt, Abnahme | 9.23, 9.24, Abschnitt 15, README | fertig (Opus 5.5) |
| 10 | Alpha-Release vorbereitet | statischer Export belegt, ALPHA-Kennzeichnung, Hinweise, DEPLOY.md (Auftrag vom 12.12.2026, nicht im Bauplan) | fertig (Opus 5.5) |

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

## Modellwechsel und Kennzeichnung

Etappe 0 bis 4 und Etappe 5 bis einschließlich Commit `ed07d24` hat
**Claude Fable 5.2** gebaut. Ab dem 11.12.2026, 05:24 Uhr, arbeitet auf
Wunsch des Auftraggebers **Claude Opus 5.5** weiter und kennzeichnet seine
Arbeit so:

- Commits von Opus 5.5 beginnen mit `[Opus 5.5]` und tragen den Trailer
  `Co-Authored-By: Claude Opus 5.5`.
- Einträge und Absätze in diesem Bautagebuch, die Opus 5.5 schreibt, sind mit
  **(Opus 5.5)** markiert. Unmarkierte Einträge stammen von Fable 5.2.
- Wer welche Datei zuletzt geändert hat, zeigt `git log --format='%h %s' -- <Datei>`.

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

## Etappe 3: Daten und P0-Fenster
Status:          fertig                          Datum: 2026-12-10
Plan:            1. Datenschicht nach Abschnitt 5: Typen, Zeit- und Zahlenformate, `DataProvider`,
                    `MockProvider` mit Seed, Hook `useQuery` mit den Zuständen loading, empty, error.
                 2. Mock-Daten des Falls: Spieler, Sitzungen, Item 4827-A mit Ereignissen, Chat,
                    Lockdown-Akte.
                 3. Vier Fenster in 2D: DNA_SUCHE (9.9), ONLINE_TRACKER (9.10), LOCKDOWN (9.11),
                    CHAT_INTERCEPT (9.12).
                 4. Einstiege `openReplay`, `openCase`, `openArchiveSearch` als feste Schnittstelle
                    für die Etappen 5 und 6.
                 5. Prüfskript `check:p0` mit allen Fixwerten, Vitest für die Daten, Screenshots.
Fertig:          Datenschicht in `src/data/`: Zeitstempel als Epoch-Millisekunden, Ausgabe über
                 `fmtClock`, `fmtDate`, `fmtDateTime` (TT.MM.JJJJ, 24 h), Dezimalzahlen mit Komma,
                 Koordinaten mit Punkt. `MockProvider` antwortet mit 150 bis 600 ms Verzögerung und
                 liefert Kopien; Zufall kommt aus einem festen Seed (mulberry32). `useQuery` trägt
                 die Zustände in den Fensterrahmen. DNA_SUCHE: Suche nach Nummer, Spieler oder
                 Koordinaten, Trefferliste, Item-Karte mit Zustand und Verzauberungen, Reiter
                 Lebenslinie (sechs Stationen plus Nebenereignisse), Karte (Wege, Orte, Legende),
                 Charge, Ereignisakte als Dialog mit Zeugenliste, Chat-Ausschnitt und den Knöpfen
                 „Im Replay ansehen" und „Akte öffnen". ONLINE_TRACKER: Abfrage nach Datum,
                 Zeitpunkt oder Zeitfenster, Protokollkopf, Tabelle mit online, JOINED, LEFT,
                 Zeitband über 24 h mit Marker (Klick und Pfeiltasten setzen die Zeit), Warnung bei
                 ungültiger Eingabe, leerer Tag. LOCKDOWN: Zielauswahl, Auslösen und Aufheben je
                 mit PIN und `/auth`, rotes Banner, Live-Verhör mit vorbereiteten Antworten,
                 Reiter Verhör-Archiv, Combat-Log und Protokoll des Falls 2026-LCK-0007.
                 CHAT_INTERCEPT: 13 Skriptzeilen wörtlich nach Bauplan plus 67 Füllzeilen, Farben
                 je Spieler, Kanäle Chat, Voice (nur Metadaten mit Pegelbalken) und System,
                 Filter, Suche mit Markierung, Zeitraum, Zeitstempel als Sprung in die Akte.
Offen:           Die Einstiege ins ARCHIV und ins REPLAY öffnen bis zu den Etappen 5 und 6 die
                 Platzhalterfenster; diese zeigen die übergebenen Angaben (Fall, Zeitraum,
                 Zeitpunkt, Kamera), damit die Übergabe schon jetzt prüfbar ist.
Entscheidungen:  1. **Zeit.** Alle Zeitstempel sind Epoch-Millisekunden in UTC, angezeigt mit fester
                 Wiener Winterzeit. Kein Zugriff auf die echte Uhr, auch nicht im Chat-Kopf.
                 2. **Ereignis #99402** ist das Ablegen; das Aufheben folgt 2,1 s später. Die
                 Ereignisnummern des Items laufen von 99399 bis 99404.
                 3. **Lebenslinie:** sechs Stationen als Karten, Nebenereignisse als kleine Marken
                 dazwischen. „Anzeigen" beim Folgeereignis öffnet dessen Akte.
                 4. **Ereignisakte als Dialog** über den Dialogdienst (`showPanel`), nicht als
                 eigenes Fenster; so bleibt es bei einem Fenster je Programm.
                 5. **Trefferliste zweizeilig** statt vierspaltiger Tabelle: Neben den Reitern
                 passten bei 1000 px Breite im Aquarell- und Pixel-Theme nicht alle vier Angaben.
                 6. **Charge:** Für ein Einzelstück zeigt der Reiter einen Hinweis und den Knopf
                 „Charge anzeigen" (verwandte Charge aus derselben Kiste, Nummern 99311 und 99342).
                 7. **Karte:** Ausschnitt wird aus Ereignissen und Wegen berechnet, Orte als
                 Buchstaben mit Legende, Personen in der Legende, ADMIN_01 als „außerhalb".
                 8. **Chat:** „etwa 60" Füllzeilen sind 67. Beitritts- und Abgangszeilen folgen aus
                 den Sitzungen; der verschwundene Admin hinterlässt keine. Zeitstempel sind nur
                 dort Verweise, wo es einen Fall gibt (SpielerX sonst auf 2026-PER-0031).
                 9. **Sitzungsbeginn** von SpielerA (00:03:10) und SpielerX (00:11:48) liegt früher
                 als zuerst angenommen, damit die Chargenzeiten 00:05:12 und 00:12:31 des Bauplans
                 in ihre Sitzungen fallen.
                 10. **Tracker** öffnet mit der Abfrage des Drehbuchs (07.12.2026, 17:20:00 bis
                 17:20:59). Andere Tage sind leer.
                 11. **Lockdown:** Auslösen und Aufheben verlangen beide PIN und `/auth`. Der
                 Zustand liegt in einem gemeinsamen Speicher, damit spätere Fenster (Alarme,
                 Spielerliste) ihn lesen können. Das Protokoll zeigt zuerst die historische Akte,
                 darunter die laufende Sitzung.
                 12. **Reiter-Baustein:** Der Inhalt eines Reiters scrollt jetzt in einer inneren
                 Fläche. Vorher wanderte der Rahmen mit dem Inhalt, und die Scroll-Position ging
                 von einem Reiter auf den nächsten über.
                 13. **Prüfmarke `data-app-ready`** im Fensterrahmen zeigt den Prüfskripten, dass
                 das nachgeladene Programm da ist. Die Sicherheitsprüfungen in `check:os` rufen
                 den Dialogdienst jetzt direkt auf und hängen nicht mehr an Platzhalterfenstern.
                 14. **Name „BlockBäcker"** bleibt, weil der Bauplan ihn so nennt.
                 15. Startgröße des Trackers 860×624 statt 860×600, damit die umbrochene Zeile
                 „Connection Lost (Timed out)" im Pixel-Theme ganz zu sehen ist.
                 16. **Screenshots mit Farbpalette.** Die Papierkörnung des Aquarell-Themes machte
                 jedes Bild rund 1,8 MB groß, der Ordner wäre bis Etappe 9 auf mehrere hundert MB
                 gewachsen. `shoot.mjs` speichert die PNGs jetzt als Palettenbild
                 (`scripts/lib/png.mjs`, über `sharp`, das Next.js ohnehin mitbringt; keine neue
                 Abhängigkeit). Alle bisherigen Bilder wurden so neu gespeichert: 102 MB werden zu
                 36 MB, im Vergleich nebeneinander ohne sichtbaren Unterschied.
Geprüft:         `npm run typecheck`, `lint`, `format:check`, `build` (auch mit
                 `VAULT_BASE_PATH=/vault`) ohne Fehler. `npm run test`: 8 Tests zur Datenschicht
                 (Tracker-Abfrage, leerer Tag, Ereignis #99402 mit +2,1 s und Zeugen, sechs
                 Stationen, Suche, Skriptzeilen und Zahl der Füllzeilen, fünf Spieler online,
                 Verhör). `npm run check:p0` in allen drei Themes: Fixwerte aller vier Fenster,
                 Ereignisakten #99401 bis #99403, Übergabe an Replay und Archiv, Karte, Charge,
                 Suche, Tracker mit Band, Zeitpunkt, leerem Tag und ungültigem Datum, Lockdown-Kette
                 (Abbruch, PIN, `/auth`, Banner, Antwort im Verhör, Aufheben), Chat (13 Zeilen
                 wörtlich, Farben, Pegel, Filter, Suche, Zeitraum, Sprung in die Akte) und
                 `?state=loading|empty|error` je Fenster. Kontrast und Schriftgröße: je Theme 2531
                 Textstellen, keine unter 4,5:1. `check:os` und `check:styleguide` weiterhin grün
                 (zehn Fenster beim Ziehen: Realistisch 16,7 ms, Pixel 16,7 ms, Aquarell 22,1 ms).
                 Suche nach deutschem Klartext in JSX außerhalb von `i18n/de.ts`: kein Treffer.
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md
Commit:          siehe `git log --grep "Etappe 3"`

## Etappe 4: P1-Fenster
Status:          fertig                          Datum: 2026-12-10
Plan:            1. `plugin/src/main/resources/config.yml` (Block aus 9.20) und Sync-Skript, das
                    daraus eine Datei für die Oberfläche erzeugt (13.4).
                 2. Gemeinsame Bausteine für die neuen Fenster: Seitenreiter, Schalter, Codezeile,
                    Liniendiagramm, Item-Symbole, Gelände-Generator.
                 3. Neun Fenster: SERVER_PANEL (9.14), SPIELER (9.15), KARTE (9.16), INVENTAR
                    (9.17), ROLLBACK (9.18), FORUM (9.19), EINSTELLUNGEN (9.20), ADMIN_TOOLS (9.21),
                    ALARME (9.22) mit Glocke und Meldungen in der Taskleiste.
                 4. Prüfskript `check:p1`, Screenshots aller Fenster in allen drei Themes.
Fertig:          **config.yml und Sync.** Die Datei liegt im Plugin-Ordner. `scripts/sync-config.mjs`
                 liest sie und schreibt `src/data/settings/config.generated.ts` (nicht eingecheckt);
                 es läuft vor `dev`, `build`, `lint`, `typecheck` und `test`. Ein kleiner
                 YAML-Leser (`data/settings/yaml.ts`) und das Schema (`schema.ts`) liefern
                 Schlüssel, Bereiche, Sperren, die 21 Rechte und die vier Rollen.
                 **SERVER_PANEL.** Kopfzeile mit Status, Laufzeit, Spielern, TPS, RAM, CPU und
                 Start, Stopp, Neustart, Kill. Reiter Konsole (laufendes Log, Filter, Stufe,
                 Befehle mit Tab-Vervollständigung, `list` antwortet), Ressourcen (vier Diagramme
                 mit Fadenkreuz, Netzwerk, Welten), Dateien (Baum, Liste, Kontextmenü, Editor mit
                 YAML-Hervorhebung und NBT-Editor als eigene Fenster), Backups (Liste, „Jetzt
                 sichern" mit Fortschritt, Wiederherstellen mit PIN und `/auth`) und Zeitpläne.
                 **SPIELER.** Liste der 14 Spieler mit Suche, Filtern und Sortierung; Akte mit den
                 Reitern Übersicht, Inventar, Sitzungen, Verwarnungen und Notizen, Akten und
                 Statistik; IP-Adresse erst nach PIN, Watchlist, Sanktionen, Sprung zur Karte und
                 ins Archiv.
                 **INVENTAR.** Spieler und Zeitpunkt (Live oder Snapshot), Rüstung, Inventar,
                 Hotbar, Zweithand und Endertruhe, DNA-Ecke und Chargenstreifen, Detailkarte mit
                 „Zeitleiste öffnen", Vergleich zweier Zeitpunkte mit markierten Unterschieden,
                 Eingriffe nur bei Live und laufendem Server.
                 **KARTE.** Canvas mit eigenem Gelände-Generator (`lib/terrain.ts`, einmal
                 berechnet), Zoom 0,5 bis 8 Pixel je Block, Verschieben, zehn Ebenen, drei Höhen
                 (Oberfläche, Tunnel Y 12, Nische Y -8), Personen, Marker mit Detailkarte, Zeitleiste
                 mit Wiedergabe, „Fall zeigen", „Ganze Karte", „Karte speichern" und Auswahlmodus
                 für ROLLBACK und ADMIN_TOOLS. Reiter Nether und Ende.
                 **ROLLBACK.** Warnband, Zeitraum, Region, Spielerfilter, Aktionsarten, Backup;
                 Vorschau nach 600 ms mit „6 Änderungen in 2 Chunks", Tabelle und Schichtansicht
                 vorher/nachher; Ausführen mit PIN und `/auth`, Fortschritt, 30 Sekunden
                 „Rückgängig machen"; leerer Bereich, zu großer Bereich, Server offline.
                 **EINSTELLUNGEN.** Acht Seiten: Radar und Replay, Item-DNA, Protokollierung,
                 Sicherheit (Sitzungen, 2FA, IP-Freigabe), Lockdown, Darstellung und Ton, Rollen und
                 Rechte (Matrix 21 × 4), config.yml (Vorschau mit markierten Zeilen, Kopieren).
                 Leiste unten mit Zahl der Änderungen, Verwerfen, Standardwerte, Speichern.
                 **ADMIN_TOOLS.** Sechs Karten (Vanish, Silent Chest, Inspect, Inventar ansehen,
                 Beobachten und Teleportieren, Rundnachricht) und das Audit-Log.
                 **ALARME.** Sieben Kanäle, Feed mit zehn festen Alarmen, Stufen- und Textfilter,
                 „Akte öffnen", „Replay", gelesen markieren, Test-Alarm; Meldungen unten rechts
                 (höchstens drei, sechs Sekunden, Zeiger hält an) und Zähler an der Glocke.
                 **FORUM.** Browser-Rahmen mit Adresszeile, Verlauf und Lesezeichen; Startseite mit
                 sieben Bereichen, Themenlisten mit Seiten, Themen mit Antworten, Zitat, Melden und
                 Moderationsleiste, Profile, Mitglieder, Suche, Regeln, Hilfe, neue Themen, 404.
Offen:           „Akte öffnen" und „Replay" führen weiter über die Einstiege aus Etappe 3 und
                 zeigen bis zu den Etappen 5 und 6 deren Platzhalter. Die Texte fürs Audit-Log
                 liegen bei ROLLBACK und EINSTELLUNGEN in den eigenen Textblöcken statt in
                 `de.audit`; das wird in Etappe 9 beim Querschnitt zusammengelegt.
Entscheidungen:  1. **Texte je Fenster.** `i18n/de.ts` bleibt die eine Quelle, die Blöcke der neuen
                 Fenster liegen in `i18n/p1/*.ts` und werden dort eingebunden.
                 2. **Editor und NBT-Editor** sind eigene Fenster in der Registry (ohne Symbol auf
                 dem Desktop), damit sie neben dem Panel stehen können.
                 3. **Kill** führt in den Zustand ABGESTÜRZT, von dort geht nur Start. Der
                 Serverzustand liegt in einem gemeinsamen Speicher; Taskleiste, Spieler, Inventar,
                 Rollback und Lockdown lesen ihn. `?server=offline` startet mit gestopptem Server.
                 4. **Backups:** sechs tägliche und ein manuelles („vor-rollback-test").
                 5. **`server-name`** steht nur in der config.yml-Ansicht, nicht als Einstellung.
                 6. **Sync:** Vor-Skripte in `package.json`, erzeugte Datei in `.gitignore`, das
                 Dockerfile des Panels kopiert die config.yml in die Bau-Stufe des Prototyps.
                 7. **Schriftgröße** (100, 110, 125 %) wirkt über einen Faktor in den Tokens;
                 „Reduzierte Bewegung" setzt zusätzlich ein eigenes Attribut, weil die
                 Systemeinstellung von der Seite aus nicht änderbar ist.
                 8. **Baukasten erweitert:** Auswahlfeld mit gesperrten Einträgen und Namen für
                 Vorlesehilfen, Zahlenfeld mit Fehlerzustand, Textfeld mit Verweis, Tabelle mit
                 Namen, Symbol „Schloss", Tooltip mit Ausrichtung links.
                 9. **Spielerdaten:** Spielzeit und Verwarnung von SpielerX stehen in den
                 Spielerdaten; der Zeitpunkt „nach Aufheben (bei SpielerY)" steht bei SpielerX in
                 der Liste. Für das Verlassen durch Zeitüberschreitung gibt es keinen Snapshot.
                 10. **Karte:** Die Zeitleiste beginnt bei 00:30:00 mit ganzem Weg, 1x ist
                 Echtzeit. Ein Klick auf die leere Karte setzt den Punkt für den Zeugenradius. Ein
                 Auswahlfeld „Marker wählen" macht die Marker per Tastatur erreichbar. Die Ebene
                 „Spieler live" zeigt bei gestopptem Server „Server offline". Zusätzliche Orte
                 Spawn und „Letzte Position SpielerY". Mindestgröße 820×520.
                 11. **Rollback:** Die Vorschau hat eine eigene feste Verzögerung von 600 ms. Ein
                 großer Bereich warnt nur. Leere Kästchen stehen für „vorher", gefüllte für
                 „nachher". Vorschau und Ausführen bleiben sichtbar, nur die Felder scrollen.
                 12. **Einstellungen:** „Standardwerte" setzt nur die gezeigte Seite zurück.
                 Darstellung und Ton gelten sofort und zählen nicht als ungespeichert. PIN nur,
                 wenn Sicherheit, Lockdown oder Rollen geändert wurden; hohe Rechte fragen vorher
                 nach. Einheiten stehen neben dem Zahlenfeld. Das 2FA-Muster ist ein eigenes, nicht
                 scanbares Beispielbild.
                 13. **ADMIN_TOOLS** bleibt bei 640×520 aus der Tabelle und scrollt. Inspect nutzt
                 die Blockänderungen des Rollbacks.
                 14. **Alarme:** Der Zähler an der Glocke kommt aus dem Alarmspeicher und ist bei 0
                 unsichtbar. Rechtsklick auf die Glocke schaltet „Nicht stören", derselbe Schalter
                 steht im Fenster. Der Test-Alarm landet in #system. „Akte öffnen" beim
                 Watchlist-Alarm öffnet die Personenakte.
                 15. **Forum:** eigener kleiner Router mit Verlauf. Fremde Adressen zeigen eine
                 Offline-Seite, es geht keine Anfrage hinaus. Fünf Themen je Seite. Eigene Beiträge
                 und Themen leben bis zum Neuladen der Seite; „Neu laden" im Browser holt die Daten
                 neu und behält sie. Bilder in Beiträgen sind prozedural gezeichnet.
                 16. **Lockdown-Liste** zeigt bei gestopptem Server „Server offline".
                 17. **Fehlertext-Farbe.** Rote Schrift auf Fensterfläche lag unter 4,5:1
                 (Realistisch 4,26, Aquarell 3,03, Pixel 3,34). Neuer Token `--c-error-text`
                 (#990000, #b3321f, #800000); `--c-error` bleibt für Flächen. Verzauberungen im
                 Inventar stehen auf einer Feldfläche.
                 18. **Seitenreiter:** Die feste Breite der Liste ist jetzt eine Mindestbreite, die
                 Liste wächst mit dem längsten Eintrag. Vorher schnitt das Pixel-Theme „Radar und
                 Replay" und „Darstellung und Ton" ab.
Geprüft:         `npm run typecheck`, `lint`, `format:check`, `test` (14 Tests, davon 6 zu config.yml,
                 Schema, Rechten und YAML-Leser) und `build` (auch mit `VAULT_BASE_PATH=/vault`,
                 danach im Panel unter `/vault/` geöffnet, keine fehlgeschlagene Anfrage) ohne
                 Fehler. `npm run check:p1` in allen drei Themes: Fixwerte aller neun Fenster
                 (Kopfzeile, `list`, sechs Rollback-Zeilen, neun Audit-Zeilen, zehn Alarme,
                 Forum-Bereiche), Aktionen mit PIN und `/auth`, „nicht verfügbar"-Dialoge,
                 config.yml-Vorschau, Matrix mit 84 Zellen (43 gesetzt, Administrator gesperrt),
                 Glocke, Meldungen und „Nicht stören", Forum-Routen samt fremder Adresse, und
                 `?state=loading|empty|error` für jedes Fenster. Kontrast und Schriftgröße: je
                 Theme 4059 Textstellen, keine unter 4,5:1. Karte beim Ziehen und Zoomen:
                 16,7 ms je Bild in allen drei Themes. `check:p0`, `check:os` und
                 `check:styleguide` weiterhin grün (zehn Fenster beim Ziehen: Realistisch 17,8 ms,
                 Pixel 17,4 ms, Aquarell 24,8 ms). `check:os` brach zweimal ab, weil die
                 Titelleiste beim Ziehen kurz keine Fläche meldete; danach sieben Läufe ohne
                 Befund. Die Ziehhilfe wartet jetzt bis zu drei Sekunden und meldet sonst den
                 Fensterzustand. Ursache nicht gefunden, in Etappe 9 noch einmal ansehen.
                 Suche nach deutschem Klartext in JSX außerhalb von `i18n/`: kein Treffer.
                 Alle Bilder in allen drei Themes angesehen; dabei im Pixel-Theme behoben:
                 abgeschnittene Seitenreiter, überlaufender Knopf und Auswahlfeld im Inventar,
                 Tooltip am linken Rand, Rollback-Knöpfe außerhalb des sichtbaren Bereichs.
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md
Commit:          siehe `git log --grep "Etappe 4"`

## Etappe 5: 3D-Archiv
Status:          fertig                          Datum: 2026-12-10 bis 2026-12-11
Gebaut von:      Teile A bis E Fable 5.2 (bis Commit `ed07d24`); Fehlersuche, Prüfung in drei
                 Themes, Teil F und alles unter „(Opus 5.5)" Opus 5.5.
Plan:            Reihenfolge der Teilschritte (bei Neustart beim ersten offenen weitermachen):
                 A. Daten: `data/archive.ts` (Typen `ArchiveFile`, `PageSpec` mit acht Seitentypen),
                    `data/mock/archive.ts` (37 Akten, vier Hauptakten ausgearbeitet, Rest aus dem
                    Seed), Provider-Methoden, Vitest.
                 B. Seiten: `archive3d/pages/layout.ts`, `render.ts`, `theme/pageTokens.ts`,
                    Lesemodus als HTML (`PageText.tsx`), Route `/styleguide/pages`.
                 C. Grafikschicht `theme/gfx/`: `capabilities.ts`, `quality.ts`, `registry.ts`,
                    `materials.ts` (Slots × Theme, prozedurale Texturen), `post/` (Ketten und eigene
                    Effekte), `shaders/`. `window.__gfx`.
                 D. Szene `archive3d/`: Raum, Schrank, Schubladen, Ordner, Schreibtisch, offener
                    Ordner mit Blättern (Vertex-Shader-Rolle), Kameras, Zustandsautomat im Store.
                 E. Fensterhülle `apps/archive/`: Menü, Werkzeugleiste, Overlay, Statusleiste,
                    PIN-Schranke, Replay-Knopf, 2D-Liste als Fallback.
                 F. Prüfskript `check:archive`, Screenshots nach 10.8, BUILD-LOG, Commit.
                 Festgelegt vor dem Bau: R3F-Canvas mit `frameloop="demand"`; Animationen als
                 zeitgesteuerte Übergänge in `useFrame`; Ordner einer geschlossenen Schublade sind
                 unsichtbar (Draw Calls); Tastatur über eine unsichtbare, fokussierbare Liste von
                 Schubladen und Ordnern; Post-Ketten als Komponenten von
                 `@react-three/postprocessing`; Auto-Messung der Qualität folgt in Etappe 7, hier
                 gelten Fähigkeitsprüfung, feste Stufen, die Wahl aus den Einstellungen und
                 `?quality=`.

Fertig:          **Daten.** 37 Akten in vier Schubladen (2025, 2026, PERSONEN, LOCKDOWN), vier
                 Hauptakten mit allen Seiten, acht Seitentypen (`PageSpec`), Suche über
                 Aktenzeichen und Item-ID (`data/archiveSearch.ts`), Provider `listArchive` und
                 `getArchiveFile`, 8 Vitest-Tests.
                 **Seiten.** Ein Zeichner (`archive3d/pages/render.ts`) für Blätter, Rückseiten,
                 Inhaltsverzeichnis und Stempel in drei Themes, Tokens in `theme/pageTokens.ts`,
                 HTML-Lesemodus aus denselben Daten (`PageText.tsx`), Route `/styleguide/pages`.
                 **Grafikschicht** `theme/gfx/`: Fähigkeitsprüfung, Qualitätsstufen (Aus,
                 Niedrig, Mittel, Hoch, Auto als Startstufe), Kontextzähler und `window.__gfx`,
                 MaterialLibrary (Slot × Theme), prozedurale Texturen, Post-Ketten (Realistisch:
                 Bloom, ACES, Vignette, Rauschen; Aquarell: ein eigener Effekt mit Kanten,
                 Wackeln, Posterize, Pigment, Halbton, Druckversatz, Papier; Pixel: Bayer und
                 EGA-16-Palette bei einem Drittel der Auflösung).
                 **Szene** `archive3d/`: Büro mit Schrank, vier Schubladen, Ordnern mit
                 Reitern und Trennkarten, Schreibtisch mit Lampe, Unterlage und Stempel;
                 Zustandsautomat aus 10.3 (Übersicht, Spähen, Schublade, Hover, Flug, Deckel,
                 Stempel, Blättern mit Eckenziehen, Lesen-Preset, Zurück) mit Zeitwerten aus
                 `dims.ts`; Seitenrolle im Vertex-Shader; Seiten-Cache.
                 **Fenster** `apps/archive/`: Menü, Werkzeugleiste mit Schublade und Suche,
                 Brotkrumen, Knöpfe, Tooltip, Tipp-Leiste, Replay-Knopf (3 s Fortschritt, dann
                 `openReplay`), Lesemodus als HTML, PIN-Schranke für PERSONEN und LOCKDOWN,
                 Tastatur (Tab, Pfeile, Enter, Escape, `/`), 2D-Liste bei „Aus", Hinweis bei
                 Kontextverlust, Einstieg über `openCase` und `openArchiveSearch`.
                 **Prüfskript** (Opus 5.5) `npm run check:archive` und `npm run shoot:pages`.
Offen:           Auto-Messung der Qualität, `/styleguide/gfx` mit Reglern und Sound-Durchgang
                 folgen in Etappe 7 (wie im Plan). Der Bodycam-Block der Post-Ketten gehört zum
                 Replay (Etappe 6). Higgsfield-Texturen: siehe Entscheidung 21.
Entscheidungen:  1. **Aufbau.** R3F-Canvas mit `frameloop="demand"`; die Rigs (Schrank, Büro,
                 offener Ordner) sind schlichte three.js-Klassen, ein `ArchiveController` mit
                 Zustandsautomat, zustand-Store und Zeitleiste treibt sie je Bild.
                 2. **Ordner** stehen schräg gestaffelt von vorne links nach hinten rechts, damit
                 „von links nach rechts sortiert" und „kippt nach vorne" beide gelten; die Reiter
                 wechseln links, Mitte, rechts.
                 3. **Aquarell-Kanten** aus dem Tiefenpuffer allein statt Sobel auf Tiefe und
                 `NormalPass`: dieselben Linien ohne zweites Zeichnen der Szene, und die im
                 Vertex-Shader gerollten Blätter wären im Normalen-Pass flach.
                 4. **Blättern** mit einem Pool von fünf Blättern; der linke Stapel ist eine
                 feste Fläche mit leerer Rückseite. Der Stempel fliegt beim ersten Öffnen einer
                 Sitzung als eigene Fläche ein und steht danach in der Seitentextur.
                 5. **Reduzierte Bewegung und Niedrig:** alle Übergänge 0 ms mit 150 ms
                 Überblendung aus einem Bild der Leinwand.
                 6. **Seiten-Cache:** 24 Seiten je Theme bei Mittel und Niedrig, 10 bei Hoch
                 (2048 × 2896 px je Seite).
                 7. **PIN** einmal je Sitzung und Schublade.
                 8. **Schalter:** `?quality=` wirkt in jedem Build, `window.__gfx` nur mit
                 `?debug`, `window.__archive` nur im Entwicklungsmodus.
                 9. **Licht:** Schatten wirft eine Deckenleuchte (Spot, 1024er Karte); der Neon
                 ist im Realistisch-Theme ein RectAreaLight; die Lampe ist ein Spot ohne
                 Schatten; Pixel nutzt Punktlichter. Das realistische Blatt ist dunkler als seine
                 Textur (`#a6a6a6`), sonst brennt es unter der Lampe weiß aus.
                 10. **Zeitleiste weckt die Szene** (`Timeline(wake)`): ein Übergang, der nach
                 einem `await` startet, kam nach dem letzten Bild und blieb sonst stehen.
                 11. (Opus 5.5) **Trennkarten-Reiter** stehen auf der Seite, auf der der Reiter
                 des nächsten Ordners nicht steht; vorher verdeckte ITEM-DNA den ersten Ordner.
                 Schubladenschilder auf 0,272 × 0,068 m vergrößert (Halter mit), der Stahl
                 bleibt bei den Werten aus 12.4.
                 12. (Opus 5.5) **Aquarell-Kanten, Ursache der Flecken:** Der Tiefenpuffer wird
                 ohne Filter gelesen. Ein Schritt von 1,5 px wurde links zu 1 px und rechts zu
                 2 px, die beiden Steigungen wichen um die Hälfte ab, und das Wackeln schob das
                 Rundungsmuster als Tintenflecken über Tischplatte, Boden und das umblätternde
                 Blatt. Jetzt wird auf ganze Pixel gerastert, und das Maß ist pro Richtung der
                 größere Wert aus Knick (Winkeländerung der Fläche, `atan` der Steigung) und
                 Sprung (Verhältnis der Steigungen), mit einer Untergrenze für die Rundung des
                 Puffers (`depthNoise`).
                 13. (Opus 5.5) **Posterize nur auf die Helligkeit.** Je Kanal gerundet wurde das
                 weiche Licht an der Wand zu rosa, gelben und lila Flecken. „Palette in 6 Stufen
                 gerundet" (12.2) gilt damit für die Helligkeit, der Farbton bleibt.
                 14. (Opus 5.5) **Wackeln langsamer im Raum:** ein Rauschtexel deckt etwa 40 px,
                 die Linien schwingen statt auszufransen; bei 3 px je Texel war die Schrift auf
                 den Reitern nicht mehr lesbar.
                 15. (Opus 5.5) **Aquarell-Licht:** Umgebung 1,1 statt 1,6, Decke 20 statt 30,
                 Lampe 0,25 statt 1,5; Wandwäschen schwächer (getöntes Papier aus 12.4). Das
                 Aquarell-Blatt bekommt wie das realistische einen Grundton (`#c4c4c4`).
                 16. (Opus 5.5) **Pixel-Theme im Lesen-Preset:** Abnahme C3 verlangt lesbare
                 Seiten in allen Themes. Bei einem Drittel der Auflösung wird die Schrift zu
                 Rauschen, darum zeichnet das Lesen-Preset mit Pixelfaktor 1; Schrift und
                 Palette des Blatts bleiben Pixel.
                 17. (Opus 5.5) **Tiefe Links** kommen als Fensterparameter (`openCase`,
                 `openArchiveSearch`), nicht über die Adresse der Seite; das Prüfskript nutzt
                 denselben Weg.
                 18. (Opus 5.5) **`timeScale`** am Controller: Das Prüfskript hält die Zeit an,
                 um das Bild „Blättern mitten in der Bewegung" sicher zu treffen.
                 19. (Opus 5.5) **Fremde Konsolenmeldungen**, die das Prüfskript übergeht: „GPU
                 stall due to ReadPixels" (nur der Software-Renderer der Bauumgebung) und die
                 Warnung „THREE.Clock … deprecated", die react-three-fiber 9.8 selbst auslöst.
                 Eigene Fehler und Warnungen zählen weiter.
                 20. (Opus 5.5) **Tastatur:** Der Tastenhörer hängt am Fenster, sobald die
                 Szene steht, und der Fokus kehrt ins Fenster zurück, wenn ein fokussierter
                 Listeneintrag mit seiner Ebene verschwindet (vorher gingen Pfeiltasten nach
                 dem Öffnen eines Ordners verloren). Diese beiden Korrekturen hat noch Fable 5.2
                 gemacht, geprüft hat sie Opus 5.5.
                 21. (Opus 5.5) **Higgsfield:** keine Erzeugung. 12.1 sagt, für die 3D-Looks
                 entstehen alle Texturen im Code, und die prozeduralen Stahl-, Papier- und
                 Pappe-Texturen tragen in allen drei Themes. Die Prioritäten aus Abschnitt 8
                 werden in Etappe 7 beim Leistungs- und Look-Durchgang noch einmal abgewogen.
Geprüft:         (Opus 5.5) `npm run typecheck`, `lint`, `format:check`, `test` (22 Tests, davon 8
                 zum Archiv). `npm run check:archive` in allen drei Themes: sieben Zustände aus
                 10.8 als Bilder, Tooltip, Stempel, Blättern, Lesen-Preset, Lesemodus mit Seite 5,
                 PDF-Export „nicht verfügbar", Escape bis zur Übersicht, Suche `88492` mit
                 Leuchten und Enter, Suche ohne Treffer, PIN für PERSONEN und LOCKDOWN, alle 37
                 Ordner erreichbar, Replay-Knopf öffnet nach dem Fortschritt das Replay. Draw Calls
                 bei Hoch höchstens 70 (Realistisch), 54 (Aquarell), 31 (Pixel), Budget 120.
                 Nur im ersten Theme: alle Seiten der Hauptakten umgeblättert (auch PIN-Akten),
                 30 schnelle Öffnen-Schließen-Durchgänge (Texturen 38 → 36, Geometrien 36 → 36,
                 Heap 41,5 → 38,8 MB), `?quality=aus` zeigt die 2D-Liste ohne Leinwand,
                 `niedrig` und `mittel` blättern, minimiert zeichnet die Szene kein Bild,
                 Themewechsel bei offenem Ordner behält Zustand und Akte.
                 `VAULT_BASE_PATH=/vault npm run build` ohne Fehler; den Export unter `/vault/`
                 ausgeliefert und das Archiv bis zum offenen Ordner bedient: keine fehlgeschlagene
                 Anfrage, keine Konsolenmeldung, `window.__archive` und `window.__gfx` fehlen im
                 Build wie vorgesehen. `check:styleguide`, `check:os`, `check:p0` und `check:p1`
                 grün (zehn Fenster beim Ziehen: Realistisch 17,0 ms, Pixel 16,9 ms, Aquarell
                 26,3 ms; Karte 16,7 ms in allen Themes). Dafür angepasst (Opus 5.5): P0 und P1
                 warteten noch auf den Archiv-Platzhalter aus Etappe 3 und warten jetzt, bis das
                 echte Archiv die Akte zeigt (`scripts/lib/console.mjs`, `waitForArchiveCase`);
                 die Liste fremder Konsolenmeldungen aus Entscheidung 19 gilt in allen
                 Prüfskripten. Suche nach deutschem Klartext in JSX außerhalb von `i18n/`: kein
                 Treffer. Alle 21 Archivbilder und die drei Seitenbilder angesehen.
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md
Commit:          siehe `git log --grep "Etappe 5"`

## Etappe 6: 3D-Replay
Status:          fertig                          Datum: 2026-12-11
Gebaut von:      Opus 5.5 (ganze Etappe, alle Commits `[Opus 5.5] Etappe 6 …`)
Plan:            (Opus 5.5) Reihenfolge der Teilschritte (bei Neustart beim ersten offenen
                 weitermachen):
                 A. Daten: `getReplay(caseId)` im Provider (Fenster, Wegpunkte aus 5 und 11.5,
                    Ereignisse, Regie, Chat), Zeit `t` in ms seit 00:00 des Falltags.
                 B. Welt `replay3d/world/`: `generate.ts` (Voxel 68 × 68 × 88 aus Seed 88492),
                    `mesh.ts` (16er-Chunks, AO, Blocklicht, Himmelslicht), `atlas.ts`, `sky.ts`,
                    Hohlraumkanten für den Röntgenblick.
                 C. Figuren und Item `replay3d/players/`: Skins je Theme, ein SkinnedMesh je
                    Figur (sechs Knochen), prozedurale Gangarten, Schaufel als extrudierte Grafik.
                 D. Choreografie `replay3d/choreo/`: `paths.ts`, `generate.ts` (250-ms-Samples),
                    Zustände von Item, Tür, Lampe, Signalen, Regie und Zeugenradar, Vitest.
                 E. Kameras `replay3d/cameras/`: POV, Bodycam (Post-Effekt), Drohne, Frei, Marker,
                    Auto-Regie, Röntgenblick.
                 F. Fenster: Werkzeugleiste, Zeitleiste, Transport, Seitenpanel, Ebenen, HUDs,
                    Tasten, Töne, `window.__replay`.
                 G. Effekte (Partikel, Käfig, Schallwelle, Etiketten), Zustände, 2D-Fallback,
                    Kontextverlust, reduzierte Bewegung.
                 H. Prüfskript `check:replay` (24 Bilder, Assertions, 100 Sprünge, 20 Zyklen,
                    Budget), Stufen Hoch, Mittel, Niedrig.

Fertig:          **Daten und Welt.** `getReplay` liefert Fenster, Wegpunkte, Ereignisse, Regie,
                 Chat, Stimmen und die beiden festen Radartabellen. Die Blockwelt (Hütte mit
                 Truhe, Mine, Rampe, Tunnel, Kolbentür, Stolperdraht, Kammer mit Lava, Lauscher-
                 Nische, Redstone-Schacht) entsteht aus Seed 88492, 16er-Chunks mit AO,
                 Blocklicht und Himmelslicht, Atlas je Theme, Himmel, Hohlraumkanten.
                 **Figuren und Item.** Fünf Skins nach Abschnitt 5 je Theme, ein SkinnedMesh je
                 Figur, Gangarten (Stehen, Gehen, Sprinten, Schleichen, Eingefroren), Gesten,
                 Schaufel mit Effizienz-Schimmer, Spurenobjekte (Truhe, Hebel, Lampe, Leitung,
                 Draht, Kolben, Schild), Effekte (Funken, Staub, Rauch, Käfig, Auflösen, Wellen).
                 **Choreografie.** 250-ms-Samples aus den Wegpunkten, Zustände von Item, Tür,
                 Lampe, Signalen und Käfig als reine Funktionen der Zeit, Zeugenradar, 9 Tests.
                 **Engine und Kameras.** `ReplayEngine` mit Store, Wiedergabe (Tempi,
                 Auto-Zeitlupe, Schleife), Auto-Regie nach der Tabelle aus 11.5, fünf Kameras
                 (POV mit Arm und Hotbar, Bodycam als eigener Post-Pass, Drohne mit Feder und
                 Kugeltest, Freie Kamera mit Capture-Modus, Marker-Kamera mit Orbit und Anflug),
                 Röntgenblick in fünf Schritten mit Schnitt Y, Ebenen N T C V E I R S G H,
                 eigene Marker (höchstens 20), Tastatur nach 11.7.
                 **Fenster** `apps/replay/`: Werkzeugleiste, Zeitleiste (Spuren, Rauten,
                 Sprechblasen, Stimmbalken, Lockdown-Band, Zoom, Schleife), Transport,
                 Seitenpanel (Ereignisse, Zeugen mit Radarscheibe, Spieler, Marker, Info), HUDs je
                 Kamera, Zustände Laden, Keine Daten und Fehler, 2D-Ansicht ohne WebGL,
                 Wiederherstellen nach Kontextverlust, Pause bei minimiertem Fenster oder
                 verborgenem Tab, `window.__replay` mit `?debug`.
                 **Prüfskript** `npm run check:replay`: die 24 Bilder aus 11.10 plus Zustände und
                 2D-Ansicht, alle Zusicherungen aus 11.10 (Tür, Item, Halter, Lockdown,
                 Zerstörung, beide Zeugentabellen im Textvergleich, Länge 08:45, „Keine Daten"),
                 100 zufällige Sprünge mit Kamera- und Röntgenwechsel ohne Konsolenfehler,
                 20 Zyklen Öffnen und Schließen (Geometrien und Texturen gleich, ein Kontext),
                 Budget bei Hoch (höchstens 98.574 Dreiecke und 118 Draw Calls gemessen, erlaubt
                 150.000 und 250), Pixel-Theme 100 % EGA-Farben im 3D-Bild.
Offen:           Auto-Messung der Qualität, `/styleguide/gfx` und der Sound-Durchgang gehören zu
                 Etappe 7 (wie im Plan). Die Stufen Mittel und Niedrig sind gebaut (Lichter,
                 Partikel, Chunks um die Kamera), ihr Feinschliff folgt mit der Auto-Messung.
Entscheidungen:  (alle Opus 5.5)
                 1. **Wegpunkte** bekommen zusätzliche Samples genau zu den Wegpunkt- und
                 Ereigniszeiten, damit die Prüfung auf 0,05 Blöcke ohne Rundung hält.
                 2. **Geometrie** frei nach 11.3, Orte aus Abschnitt 5 verbindlich: Torpfosten bei
                 Z -24, versenkter Weg, Kolbentür als Durchgang 1 × 2 mit zwei Kolben. Figuren bei
                 Z -14,0 berühren die Tunnelwand (die Daten verlangen genau diese Linie).
                 3. **Chunk-Meshes** je Spalte; opake Blöcke unter Y 56 liegen in einem eigenen
                 Mesh („deep"), nur die Oberfläche wirft den Mondschatten (Dreiecksbudget). Das
                 Meshing (rund 265 ms) läuft einmal nach dem Laden im Hauptthread; `check:os`
                 misst das Fensterziehen deshalb erst, wenn REPLAY.exe fertig gebaut hat.
                 4. **Lampe** als echtes Punktlicht im Pool der acht Lichter. Eigenlicht der
                 Figuren 2,6 Blöcke über dem Boden und weich (1,6), damit der Kopf nicht
                 ausbrennt.
                 5. **Röntgen**: Silhouetten mit abgeschaltetem Tiefentest und einem CPU-Sichttest
                 je Figur statt `GreaterDepth`, denn im Röntgenblick ist das deckende Gelände
                 ausgeblendet und der Tiefenpuffer leer. Der Schnitt Y wirkt nur bei
                 eingeschaltetem Röntgen. Das Blockraster der Geisterflächen blendet aus, wo ein
                 Block nur wenige Pixel breit ist; im Pixel-Theme ist die Screen-Door blau
                 (`#5555FF`) mit cyanfarbenen Linien.
                 6. **Regie**: ein Regiepunkt setzt das Röntgen auf seinen Wert oder auf aus.
                 7. **Drohne und Marker-Kamera** suchen in einer Ecke zuerst Platz unter anderen
                 Winkeln um das Ziel (bis 180°) und rücken erst dann näher; der gefundene Winkel
                 bleibt, solange er Platz hat. Eine Figur, in der die Kamera steckt, wird
                 ausgeblendet.
                 8. **Beschriftungen**: N an zeigt Namensschilder durch Wände, N aus nur
                 unverdeckte. Ereignis-Pins nur in Marker- und Freier Kamera und nur ±10 s um den
                 Playhead, durch Wände nur im Röntgenblick; eigene Marker immer.
                 9. **Bodycam** als eigener `EffectPass` am Ende jeder Kette; Realistisch
                 Niedrig behält einen Composer für ACES und Bodycam. Der Pass läuft auch bei
                 anderen Kameras mit (ausgeschaltet ist er ein Kopierpass), weil ein deaktivierter
                 letzter Pass nicht mehr auf den Bildschirm zeichnet.
                 10. **Qualität** gilt je Fenster (Start aus den Einstellungen).
                 11. **Laden**: aus einer Akte geöffnet (Fall ohne Zeitangaben) entfällt die
                 Ladekarte, wie 11.9 es verlangt.
                 12. **„Gesamten Fall zeigen"** erweitert das Fenster auf die Daten, ohne den Fall
                 zu wechseln.
                 13. **Inventar**: das Item von SpielerY liegt in „Inventar-Slot 12" und erscheint
                 deshalb nicht in der Hotbar der POV.
                 14. **AppFrame** bekam `ownStates`: REPLAY.exe zeichnet `?state=` selbst (Karten
                 im Viewport, Skelette für Panel und Zeitleiste). Registry: Mindestgröße
                 900 × 560.
                 15. **Pixel-Theme lesbar**: Atlas in 2 × 2-Texel-Zellen gedithert (ein Schachbrett
                 pro Texel wurde in der Ferne zu Rauschen), Fackel- und Blocklicht blassgelb statt
                 EGA-Gelb, Skins vor dem EGA-Schnitt kräftiger, Figuren mit etwas Eigenleuchten.
                 16. **Aquarell**: die Posen auf Zwei laufen mit 12 Bildern je Sekunde nur im
                 aktiven Fenster; ein Replay im Hintergrund zeichnet nur bei Änderungen.
                 17. **Zeugentabelle**: Status wie in Abschnitt 5 („SNEAKING, [IN HÖRWEITE –
                 POTENZIELLER LAUSCHER]", Hinweis zum Höhenfenster in Klammern).
                 18. **Choreografie** entsteht im Browser aus den Wegpunkten (kein Datenblob),
                 die Sichtlinie zählt ab 8 Erdblöcken als „Erde dazwischen".
                 19. **HUD**: während des Lockdown-Banners rückt die obere HUD-Zeile darunter.
Prüfung:         typecheck, lint (`--max-warnings 0`), build, 31 Vitest-Tests, `check:replay`,
                 `check:p0` (Einstieg aus der Ereignisakte prüft jetzt das echte Replay),
                 `check:os` grün. Alle 24 Replay-Bilder und die Zustandsbilder angesehen.
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md (Zeilen „REPLAY")
Commit:          siehe `git log --grep "Etappe 6"`

## Etappe 7: 3D-Themes, Sound und Leistung
Status:          fertig                          Datum: 2026-12-11
Gebaut von:      Opus 5.5 (ganze Etappe, Commit `[Opus 5.5] Etappe 7 …`)
Plan:            (Opus 5.5) Teilschritte, bei Neustart beim ersten offenen weitermachen:
                 A. Qualität mit Auto-Messung (12.8). B. Themewechsel im laufenden 3D (12.7)
                 mit `check:themes`. C. `/styleguide/gfx` mit Reglern. D. Sound-Durchgang
                 (Abschnitt 7). E. Leistung (Abschnitt 3). F. Durchsicht aller Fenster in drei
                 Themes, fehlende Zustände, Kontextverlust (12.9), INDEX vollständig.

Fertig:          **Qualität.** `theme/gfx/autoQuality.ts`: Ladetest über 30 Bilder (die ersten
                 3 tragen die Shader-Kompilierung und zählen nicht), Mittel über 60 ms schaltet
                 3D für die Sitzung ab (2D-Ansicht). Auto misst nach 1 s Aufwärmen 2 s lang und
                 senkt bei über 22 ms eine Stufe, nie unter Niedrig und nie wieder hoch; 3 s
                 Pause nach Themewechsel, Kameraschnitt und Phasenwechsel des Archivs. Die Stufe
                 gilt je Fensterart für die Sitzung. `?quality=` schaltet Auto und Ladetest ab.
                 **Themewechsel.** `check:themes`: ARCHIV (Akte 2026-ITM-88492, Seite 2) und
                 REPLAY (00:33:40.412, Drohne auf SpielerX) offen, zehn Wechsel über den Tray,
                 `renderer.info.memory` ab dem zweiten Besuch je Theme konstant, Kamera,
                 Playhead, Schublade, Ordner und Seite unverändert.
                 **Shader vorab.** `theme/gfx/compile.ts`: nach dem Aufbau und nach jedem Theme-
                 oder Stufenwechsel werden alle Materialien der Szene kompiliert, auch die
                 verborgenen (Röntgen-Geist, Silhouetten, Glühen): mit `compileAsync`, wo der
                 Browser `KHR_parallel_shader_compile` hat, sonst sofort mit `compile` (ohne die
                 Erweiterung warnt three bei `compileAsync` in der Konsole).
                 **`/styleguide/gfx`** (nur `npm run dev`, im Build ein Hinweis): je Theme eine
                 kleine Leinwand mit Stahlkasten, Atlas-Würfel, Figur (SpielerX) und Glasscheibe
                 vor Wand und Boden, Materialien aus denselben Bibliotheken wie die Fenster,
                 Stufe Hoch, Regler für alle Werte aus `post/config.ts` (`POST_TUNING`) plus
                 Pixelfaktor, Zurücksetzen. Die Ketten nehmen die Werte als `tune` an.
                 **Glas nach 12.4** als eigenes Material (`ReplayMaterials.glass`): Realistisch
                 Standard 25 % ohne Transmission, Aquarell Toon 30 % mit Tintenrahmen, Pixel
                 Screen-Door (Bayer 50 %).
                 **Sound.** Jeder Sound aus Abschnitt 7 hängt an seiner Aktion. Neu: REC-Piep
                 der Bodycam alle 30 s Wiedergabe, Kamerawechsel piept auch bei Pause, Blättern
                 per Ziehen raschelt je Fünftel der Bewegung und zum Schluss so lange wie der
                 Rest der Drehung, Tippen im Konfig-Editor. Lautstärken angeglichen (siehe 5.).
                 **Leistung.** 3D-Szenen per `next/dynamic` ohne SSR, kein Seitenaufruf lädt
                 three.js vorab (`npm run sizes` prüft das). Größen siehe unten.
                 **Zustände und Kontextverlust.** `check:states`: ARCHIV in Laden, Leer, Fehler
                 und als 2D-Liste, REPLAY als 2D-Ansicht, beide Fenster verlieren den WebGL-
                 Kontext (WEBGL_lose_context) und bauen ihn wieder auf, Akte, Seite, Playhead
                 und Kamera bleiben; reduzierte Bewegung: ein ruhendes Aquarell-Replay zeichnet
                 in 3 s 0 Bilder (ohne: 18 Bilder, Posen und Linien auf Zwei).
                 **Durchsicht.** Alle Fenster in allen drei Themes über Kontaktbögen angesehen.
                 `docs/screenshots/INDEX.md` hat keine leere Zelle mehr.

Größen:          (`next build` von Next.js 16 druckt keine Größen mehr, `npm run sizes` liest
                 `out/`; gzip Stufe 9)
                 | Seite | JS beim Laden | gzip |
                 | --- | --- | --- |
                 | `/` (OS) | 837,9 KB | 269,7 KB |
                 | `/styleguide/` | 698,5 KB | 218,8 KB |
                 | `/styleguide/gfx/` | 646,8 KB | 205,4 KB |
                 | `/styleguide/pages/` | 717,7 KB | 231,6 KB |
                 3D-Chunks, erst beim Öffnen von ARCHIV oder REPLAY geladen: 3 Chunks mit
                 1.054 KB roh, 289 KB gzip (three.js, postprocessing, react-three-fiber).
                 Export gesamt 3.570 KB (55 JS-Chunks mit 2.733 KB roh und 868 KB gzip), davon
                 Schriften und Medien 581 KB.
                 Abhängigkeiten über 5 MB (Installationsgröße): `three` 24 MB (vom Bauplan
                 vorgegeben, im Bundle rund 730 KB roh), `next` 217 MB und `react-dom` 7,9 MB
                 (Framework). Entwicklung: `typescript` 24 MB, `playwright-core` 14 MB (die
                 Prüfskripte nach Abschnitt 14). In dieser Etappe kam keine Abhängigkeit dazu.

Entscheidungen:  1. **Theme-Tausch am Anfang des Übergangs** statt in der Mitte (12.7): alle drei
                 Übergänge sind bei 0 % am deckendsten, der Tausch und die Kompilierung liegen
                 so ganz unter dem Overlay. Ein getrenntes `renderer.compile` vor dem Tausch
                 entfällt, `compileAsync` läuft direkt danach.
                 2. **Auto-Messung bei `frameloop="demand"`**: Abstände über 250 ms sind Leerlauf
                 und keine Bildzeit, unter 8 Messwerten im Fenster wird nicht geurteilt.
                 3. **Styleguide-Leinwände** zählen nicht zu den zwei Kontexten aus 12.9 (die
                 Grenze gilt für die Fenster des OS) und melden sich nicht bei `__gfx` an.
                 4. **Glasblöcke der Replay-Welt** (Hüttenfenster) bleiben Atlas-Kacheln im
                 Chunk-Mesh: ein eigenes Glasmaterial dort hieße eigene Meshes je Chunk und mehr
                 Draw Calls; die Kachel ist je Theme gemalt. Das 12.4-Glas zeigt der Styleguide.
                 5. **Lautstärken**: gemessen wird das RMS der lautesten 50 ms je Rezept
                 (`engine.measureAll`), jedes Theme wird höchstens 8 dB zur Mitte der drei
                 verschoben (`LEVEL_TRIM_DB` in `audio/recipes.ts`), damit weiche und harte
                 Varianten ihren Charakter behalten. Größter Abstand jetzt 4,4 dB (Blättern),
                 `check:styleguide` erlaubt 6 dB.
                 6. **REC-Piep** zählt Wanduhrzeit der Wiedergabe mit Kamera 2, nicht Replay-Zeit
                 (bei Tempo 8 würde er sonst alle 4 s piepen).
                 7. **Pixel-Atlas**: Farben vor dem EGA-Schnitt um den Faktor 1,6 gesättigt (ohne
                 Aufhellung). Erde landete vorher auf Grau statt auf EGA-Braun, ein Grasblock sah
                 aus wie Stein.
                 8. **Kontextverlust**: Beim Wiederaufbau verlor das alte Canvas beim Aushängen
                 seinen Kontext ein zweites Mal; das Overlay blieb stehen und das Replay zählte
                 zwei Fehlschläge je Verlust. `theme/gfx/context.ts` ignoriert diesen zweiten
                 Verlust und gibt den alten Kontext vor dem Neuaufbau frei (keine Warnungen
                 „object does not belong to this context"). Das Replay-Overlay deckt jetzt auch
                 Namensschilder und HUD ab.
                 9. **`__gfx.info()`** liefert zusätzlich `frames` (gezeichnete Bilder seit dem
                 Anmelden), damit die Prüfung Leerlauf-Zeichnen messen kann.
                 10. **Durchsicht**: Die Bilder „Fenster" aus Etappe 2 zeigten noch die
                 Platzhalter von LOCKDOWN und CHAT_INTERCEPT und sind neu aufgenommen. Der
                 Realistisch-Stahl wirkt im Styleguide dunkler als im Büro, weil die Vignette
                 (Archivwert 0,7) den linken Rand abdunkelt; so gewollt. Das Pixel-Archiv ist
                 grell (Holz, Matte, Wand in EGA-Farben mit Dither), das ist der Look aus 12.2.
                 11. **Higgsfield** (aus Etappe 5, Entscheidung 21, neu abgewogen): weiter keine
                 Erzeugung. Abschnitt 8 erlaubt sie nur bei klarem Qualitätsgewinn. Stahl,
                 Aktenpapier, Manila und Aquarellpapier tragen als Canvas-Texturen in allen
                 drei Themes (Kontaktbögen der Durchsicht), ein Foto-Material passte nur zum
                 Realistisch-Theme. Die Sounds sind vollständig synthetisiert und angeglichen.
Prüfung:         typecheck, lint (`--max-warnings 0`), `format:check`, build, 39 Vitest-Tests
                 (neu: 5 zur Auto-Messung, 3 zu den Replay-Tönen). Neue Prüfskripte grün:
                 `check:themes` (10 Wechsel, Speicher ab Runde 2 konstant), `check:gfx` (drei
                 Leinwände, Pixel 100 % EGA, Regler wirken), `check:states` (Zustände, 2D,
                 Kontextverlust, reduzierte Bewegung), `npm run sizes`. Erneut grün nach den
                 Änderungen: `check:replay` (Pixel: 100 % EGA, höchstens 62.592 Dreiecke und 69
                 Draw Calls, 20 Zyklen mit einem Kontext), `check:archive` (Realistisch, höchstens
                 70 Draw Calls), `check:os` in allen Themes (Ziehen im Mittel 17,3 / 22,6 /
                 17,3 ms), `check:styleguide` (Abstand der Lautstärken höchstens 4,4 dB).
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md (Zeilen „Etappe 7")
Commit:          siehe `git log --grep "Etappe 7"`

## Etappe 8: Plugin-Skelett und Doku
Status:          fertig                          Datum: 2026-12-11
Gebaut von:      Opus 5.5 (ganze Etappe, Commit `[Opus 5.5] Etappe 8 …`)
Plan:            (Opus 5.5) A. Paper-Version und Java-Version von der Seite Project setup
                 der Paper-Doku holen. B. Gradle-Dateien, `plugin.yml`, Wrapper. C. Alle Klassen
                 aus 13.1 als Skelett (Javadoc deutsch, Rumpf wirft „Skelett, noch nicht
                 umgesetzt"), Records mit den Feldern aus DB-SCHEMA. D. `docs/DB-SCHEMA.md` mit
                 Mermaid-Diagramm und `db/V001__init.sql`. E. `docs/ARCHITEKTUR.md` mit 13
                 Entscheidungen und fünf Zusatzteilen. F. `plugin/README.md`. G. Prüfung 13.7
                 als Skript `check:plugin`, BUILD-LOG, Commit.

Fertig:          **Plugin-Ordner** nach dem Baum aus 13.1: `settings.gradle.kts`, `build.gradle.kts`
                 (Java, `compileOnly` auf `paper-api`, Repositories `mavenCentral()` und Paper,
                 Toolchain liest `javaVersion`), `gradle.properties`, Gradle-Wrapper 9.9.4
                 (`gradle wrapper`), `plugin.yml` wie in 13.2, 25 Klassen in den 13 Paketen.
                 **Versionen** von docs.papermc.io, Seite Project setup (gelesen 11.12.2026):
                 `paperVersion=26.3.build.+`, `javaVersion=25` („Java 25 and above“); Seite
                 plugin.yml: `api-version: '26.3'` (gültig 1.13 bis 26.3).
                 **Klassen**: Jede beginnt mit deutschem Javadoc (Zweck, Config-Schlüssel,
                 Tabellen), 54 öffentliche Methoden als Signaturen, deren Rumpf
                 `UnsupportedOperationException("Skelett, noch nicht umgesetzt")` wirft.
                 `ItemDna`, `LogEntry`, `RadarQuery` sind Records mit den Feldern aus DB-SCHEMA.
                 `VaultLogPlugin` ist die einzige Klasse mit Verhalten: `saveDefaultConfig()`,
                 eine Logzeile, `/vaultlog` antwortet „Skelett, noch keine Funktion.“
                 **Schema**: `docs/DB-SCHEMA.md` (Mermaid-erDiagram der sechs Kern-Tabellen,
                 Regeln, Übersicht, jede Tabelle mit Spalten, Typ, Schlüssel und Bedeutung,
                 Löschreihenfolge, Zuordnung aller 66 Schnittstellen aus `types.ts`) und
                 `plugin/src/main/resources/db/V001__init.sql` mit denselben 23 Tabellen.
                 **Architektur**: `docs/ARCHITEKTUR.md` mit Begriffen, den 13 Entscheidungen
                 (Entscheidung, Warum, Folge, Config, Tabellen), Datenfluss als Mermaid-Skizze,
                 Tabelle Fenster–Paket–Tabellen (23 Zeilen wie `apps/registry.ts`), Datenschutz
                 (mit Hinweis „keine Rechtsberatung“), Reihenfolge der Umsetzung und Offen.
                 **README**: `plugin/README.md`, neun Zeilen Einleitung (was das Skelett ist, was
                 fehlt, wo es weitergeht), dann Bauen, Testserver, Paketübersicht.
                 **Prüfskript** `npm run check:plugin` (statisch, ohne Dev-Server): alle Punkte
                 aus 13.7 plus Gleichheit von DB-SCHEMA.md und SQL, Indexregel und Fenster-Tabelle.
Offen:           **Gradle-Build nicht gelaufen.** `repo.papermc.io` (und docs.papermc.io) sind von
                 dieser Umgebung aus gesperrt (HTTP 403 vom Proxy), `paper-api` lässt sich nicht
                 laden; außerdem ist nur JDK 21 installiert, die Toolchain verlangt 25. Ersatz:
                 alle Klassen mit `javac --release 21 -Xlint:all -Werror` gegen minimale Stubs der
                 sieben genutzten API-Typen kompiliert (fehlerfrei), Javadoc mit
                 `-Xdoclint:all` ohne Befund außer „default constructor“. Die Stubs liegen nicht
                 im Repository. `./gradlew help` läuft durch (Build-Skript wertet aus).
Entscheidungen:  1. (Opus 5.5) **Versionen über die Websuche**: Der Container erreicht
                 docs.papermc.io nicht. Die Seiten Project setup und plugin.yml wurden über das
                 Web-Werkzeug gelesen, die Werte sind von dort übernommen, nicht geraten.
                 2. **Gradle 9.9.4 im Wrapper** statt des installierten 8.14.3: Toolchains für
                 Java 25 gibt es erst ab Gradle 9.1; 9.9.4 ist die aktuelle Version
                 (services.gradle.org). Kein Toolchain-Resolver (foojay), weil 13.2 keine weiteren
                 Plugins will; das README nennt JDK 25 als Voraussetzung. `run-paper` ist
                 weggelassen (optional, hier nicht prüfbar).
                 3. **`/vaultlog` ohne eigenen Executor**: Paper leitet Befehle aus der
                 `plugin.yml` an `JavaPlugin.onCommand` weiter. So bleibt `VaultLogPlugin` die
                 einzige Klasse mit Verhalten, `VaultLogCommand` ist nur das Gerüst der
                 Unterbefehle. Antwort als Adventure-`Component`.
                 4. **Javadoc auf Deutsch** (13.3) geht der Regel „Kommentare auf Englisch“ aus
                 Abschnitt 3 vor, weil 13.3 genauer ist. Gradle-Dateien und SQL sind englisch
                 kommentiert.
                 5. **Drei Tabellen ergänzt**: `player_notes` (Verwarnungen, `DossierNote`),
                 `places` (Schlüsselorte, `Place`), `alarms` (`Alarm`). Ohne sie hätten SPIELER,
                 KARTE und ALARME Daten ohne Tabelle. Zusätzliche Spalten, wo `types.ts` sie
                 braucht (zum Beispiel `items.durability_*`, `item_events.slot_from/slot_to`,
                 `lockdowns.combat_*`, `cases.event_at`, `item_batches.parent_batch_id`).
                 6. **Neutrales Schema geprüft**: `V001__init.sql` lädt in SQLite mit
                 Fremdschlüsselprüfung ohne Verstoß und, mit den drei Typ-Ersetzungen aus
                 DB-SCHEMA.md, in einem lokalen PostgreSQL 16 (alle 23 Tabellen). Die Tabellen
                 stehen in einer Reihenfolge ohne Vorwärtsverweise, weil PostgreSQL das verlangt.
                 7. **Empfehlungen 9, 10, 12, 13 übernommen**, Begründung je Eintrag in
                 ARCHITEKTUR.md.
                 8. **README**: 13.7 verlangt zehn Zeilen, 13.1 zusätzlich Bauen, Testserver und
                 Paketübersicht. Die Einleitung hat neun Zeilen, die drei Abschnitte folgen kurz.
                 9. **Mermaid**: beide Diagramme mit Mermaid 12.4.1 in Chrome gerendert und
                 angesehen; Mermaid ist dafür nur kurz in `/tmp` installiert, keine Abhängigkeit.
Prüfung:         `check:plugin` grün (22 Punkte, Gegenprobe: eingefügtes `runTask`, ein Rumpf
                 ohne `throw` und eine geänderte Zahl in `config.yml` schlagen an), typecheck,
                 lint (`--max-warnings 0`), `format:check`, 39 Vitest-Tests, build. Keine neuen
                 Screens, die Web-App ist bis auf das npm-Skript unverändert.
Credits:         verbraucht 0, Rest 50
Screenshots:     keine neuen (siehe docs/screenshots/INDEX.md, Zeile „Etappe 8")
Commit:          siehe `git log --grep "Etappe 8"`

## Etappe 9: P2, Querschnitt und Abnahme
Status:          fertig                          Datum: 2026-12-11
Gebaut von:      Opus 5.5 (ganze Etappe, Commits `[Opus 5.5] Etappe 9 …`)
Plan:            (Opus 5.5) Teilschritte, bei Neustart beim ersten offenen weitermachen:
                 A. Kleinfenster aus 9.23: PAPIERKORB, EIGENSCHAFTEN, ÜBER (Lizenzliste aus
                 `package.json` erzeugt), HILFE.hlp mit F1, NOTIZBLOCK, TASK-MANAGER.
                 B. Bildschirmschoner (120 s, Schalter), Blauer Bildschirm (`crash`, fünf Klicks
                 aufs Logo), Desktop-Widget Server-Status. C. CRT-Monitor im Archiv, Minikarte im
                 Replay (Taste K). D. Querschnitt 9.24 über alle Fenster. E. `scripts/tour.mjs`
                 und README im Stamm. F. Abnahme-Checkliste 15 Punkt für Punkt, frischer Klon,
                 BUILD-LOG, Commit.

Fertig:          **Kleinfenster (9.23)** in `web/src/apps/system/`: PAPIERKORB (drei Mock-Dateien,
                 Wiederherstellen und Endgültig löschen über `notAvailable`, „Papierkorb leeren“
                 mit Rückfrage, danach Leerzustand und leeres Desktop-Symbol), EIGENSCHAFTEN
                 (Reiter Allgemein und Details für ein Programm oder den Desktop), ÜBER VAULT-OS 95
                 (Logo, Version, Server, Hinweis, Lizenzliste aus `package.json` und
                 `node_modules`), HILFE.hlp (sieben Themen im Baum, Bildplatzhalter, F1 öffnet das
                 Thema des aktiven Fensters), NOTIZBLOCK (Menüs Datei, Bearbeiten, Format, Text
                 bleibt für die Sitzung, Speichern führt zu `notAvailable`), TASK-MANAGER
                 (Rechtsklick auf die Taskleiste; Anwendungen mit Status und Mock-Speicher, „Task
                 beenden“ schließt; Leistung mit vier Kurzdiagrammen, davon Bildrate und
                 3D-Auslastung gemessen).
                 **Extras**: Bildschirmschoner nach 120 s ohne Eingabe auf dem Desktop, drei eigene
                 Entwürfe (schwebende Ordner, Tintentropfen, wandernde Schlüssel), Schalter im
                 Reiter Darstellung und Ton (Standard an), bei reduzierter Bewegung ein Standbild.
                 Blauer Bildschirm mit Code `0xE1C4E488` über den Konsolenbefehl `crash` oder
                 fünf Klicks auf das Logo in 2 s, je Theme gestaltet, jede Taste startet neu
                 (Boot). Desktop-Widget Server-Status (Lampe, Spieler, TPS, Alarme), Rechtsklick
                 auf den Desktop blendet es ein und aus.
                 **CRT-Monitor (10.1, P2)** auf dem Archiv-Schreibtisch hinter der Unterlage. Das
                 beige Gehäuse gehört zum zusammengefassten Deko-Mesh, der Bildschirm ist eine
                 Fläche mit Canvas-Textur (256×192, im Theme Pixel 128×96 mit Nearest-Filter), die
                 den Bildschirmschoner des Themes mit Zeilenraster zeigt.
                 **Minikarte (11.7, P2)**: 160 × 160 px unten rechts im Replay, Draufsicht der
                 KARTE mit allen Figuren als Punkte zur Replay-Zeit, Taste K oder Menü Ebenen.
                 **Querschnitt 9.24**: Fenster öffnen nach dem Schließen wieder an Position und in
                 Größe wie zuletzt (pro Sitzung, Neuladen und neue Anmeldung stellen den Standard
                 her), ein gemerktes Rechteck wird in eine kleinere Arbeitsfläche eingepasst.
                 Reiter-Knöpfe tragen kein `aria-pressed` mehr (axe-Regel aria-allowed-attr).
                 Audit-Texte von ROLLBACK und EINSTELLUNGEN liegen jetzt in `de.audit` (offener
                 Punkt aus Etappe 4).
                 **Rundgang** `web/scripts/tour.mjs` (npm `tour`, `--theme`) mit den zehn
                 Schritten aus 15.2, 21 Bilder je Theme, Exitcode 1 bei Konsolenfehlern, Anfragen
                 nach außen oder einem verfehlten Schritt; prüft zusätzlich F5 (der Desktop lädt
                 kein three.js). **README** im Stamm mit Start, Skripten, Struktur, Themes,
                 Rundgang, Tastenkürzeln und bekannten Lücken.
                 **Prüfskript** `npm run check:p2`: die sechs Kleinfenster mit Inhalt, Kontrast und
                 Schriftgröße, Papierkorb mit Rückfrage, Alt+W/M/Q, F1 mit Thema, Esc auf Menü und
                 Dialog, Fensterposition pro Sitzung, `role="dialog"` mit Titel, Namen aller
                 Knöpfe, axe-core (WCAG 2 A und AA ohne Kontrast), Widget, Schoner, Bluescreen.
Entscheidungen:  (alle Opus 5.5)
                 1. **Widget standardmäßig aus.** 9.23 nennt es optional; der Desktop bleibt beim
                 Start wie in den Screens der Etappe 2, der Rechtsklick blendet es ein.
                 2. **Lizenzliste erzeugt** wie die `config.yml`: `scripts/sync-licenses.mjs`
                 schreibt vor dev, build, lint, typecheck und test die nicht eingecheckte Datei
                 `src/data/licenses.generated.ts`. Zur Laufzeit wird nichts nachgeladen.
                 3. **Kein F5 im Notizblock** für Uhrzeit/Datum: F5 gehört dem Browser (9.24), der
                 Eintrag steht nur im Menü Bearbeiten.
                 4. **`crash`** schreibt zuerst eine Fehlerzeile in die Konsole, nach 700 ms kommt
                 der Bluescreen; ein Tastendruck führt zum Boot, alle Fenster sind danach zu.
                 5. **Bildschirmschoner nicht in automatisierten Browsern** (`navigator.webdriver`):
                 Die Prüfskripte warten oft länger als 120 s ohne Eingabe auf 3D-Szenen, der
                 Schoner deckte dann den Desktop zu (so beim ersten Aquarell-Rundgang gesehen).
                 Die Skripte starten ihn von Hand; für Menschen gilt 9.23 unverändert.
                 6. **Fensterposition pro Sitzung** heißt pro Anmeldung: Abmelden, Neustart über
                 den Bluescreen und Neuladen stellen die Standardrechtecke her. Ein gemerktes
                 Rechteck wird beim Öffnen vollständig in die Arbeitsfläche eingepasst (sonst
                 passte ROLLBACK nach dem Wechsel auf 1280×720 nicht mehr, `check:os`).
                 7. **Minikarte**: Taste K wirkt nur mit 3D (die 2D-Ansicht ist schon eine Karte)
                 und außerhalb des Capture-Modus; Umschalt+H blendet sie mit dem übrigen HUD aus;
                 ausgeblendete Figuren fehlen auch auf ihr. `drawMap` hat dafür die Option
                 `compact` (Punkte ohne Spurlinien, Marken, Randbeschriftung und Nordpfeil).
                 8. **CRT**: Gehäuse im Deko-Mesh (kein zusätzlicher Draw Call), nur der
                 Bildschirm kostet einen. Fünf Bilder pro Sekunde; bei reduzierter Bewegung ein
                 Standbild, im Lese-Preset (Bildschirm außer Sicht) kein Neuzeichnen.
                 9. **`?state=` gilt auch für die Kleinfenster**, 9.24 sagt „aller geöffneten
                 Fenster“; im Produktionsbuild bleibt der Parameter ohne Wirkung.
                 10. **Rundgang**: „Sicherheitsstufe bestätigen“ in Schritt 1 ist der 2FA-Code
                 (Stufe 1); die PIN (Stufe 2) kommt beim Öffnen des Archivs in Schritt 2.
                 „Auf den Mineneingang zentrieren“ ist der Doppelklick aus 9.13, das Skript
                 rechnet die Stelle aus der Kartenansicht aus. Schritt 6 fotografiert die beiden
                 anderen Themes und kehrt ins Start-Theme zurück. Vor jedem Doppelklick auf ein
                 Desktop-Symbol minimiert das Skript die offenen Fenster, damit das Symbol frei
                 liegt.
                 11. **Ladetitel des Replays** zeigt nur das Aktenzeichen, bis die Daten da sind.
                 Vorher stand dort kurz das volle Zeitfenster, auch bei LOG-0412 und LCK-0007
                 (gefunden mit der Probe zu D3).
Offen:           nichts. Der Gradle-Build des Plugins (H1) lief am 11.12.2026 auf der
                 Cloud-Umgebung `game-server-zimaos` erfolgreich durch (Opus 5.5, siehe H1).
Prüfung:         typecheck, lint (`--max-warnings 0`), `format:check`, 39 Vitest-Tests,
                 `check:plugin`, alle zehn browserbasierten Prüfskripte und `npm run tour` in allen
                 drei Themes grün am Endstand (Laufzeiten: archive 12 min, replay 12 min, die
                 übrigen 15 s bis 5 min). Zwei Proben ohne eigenes Skript: D3 (die drei Zeitfenster
                 aus 11.1 im Fenstertitel) und F6 im Archiv (mit reduzierter Bewegung kein Bild
                 mitten im Umblättern, nur Überblendung). Neue Screens in allen drei Themes
                 fotografiert und angesehen (Kleinfenster, Extras, CRT, Minikarte, Rundgang).

Abnahme (15):    (Opus 5.5) Jeder Punkt geprüft am Endstand der Etappe 9. Alle Prüfskripte der
                 Etappen 1 bis 9 liefen dafür noch einmal gegen diesen Stand, in allen drei
                 Themes: check:styleguide, check:os, check:p0, check:p1, check:p2, check:gfx,
                 check:states, check:themes, check:archive, check:replay, check:plugin, dazu
                 `npm run tour` je Theme und die Vitest-Suite. Alle grün.

| Nr. | Ergebnis | Nachweis |
| --- | --- | --- |
| A1 | erfüllt | `npm run tour` Schritt 1 in allen drei Themes (Boot per Taste übersprungen, Login, 2FA, Desktop), dazu `check:os` |
| A2 | erfüllt | `check:os`: leeres Feld und `falsch` zeigen den Fehlerdialog mit Zähler, `000000` den 2FA-Fehler, alles andere lässt durch |
| A3 | erfüllt | `check:os` (alle Programme der Registry öffnen, ziehen, Größe, minimieren, maximieren, schließen, fokussieren; passen auf 1280×720), `check:p2` (Position und Größe pro Sitzung, Neuladen stellt den Standard her). Die Registry hat 23 Programme, alle 15 aus P0 und P1 sind darunter |
| A4 | erfüllt | Probe mit Playwright: zweimal `openWindow('archive')` und `openWindow('replay')` ergibt je ein Fenster, ein dritter Versuch fokussiert das Archiv; `check:replay` (20 Öffnen-Schließen-Durchläufe, WebGL-Kontexte) |
| A5 | erfüllt | Suche nach leeren Klick-Handlern (`onClick={() => {}}`, `onSelect: () => {}` und ähnliche) ohne Treffer; `check:p0`, `check:p1`, `check:p2` und `check:archive` drücken zusammen weit über 20 Schaltflächen und prüfen die sichtbare Antwort (Dialog, PIN, `/auth`, „nicht verfügbar“, Zustandswechsel) |
| A6 | erfüllt | Probe mit Viewport 1024×600 in allen drei Themes: Hinweisdialog „Bildschirm zu klein“ im Theme-Stil, „Trotzdem fortfahren“ schließt ihn; `check:os` mit 1100×640 |
| A7 | erfüllt | `check:p2` (Alt+W, Alt+M, Alt+Q, F1 mit Thema des aktiven Fensters, Esc auf Menü und Dialog), `check:os` (Tab-Reihenfolge, sichtbarer Fokus je Theme, Pfeiltasten in Menüs) |
| B1 | erfüllt | `check:p0` und `check:p1` (Aktenzeichen, Item-IDs, Zeiten, Entfernungen, Zeugenzeilen als Assertions), `check:replay` (Zeugentabellen an beiden Fixzeitpunkten) |
| B2 | erfüllt | `check:p0`, `check:p1`, `check:states`: Laden, Leer, Fehler über `?state=` für alle datengetriebenen Fenster; frischer Klon: `npm run build` und `npm run start`, dort bleibt `?state=error` ohne Wirkung (siehe H4) |
| B3 | erfüllt | `check:p0` und `check:p1` vergleichen PIN- und `/auth`-Dialoge Zeile für Zeile mit der Spalte Absicherung der Registry; Rundgang Schritte 2 und 7 |
| B4 | erfüllt | `check:p1` (KARTE mit allen Orten aus Abschnitt 5, EINSTELLUNGEN zeigt die `config.yml` aus `plugin/`, gesperrte Schalter deaktiviert), Rundgang Schritte 8 und 9 |
| B5 | erfüllt | Suche nach deutschem Klartext in JSX und Attributen außerhalb von `i18n/`: kein Treffer. Deutsche Zeichenketten außerhalb stehen nur in Mock-Daten (`data/mock`), in `config/brand.ts` (Behördenname) und in den Beispielzeilen des Styleguides. Komma und Punkt: Stichproben in `check:p0`/`check:p1` („19,9 TPS“, „1,84 GB“, Koordinaten und Zeiten mit Punkt) |
| C1 | erfüllt | `check:archive`: sieben Zustände je Theme fotografiert, 37 Ordner, alle Seiten der vier Hauptakten, 30 Öffnen-Schließen-Durchläufe ohne Speicherzuwachs (Texturen 39→38, Geometrien 37→37) |
| C2 | erfüllt | `check:archive` (Suche `88492`), Rundgang Schritt 2 |
| C3 | erfüllt | Seiten in allen drei Themes lesbar (Bilder `archiv-*-seite5-lesen`), Überblendung beim Themewechsel in `check:archive` |
| C4 | erfüllt | `check:archive` und Rundgang Schritt 4: Fortschrittsdialog, dann REPLAY.exe mit dem Fall |
| C5 | erfüllt | `check:archive` und `check:states` mit `?quality=aus`: 2D-Liste, alle Ordner erreichbar |
| D1 | erfüllt | `check:replay` (24 Bilder, alle Assertions aus 11.10, 100 Zufallssprünge), Vitest (Choreografie, Engine) |
| D2 | erfüllt | `check:replay`, Rundgang Schritt 5 (fünf Kameras, Röntgen an und aus, Zeitleiste) |
| D3 | erfüllt | `check:replay` (drei Zeitfenster, Fenster außerhalb der Daten zeigt „Keine Daten“) |
| D4 | erfüllt | `check:replay` (Zeugenzeilen an beiden Fixzeitpunkten) |
| D5 | erfüllt | `check:replay` und `check:states` mit `?quality=aus` (2D-Karte mit Hinweis) |
| E1 | erfüllt (Stand Etappe 9), seit 12.12.2026 nur außerhalb des Repositorys prüfbar | Skript über `docs/screenshots/INDEX.md`: 201 Zeilen, jede verlinkte Datei vorhanden, keine leere Zelle; alle Bilder der Etappe 9 angesehen. Nachtrag 12.12.2026 (Opus 5.5): Die Bilder liegen nicht mehr im Repository, sondern in den Projektdateien unter `game-server/vault-os/screenshots/`. Im Repository fehlt damit jede verlinkte Datei. Gegen den Ordner in den Projektdateien geprüft: alle 598 Dateinamen aus INDEX.md vorhanden |
| E2 | erfüllt | `check:themes`: zehn Wechsel bei offenem ARCHIV und REPLAY, Kamera, Zeit, Schublade, Ordner und Seite unverändert, Speicher ab dem zweiten Besuch gleich, keine Fehler |
| E3 | erfüllt | Bilder der drei Themes; EGA-Anteil im Pixel-Theme 100,00 % (`check:gfx`) und mindestens 98 % in `check:replay` |
| E4 | erfüllt | Suche nach jedem der 20 Sound-Namen: jeder hat mindestens einen Aufruf außerhalb von `src/audio/` |
| E5 | erfüllt | Probe: vor der ersten Eingabe entsteht kein AudioContext, nach der ersten Taste genau einer, keine AudioContext-Warnung; `check:styleguide` misst, dass kein Rezept übersteuert |
| F1 | erfüllt | `window.__gfx.info()` bei Hoch: Archiv höchstens 70 Draw Calls (Budget 120, mit CRT), Replay innerhalb 150.000 Dreiecken und 250 Draw Calls (`check:replay`) |
| F2 | erfüllt | `check:archive` (Hoch, Mittel, Niedrig, Aus), `check:replay` und `check:states` (`?quality=aus`) |
| F3 | erfüllt | `shoot.mjs` ohne Befund für alle neuen Screens, `npm run tour` ohne Konsolenfehler in allen drei Themes. Ausgenommen sind nur die zwei bekannten Fremdmeldungen aus `scripts/lib/console.mjs` (SwiftShader „GPU stall due to ReadPixels“, THREE.Clock in R3F 9.8) |
| F4 | erfüllt | `shoot.mjs` und `npm run tour` melden jede Anfrage an einen anderen Host als localhost: keine |
| F5 | erfüllt | Rundgang Schritt 1: bis zum Desktop keine Anfrage nach three.js, R3F oder den 3D-Modulen |
| F6 | erfüllt | `check:os` (Boot als Standbilder, Fenster ohne Flug), `check:states` (keine Bewegung im ruhenden Aquarell-Replay), `check:archive` (Überblendungen statt Flügen) |
| F7 | erfüllt | `check:p2` mit `@axe-core/playwright` (WCAG 2 A und AA, Kontrast gesondert) ohne Verstoß, `role="dialog"` mit `aria-labelledby` an jedem Fenster, jeder Knopf mit Namen; Kontrast und Schriftgröße misst `scripts/lib/a11y.mjs` in allen Prüfskripten (4,5:1, 12 px, Pixel 14 px) |
| G1 | erfüllt | Suche nach Markennamen: keine Mojang- oder Microsoft-Assets und keine echten Marken. `minecraft:`-Kennungen stehen nur als Text in den NBT-Mockdaten (technische Namensräume, keine Assets). Kamera-Marke `BC-04 // VAULT-CAM` |
| G2 | erfüllt | `docs/CREDITS.md`: keine generierten oder importierten Dateien, Higgsfield 0 von 50 Credits, Schriften mit Lizenz |
| G3 | erfüllt | `web/public/assets/generated/` enthält nur `.gitkeep`; im frischen Klon umbenannt, dann Build und die Screens Desktop, ARCHIV und REPLAY aus dem Produktionsbuild ohne Befund (siehe H4) |
| G4 | erfüllt, eine Abweichung | Suche nach Schlüsseln und Tokens ohne Treffer. Alle Schriften lokal über `@fontsource`; acht unter OFL 1.1, Special Elite unter Apache 2.0 (ebenfalls frei, von PLAN 6 ausdrücklich genannt, in CREDITS vermerkt) |
| H1 | erfüllt | `check:plugin` grün (alle Punkte aus 13.7). Nachtrag 11.12.2026 (Opus 5.5): `JAVA_HOME=/usr/lib/jvm/java-25-openjdk-amd64 ./gradlew build` in `plugin/` auf der Cloud-Umgebung `game-server-zimaos` (OpenJDK 25.0.5.1, Gradle 9.9.4, Paper-API von `repo.papermc.io`): BUILD SUCCESSFUL ohne Compile-Fehler und ohne Warnung (`--warning-mode all`), `build/libs/VaultLog-0.1.0.jar` (43 KB, 62 Einträge mit `plugin.yml`, `config.yml`, `db/V001__init.sql`). Die Jar ist nicht eingecheckt |
| H2 | erfüllt | Jede Etappe mit Status, Entscheidungen, Prüfung und Credits; Modellwechsel vermerkt |
| H3 | erfüllt | `README.md` mit Start, Struktur, Themes, bekannten Lücken und dem Rundgang als nummerierte Liste |
| H4 | erfüllt | frischer Klon von Commit `4a383c3` nach `/tmp`: `npm install` in 25 s ohne Fehler (nur eine Veraltet-Warnung zu eslint 9), `npm run dev` antwortet sofort mit 200, `?state=error` zeigt dort den Fehlerzustand; `generated/` umbenannt, `npm run build` ohne Warnung (7 statische Routen, `out/` 3,9 MB), `npm run start` liefert 200, `?state=error` bleibt dort ohne Wirkung, ARCHIV und REPLAY laden im Produktionsbuild auf „Hoch“; keine externen Anfragen, in der Konsole nur die bekannten Fremdwarnungen von three.js und dem Software-Renderer (Opus 5.5) |
| H5 | erfüllt | `git log`: Etappe 0 bis 9 je mit mindestens einem Commit `… Etappe N: Titel` |

Credits:         verbraucht 0, Rest 50 (Endstand des Prototyps)
Screenshots:     siehe docs/screenshots/INDEX.md, Zeilen „Etappe 9“
Commit:          siehe `git log --grep "Etappe 9"`

## Nachtrag: Trailer (Opus 5.5)
Status:          fertig                          Datum: 2026-12-11
Auftrag:         Vier Trailer, je einer pro Theme und einer mit allen Themes; Länge, Inhalt,
                 Musik und Grafik frei.
Umsetzung:       `web/scripts/trailer/`: `rec.mjs` nimmt Bild für Bild auf. Die Seite läuft auf
                 der Fake-Uhr von Playwright, jedes Bild rückt die Zeit um 1/30 s vor und setzt
                 CSS-Animationen auf dieselbe Zeit. So sind die 3D-Szenen trotz Software-Renderer
                 flüssig. `shots.mjs` spielt 13 Szenen pro Theme (plus Theme-Wechsel live) mit
                 sichtbarem Mauszeiger, `titles.html` und `cards.mjs` machen Titel, Bauchbinden
                 und Infografiken mit Alphakanal, `sfx.py` die Klicks und Übergänge, `edit.py`
                 schneidet auf die gemessenen Abschnitte der Musik (Lautstärke und Einsätze).
Ergebnis:        Trailer 1 bis 3 je 48 s, Trailer 4 62 s, 1920x1080, 30 fps. Ziel war -14 LUFS;
                 gemessen (Korrektur 12.12.2026, `edit.py measure`) -14,0 bis -14,2 LUFS
                 integriert, True Peak -2,3 bis +0,1 dBTP. Die Pegel kamen aus einem festen
                 Nachschritt außerhalb von `edit.py`; seit dem Abschnitt „Trailer-Pegel“
                 unten macht das die Endstufe in `edit.py`, Trailer 1 gibt es als v2.
                 Werte je Video in docs/TRAILER.md.
Entscheidungen:  1. Musik bei Higgsfield erzeugt (20,94 Credits); der Download-Server war aus
                 der Sitzung gesperrt, die Dateien wurden vom Auftraggeber hochgeladen. 2. Trailer 4 nutzt
                 Ausschnitte aller drei Stücke statt eines vierten (spart Credits). 3. Aufnahmen
                 mit 1280x720 CSS-Pixeln bei Faktor 1,5, damit die Oberfläche im Bild groß genug
                 ist. 4. Videos nicht im Repository (zusammen rund 180 MB).

## Korrektur: Zeugen-Radar im Pixel-Theme (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Befund:          Pixel-Theme, Akte 2026-ITM-88492, Seite 5 zeigte drei von vier Zeugen und
                 „… 1 weitere im Lesemodus“.
Umsetzung:       Im Pixel-Theme steht die Entfernung jetzt rechtsbündig in der Zeile des
                 Spielernamens (`Sheet.table`, Parameter `inline`), statt eine eigene Zeile zu
                 belegen. Damit passen alle vier Zeugen auf das Blatt; Schriftgröße und Abstände
                 bleiben unverändert, C3 bleibt erfüllt, keine Abweichung. Der Radarkreis darunter
                 wird dadurch etwas kleiner.
Prüfung:         `check:archive` zählt jetzt, wie viele Zeilen jede gezeichnete Seite an den
                 Lesemodus abgibt (`window.__archive.omissions()`), und verlangt für Seite 5 in
                 jedem Theme 0. Grün in allen drei Themes; mit dem alten Layout schlägt die
                 Prüfung im Pixel-Theme an („page 5 leaves 1 witness rows to the reading mode“).
Screenshot:      docs/screenshots/archiv-pixel-seite5-lesen.png neu aufgenommen.

## Nachtrag: Screenshots aus dem Repository genommen (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Auftrag:         Die Bilder bleiben in den Projektdateien, im Repository werden sie gelöscht.
Umsetzung:       Alle 598 PNGs aus `docs/screenshots/` liegen in den Projektdateien unter
                 `game-server/vault-os/screenshots/` und als `vault-os-screenshots.zip`
                 (pixelgleich geprüft). Im Repository bleibt nur `INDEX.md`, die Skripte
                 schreiben weiter in den Ordner, `.gitignore` hält die Bilder aus Git heraus.
Entscheidungen:  Die Historie bleibt unverändert, die alten Bildstände stecken also weiter in
                 `.git`. Kleiner wird nur der Arbeitsstand und jeder künftige Commit.

## Trailer-Pegel: Limiter und reproduzierbare Endstufe (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Auftrag:         Alle Trailer an der fertigen MP4 bei -14,0 ± 0,5 LUFS und höchstens -1,0 dBTP,
                 die Endstufe in `edit.py` statt eines festen Nachschritts.
Umsetzung:       `mix_audio` gibt das Float-Signal nach `tanh` zurück, der harte Schnitt bei ±1
                 vor der WAV entfällt. Die neue Endstufe `master()` misst die Lautheit, setzt
                 einen festen Gain auf -14,0 LUFS und begrenzt mit `alimiter` bei 4-facher
                 Abtastrate auf -1,5 dBFS. Dann kodiert sie die Tonspur als AAC in die MP4 (Bild
                 einmal kodiert, danach `-c:v copy`), misst die fertige Datei und wiederholt
                 mit tieferer Grenze und angepasstem Gain, höchstens 6 Mal. Danach bricht sie
                 mit Fehlermeldung ab, ebenso bei einer LRA-Verschiebung über 1 LU. Kein
                 dynamisches `loudnorm`. `edit.py measure` hat die Spalte „Prüfung“ (PASS/FAIL)
                 und endet mit Exit-Code 1, wenn eine Datei durchfällt. Neu sind `remaster` (fertige
                 Tonspur durch die Endstufe, Bild kopiert) und `selftest` (Testsignal).
Messung:         Testsignal (`edit.py selftest`, Sinus leise und laut mit 2-ms-Spitzen):
                 vorher, fester Gain mit harter Begrenzung: -14,1 LUFS, +0,2 dBTP, LRA 16,6 LU,
                 FAIL. Nachher, Endstufe: -14,2 LUFS, -1,5 dBTP, LRA 16,3 LU, PASS (1 Durchlauf).
                 Mit absichtlich zu hoher Startgrenze 0 dBFS: Durchlauf 1 -0,0 dBTP, Durchlauf
                 2 -14,0 LUFS und -1,2 dBTP, PASS.
                 Trailer 1 v2 (`remaster` aus `work/vault-os-trailer-realistic/audio.wav`, also
                 ohne doppelte AAC-Kodierung, Bild per `-c:v copy` mit gleichem MD5 des
                 Videostroms): vorher -14,1 LUFS, +0,1 dBTP, LRA 22,7 LU (FAIL); nachher -14,4
                 LUFS, -1,4 dBTP, LRA 22,2 LU (PASS, 2 Durchläufe). Die Trailer 2 bis 4
                 unverändert gemessen: -14,0/-1,7, -14,2/-2,3, -14,1/-1,9 (LUFS/dBTP), alle
                 PASS. `measure` über die vier aktuellen Dateien endet mit Exit-Code 0, mit
                 der alten Trailer-1-Datei mit 1.
Dateien:         `trailer-1-realistisch-v2.mp4` in den Projektdateien neben den anderen, die
                 alte Datei bleibt unverändert. Werte und Verfahren in docs/TRAILER.md.
Neuschnitt:      Zur Kontrolle alle vier Trailer mit `edit.py` neu geschnitten (Aufnahmen aus
                 dem Arbeitsordner dieser Sitzung, ohne jeden Nachschritt): Realistisch -14,4
                 LUFS/-1,3 dBTP (2 Durchläufe), Aquarell -14,0/-1,5, Pixel -14,1/-2,4, alle
                 Themes -14,1/-2,1 (je 1 Durchlauf), alle PASS, `measure` Exit-Code 0. Diese
                 Neuschnitte sind nicht ausgeliefert; ausgeliefert bleiben die Dateien oben.
Credits:         verbraucht 0, Rest 29,06 von 50

## Etappe 10: Alpha-Release vorbereitet (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Gebaut von:      Opus 5.5 (ganze Etappe, ein Commit „Etappe 10: Alpha-Release vorbereitet“)
Auftrag:         Auftrag vom 12.12.2026, nicht im Bauplan. Nichts veröffentlichen (kein Tag,
                 kein Release, kein Deploy, keine LICENSE), keine Credits.
Plan:            B1 statischer Export mit beiden Basispfaden belegen, B2 Größe, B3 ALPHA-
                 Kennzeichnung und Hinweisfenster, B4 Feedback-Konstanten, B5 Mojang-Hinweis,
                 B6 Titel, Favicon, Vorschaubild, B7 DEPLOY.md, B8 Rundgang-Videos, B9 Prüflauf.

Fertig:          **Statischer Export (B1)**: frisch gebaut mit leerem `VAULT_BASE_PATH` und mit
                 `VAULT_BASE_PATH=/vault-os-demo`. Neues Skript `scripts/check-export.mjs`
                 (`npm run check:export`, Optionen `--base-path`, `--build`): kopiert `out/`
                 unter den Basispfad, liefert es mit dem gepinnten `serve` aus und geht nur über
                 die Oberfläche: Start, Hinweisfenster, Anmeldung als Besucher, Desktop, jedes
                 Programm aus dem Startmenü samt Untermenüs (19 Einträge, ARCHIV mit PIN 2580),
                 beide 3D-Szenen bis `data-scene-ready`, dann mit offenem Archiv durch die drei
                 Themes in der Taskleiste. Schlägt fehl bei Konsolenfehlern, eigenen Antworten
                 ab 400, jeder Anfrage an einen fremden Host und wenn die Dev-Hooks (`__vault`)
                 im Export auftauchen. Ruft außerdem jede Icon- und Vorschaubild-Datei aus dem
                 Seitenkopf ab und verlangt 200. Beide Basispfade bestanden.
                 Stellen, die nicht statisch gehen: keine gefunden. Die Seiten unter
                 `/styleguide/` werden ebenfalls statisch exportiert; sie sind ein Werkzeug
                 und aus der Oberfläche nicht verlinkt.
                 **Größe (B2)**: `out/` 3,98 MB in 119 Dateien. Die fünf größten:
                 `_next/static/chunks/057bdjjxec-wq.js` 0,39 MB, `2i-q-o1ow7wtx.js` 0,36 MB,
                 `2dmup4gabbxoo.js` 0,33 MB, `2q97673wgcr0t.js` 0,25 MB, `og-image.png` 0,24 MB.
                 Keine Datei über 10 MB, Summe unter 50 MB, also nichts komprimiert.
                 **ALPHA (B3)**: `ALPHA_LABEL = 'ALPHA 0.1'` in `src/config/brand.ts`
                 (`OS_VERSION`, `PLUGIN_VERSION` unverändert). Sichtbar im Boot-Logobildschirm,
                 im Dialog „Über VAULT-OS“ und klein im Tray links neben der Uhr (mit Tooltip).
                 Hinweisfenster „Hinweis“ mit dem vorgegebenen Satz erscheint beim ersten
                 Besuch auf dem Anmeldebildschirm vor jeder Eingabe, über den bestehenden
                 Info-Dialog. Gemerkt wird es als `alphaNoticeSeen` in `src/state/prefs.ts`,
                 Speicherfehler abgefangen wie dort. `?start=desktop` unterdrückt es.
                 `check-os.mjs` und `tour.mjs` schließen es, weil sie den echten Start
                 durchlaufen; die Anmeldung selbst ist unverändert. Eigener Check
                 `scripts/check-alpha.mjs` (`npm run check:alpha`).
                 **Feedback-Konstanten (B4)**: `FEEDBACK_URL`, `DISCORD_URL`, `CONTACT_EMAIL`
                 als leere Strings in `brand.ts`. Die reine Funktion `previewLinks()` in
                 `src/os/links.ts` entscheidet, was sichtbar ist (leer oder nur Leerzeichen =
                 unsichtbar). „Feedback geben“ im Startmenü über „Hilfe“ und in HILFE.hlp,
                 „Community“ in HILFE.hlp und im Über-Dialog, „Kontakt“ als mailto-Link im
                 Über-Dialog und im Login. Externe Links öffnen über
                 `window.open(url, '_blank', 'noopener,noreferrer')`. Vitest:
                 `src/os/links.test.ts` (vier Fälle).
                 **Mojang-Hinweis (B5)**: der vorgegebene Satz im Über-Dialog und im
                 Login-Fenster, die Kontaktzeile nur bei gesetzter `CONTACT_EMAIL`. Prüfung:
                 `public/` enthält nur die drei eigenen Bilder dieser Etappe; es gibt keine
                 Audiodateien (alle Töne sind WebAudio-Synthese); die Schriften sind die neun
                 @fontsource-Pakete aus docs/CREDITS.md (OFL oder Apache), keine davon eine
                 Minecraft-Schrift. Kein Logo, keine Texturen oder Töne aus dem Spiel.
                 „Minecraft“ kommt nur in erfundenen Texten, Kommentaren und Item-IDs vor.
                 **Titel, Favicon, Vorschaubild (B6)**: Titel „VAULT-OS 95 (Alpha)“.
                 `src/app/icon.svg` geprüft und nach `public/` verschoben, dazu `favicon.ico`
                 (16, 32, 48 px) und `apple-touch-icon.png` (180 px), alle drei explizit mit
                 Basispfad verlinkt. Grund: Next verlinkt `app/favicon.ico` unter einem
                 Basispfad nicht, und sobald `icons` gesetzt ist, fällt der Link auf
                 `app/icon.svg` weg. Vorschaubild `public/og-image.png`: Desktop im Theme
                 Realistisch mit TRACKER und DNA, aufgenommen bei 1920 × 1008, verkleinert auf
                 1200 × 630, 234 KB (`npm run og-image`). `metadataBase` kommt aus
                 `NEXT_PUBLIC_SITE_URL`; ist sie leer, stehen og- und twitter-Angaben mit
                 relativen Pfaden im Kopf, weil Next sonst eine erfundene Ersatzadresse
                 einsetzen würde. Geprüft mit `https://example.org` und
                 `https://example.org/vault-os-demo/`: das Bild wird zu
                 `https://example.org/vault-os-demo/og-image.png`. `robots` bleibt `noindex`.
                 Dazu eine leere `public/.nojekyll` für GitHub Pages.
                 **DEPLOY.md (B7)**: `docs/DEPLOY.md` mit Bauen (Node 22, `npm ci`,
                 `npm run build`, beide Umgebungsvariablen), Netlify Drop, Cloudflare Pages,
                 GitHub Pages in einem eigenen neuen Repository, Prüfliste, Robots, ein
                 neutraler Satz zur Anbieterkennzeichnung. Die Anbieterseiten wurden
                 nachgelesen (Quellen in der Datei), die Oberflächen selbst nicht durchgeklickt:
                 dort steht „Stand der Oberflächen nicht geprüft“.
                 **Rundgang-Videos (B8)**: `scripts/clips.mjs` (`npm run clips`) startet
                 `tour.mjs --video ../docs/clips` je Theme. Playwrights eigene Videoaufnahme
                 braucht ein eigenes ffmpeg, das hier fehlt; deshalb nimmt
                 `scripts/lib/screencast.mjs` über den CDP-Screencast auf und setzt die Bilder
                 mit dem System-ffmpeg zu einer MP4 mit 30 Bildern pro Sekunde zusammen.
                 `docs/clips/` steht in `.gitignore`, die Videos sind nicht committet (Kopie in
                 den Projektdateien unter `game-server/vault-os/clips/`). Die
                 README empfiehlt OBS für flüssigere Aufnahmen.
Prüflauf (B9):   typecheck, lint, format:check, test (7 Dateien, 43 Tests), build,
                 check:export (beide Basispfade), check:alpha, check:styleguide, check:p0,
                 check:p1, check:p2, check:archive (`--themes pixel,watercolor,realistic`,
                 421 s), check:replay, check:themes, check:gfx, check:states, check:plugin und
                 `npm run tour` in allen drei Themes: bestanden. check:os ist im ersten Lauf im
                 Pixel-Theme durchgefallen: „window did not follow the drag“, das Fenster
                 bewegte sich nur um den ersten der acht Mausschritte (23/11 statt 180/90 px).
                 Realistisch und Aquarell bestanden im selben Lauf. Die Wiederholung mit
                 `--themes pixel` bestand. Das sieht nach einem Zeitfehler im Test unter Last
                 aus, die Ursache ist aber nicht nachgewiesen; offen.

### Abnahme Etappe 10 (Opus 5.5)
| Punkt | Ergebnis | Womit geprüft |
|---|---|---|
| B1 Export ohne Basispfad | erfüllt | frischer Build, `npm run check:export` |
| B1 Export unter `/vault-os-demo/` | erfüllt | Build mit `VAULT_BASE_PATH=/vault-os-demo`, `check:export --base-path /vault-os-demo` |
| B1 jede App, beide 3D-Szenen, drei Themes | erfüllt | `check:export` (19 Startmenü-Einträge, `data-scene-ready`, Theme-Knöpfe) |
| B1 keine Konsolenfehler, keine 404, kein fremder Host | erfüllt | `check:export` lauscht auf Konsole, Antworten und Anfragen |
| B1 Stellen, die nicht statisch gehen | keine gefunden | Export beider Basispfade, Dev-Hooks im Export abwesend (`check:export`) |
| B2 Größe | erfüllt, 3,98 MB | Messung von `out/`, keine Komprimierung nötig |
| B3 ALPHA im Boot, Über-Dialog, Tray | erfüllt | `check:alpha` (alle drei Themes), Screenshots angesehen |
| B3 Tray bei 1280 px ohne Umbruch | erfüllt | `check:alpha` (eine Zeile, gleiche Reihe, nichts überläuft) |
| B3 Hinweisfenster genau einmal, vor der Anmeldung | erfüllt | `check:alpha` (Titel, Fokus, nach Reload weg), Screenshots angesehen |
| B3 `?start=desktop` unterdrückt das Fenster | erfüllt | alle übrigen Checks und `tour` laufen darüber |
| B4 leer = unsichtbar, gesetzt = sichtbar | erfüllt | Vitest `links.test.ts`; `check:alpha` prüft, dass bei leeren Konstanten nichts erscheint |
| B4 gesetzte Links in der Oberfläche | nicht geprüft | mit echten Adressen nicht ausprobiert, weil keine vorliegen |
| B5 Mojang-Satz in Über-Dialog und Login | erfüllt | `check:alpha` (Wortlaut) |
| B5 keine Spiel-Assets | erfüllt | Durchsicht von `public/`, Schriftenliste, Suche nach Audiodateien |
| B6 Titel, Favicon, Apple-Icon | erfüllt | gebautes HTML beider Basispfade; `check:export` ruft alle Icon- und Vorschaubild-Links aus dem Kopf ab (4 Dateien, je 200) |
| B6 Vorschaubild 1200 × 630 unter 300 KB | erfüllt | 234 KB, Bild angesehen |
| B6 metadataBase aus `NEXT_PUBLIC_SITE_URL` | erfüllt | Build mit Beispieladressen, `og:image` im HTML gelesen |
| B6 Link-Vorschau in einem echten Dienst | nicht geprüft | nichts veröffentlicht, also keine Adresse |
| B7 DEPLOY.md | erfüllt | Text gelesen, Befehle lokal ausgeführt |
| B7 Oberflächen der Anbieter | nicht geprüft | nur Dokumentation gelesen, steht so in DEPLOY.md |
| B8 Rundgang-Videos | erfüllt | `npm run clips`: drei MP4 mit 1440 × 900 und 30 Bildern/s (Realistisch 74 s, Aquarell 76 s, Pixel 48 s), Standbilder angesehen; die Aufnahme liefert unter Last etwa 12 echte Bilder pro Sekunde, deshalb der OBS-Hinweis |
| B9 alle Checks | erfüllt bis auf einen Fund | siehe Prüflauf; check:os im Pixel-Theme einmal durchgefallen, Wiederholung bestanden |

Offen:           check:os im Pixel-Theme einmal durchgefallen (Ziehen), Ursache nicht
                 nachgewiesen. `FEEDBACK_URL`, `DISCORD_URL`, `CONTACT_EMAIL` sind leer und
                 müssen gesetzt werden, bevor die Einträge erscheinen. Für Link-Vorschauen muss
                 beim Bauen `NEXT_PUBLIC_SITE_URL` gesetzt sein. Veröffentlichung, Lizenz und
                 Impressum entscheidet Basti.
Credits:         verbraucht 0, Rest 29,06 von 50

## Runde nach Etappe 10, Teil A: Archiv-Hover und Klick repariert (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Gebaut von:      Opus 5.5 (Commits „Archiv-Hover: Prüfung mit echter Maus (zuerst rot)“ und
                 „Archiv-Hover: Akte hebt sich, die sichtbare Akte ist das Ziel“)
Auftrag:         Auftrag vom 12.12.2026, Teil A. Weicht bewusst von PLAN 10.3 ab
                 (FOLDER_HOVER: „kippt 14° nach vorn, hebt sich 0.04, Nachbarn weichen 2 mm
                 aus“; „Reiter haben unsichtbare, etwas größere Trefferflächen“).

Vorgehen:        Zuerst der neue Abschnitt `hover` in `scripts/check-archive.mjs` (Helfer in
                 `scripts/lib/archive-hover.mjs`), dann rot gesehen, dann repariert. Der
                 Abschnitt fährt mit der echten Maus (`page.mouse`), hält die Uhr an
                 (`timeScale = 0`) und schaltet Bild für Bild weiter (16,7 ms). Reiterpunkte
                 kommen aus der Kamera-Projektion wie im Tooltip. Für g zeichnet ein Dev-Hook
                 (`src/archive3d/debug.ts`) jede Akte einmal als Vollfarbe ohne Licht und ohne
                 Nachbearbeitung mit derselben Kamera (ID-Bild) und vergleicht im 10-px-Raster
                 mit der Auswahl. b zählt als „abweichend“ die Schritte außerhalb der längsten
                 monotonen Folge plus Schritte ohne Auswahl, unter denen im ID-Bild eine Akte
                 liegt. Bezug für e ist die Höhe des ARCHIV-Fensters (720 px im Test).
Rot (vorher):    280 Fehler. Aquarell: a 6/37, b 4270/8882 Schritte abweichend (295
                 Umkehrungen, 10 Akten nie erreicht), c 90 Wechsel, d 27 Wechsel, e −4,6 % bis
                 −3,59 % (also nach unten, |dx|/|dy| bis 1,11), g 4456/5337 Zellen falsch,
                 h 3/37, Tooltip verdeckt 2 Reiter. Pixel praktisch gleich (a 6/37, b 4266/8872,
                 c 90, d 27, e −4,59 % bis −3,58 %, g 4462/5351, h 3/37). Realistisch: 139
                 Fehler, dann brach der Lauf ab (Browser geschlossen); zum Beispiel wanderte der
                 Reiter von 2025-ITM-71204 um 43,3 px nach unten und 48,1 px zur Seite.
Ursachen:        (1) Kippen 14° gegen Heben 0,04 m: bei der schrägen Kamera gewinnt das Kippen,
                 der Reiter geht nach unten und zur Seite. (2) Trefferziel war je Akte eine
                 unsichtbare Box an der animierten Akte; sie wanderte mit, lag in der Treppe
                 hinter den Körpern der Akten davor, und die Auswahl nahm nur die nächste Fläche
                 und verwarf sie, wenn das ein Aktenkörper war. (3) check:archive prüfte Hover
                 nur über den Tastatur-Fokus.
Fertig:          **Reines Heben.** `FOLDER.tilt`, `lift` und `nudge` entfallen. Die Akte steigt
                 nur in Welt-Richtung +Y (150 ms easeOutCubic wie bisher, beim Verlassen zurück),
                 die Nachbarn bleiben stehen, die Such-Hervorhebung (`highlightLift` 0,03) addiert
                 sich ohne Kippen. Hubhöhe je Theme in `HOVER_LIFT` (`dims.ts`): Realistisch
                 0,0215 m, Aquarell 0,0216 m, Pixel 0,0218 m.
                 **Das Sichtbare ist das Ziel.** Die unsichtbaren Treffer-Boxen der Akten sind
                 weg; Körper und Reiter tragen selbst `userData.hit` mit der ID. Eine Funktion
                 `pickHit` (`src/archive3d/pick.ts`) entscheidet für Hover, Klick, Doppelklick,
                 Tooltip, `data-hover` und die Prüfungen: Nicht Gezeichnetes zählt nicht, die
                 nächste gezeichnete Fläche entscheidet; unsichtbare Trefferflächen (Schubladen-
                 fronten, Seitenecken) gewinnen nur vor Flächen ohne eigenes Ziel. Trenner
                 (ITEM-DNA, LOG & CHAT) haben weiter keinen Hover. Hysterese war nicht nötig
                 (c = 0 Wechsel ohne sie).
                 **Hover-Zeichen je Theme**, per Bild gewählt: Realistisch ein warmer heller
                 Rahmen um den Reiter und ein schwacher additiver Schimmer (der Reiter wirkt
                 beleuchtet), Aquarell ein Rahmen in der Tintenfarbe der Linien (der Reiter wirkt
                 kräftiger gezeichnet), Pixel ein Umkehr-Rahmen (Zielfarbe invertiert, wie ein
                 XOR-Cursor) auf dem Pixelraster.
                 **Tooltip** steht neben allen Reitern der offenen Schublade (auf der Seite mit
                 mehr Platz, in Höhe des gehobenen Reiters), hat `pointer-events: none` und
                 verdeckt keinen Reiter.
                 **2D-Ersatz:** In der Liste ist die ganze Zeile das Ziel, der Knopf bleibt der
                 Tastatur-Halt.
                 `scripts/shoot-hover.mjs` nimmt Ruhe und Hover auf Akte 3, 7 und 12 auf.
Hubhöhe:         Das Fenster ist schmal. Unter etwa 0,0215 m fällt der kleinste Hub unter 2,5 %
                 (Aquarell und Pixel bei 0,0215 m: 2,49 %; Pixel bei 0,0216 m noch ein Reiter
                 knapp darunter, 2026-CHT-0090 mit knapp 18 px). Ab etwa 0,022 m verdeckt eine
                 gehobene Akte hinten in Schublade 2026 den Reiter der übernächsten Akte (dort
                 stehen die Reiter nur 11,6 px auseinander, ein halber Reiter ist 9,6 px), und
                 der senkrechte Weg durch den Reiter von 2026-CHT-0081 wechselt dreimal statt
                 höchstens zweimal (0,0225 m und 0,022 m gemessen, in Aquarell und Pixel). Daher
                 0,0215 bis 0,0218 m: e liegt bei 2,5 bis 3,1 %. Mehr Hub ginge nur mit weiter
                 auseinander stehenden Reitern, das wäre eine Änderung am Schrank.
Grün (nachher):  Realistisch: a 37/37, b 38/9282 abweichend (186 ohne Auswahl, davon 0 über
                 einer Akte, 6 Umkehrungen, 0 nicht erreicht), c 0, d höchstens 2, e 2,6 % bis
                 3,06 % nach oben (0 nach unten, |dx|/|dy| höchstens 0,35, Nachbarn 0 px),
                 f 17 ms, g 0/3902 Zellen falsch (mindestens 49 Zellen je Akte), h 37/37,
                 Tooltip verdeckt 0 Reiter.
                 Aquarell: a 37/37, b 68/8882 (179 ohne Auswahl, 0 über einer Akte, 8
                 Umkehrungen, 0 nicht erreicht), c 0, d höchstens 2, e 2,5 % bis 2,94 % nach oben
                 (|dx|/|dy| 0,35, Nachbarn 0 px), f 17 ms, g 1/3765 Zellen falsch (0 im Inneren,
                 mindestens 39 Zellen je Akte), h 37/37, Tooltip verdeckt 0 Reiter.
                 Pixel: a 37/37, b 71/8872 (177 ohne Auswahl, 0 über einer Akte, 9 Umkehrungen,
                 0 nicht erreicht), c 0, d höchstens 2, e 2,52 % bis 2,96 % nach oben
                 (|dx|/|dy| 0,35, Nachbarn 0 px), f 17 ms, g 1/3786 Zellen falsch (0 im Inneren,
                 mindestens 39 Zellen je Akte), h 37/37, Tooltip verdeckt 0 Reiter.
                 Gemessen bei Qualität Niedrig (Layout gleich wie Hoch); die Bilder bei Hoch
                 zeigen dieselbe Lage. Für schnelle Läufe beim Einstellen nimmt check:archive
                 `--drawers 2026`; die Abnahme lief mit allen vier Schubladen.
                 Eine Zelle sind 10 × 10 px, 39 Zellen also rund 3900 px² (Ziel: 300 px²).
Bilder:          Ruhe und Hover auf Akte 3, 7 und 12 in allen drei Themes, Qualität hoch,
                 vorher und nachher angesehen; in den Projektdateien unter
                 `game-server/vault-os/hover/` (nicht im Repository).
Offen:           Der Reiter des Trenners LOG & CHAT verdeckt in Ruhe einen Teil des Reiters
                 von 2026-LOG-0388 (schon vorher so, Anordnung im Schrank, nicht Teil dieses
                 Auftrags). Gemessen ist mit Software-Rendering; mit echter Grafikkarte nicht
                 geprüft.

## Runde nach Etappe 10, Teil B: Ressourcenpakete (TEXTUREN.exe) (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Gebaut von:      Opus 5.5 (Commit „Ressourcenpakete: TEXTUREN.exe und TextureStore“)
Auftrag:         Auftrag vom 12.12.2026, Teil B, Festlegungen 1 bis 10 wie vorgegeben.

Fertig:          **TEXTUREN.exe** (`src/apps/textures/`, Gruppe System, Startmenü, HILFE-Thema
                 „Ressourcenpakete“, Texte in `src/i18n/p11/textures.ts`, eigenes Symbol in
                 allen drei Themes). Reiter Pakete (Reihenfolge mit Pfeil-Knöpfen, Häkchen,
                 Entfernen, Bericht je Paket), Doppelte (beide Versionen nebeneinander,
                 „stattdessen diese nehmen“), „Das nutzt VAULT-OS“ (jede benutzte Item- und
                 Block-ID, Platzhalter grau markiert). Eingabe per Dateidialog (mehrere ZIP) und
                 per Ziehen auf das Fenster, alles per Tastatur erreichbar. Hinweis im Fenster
                 wörtlich: „Nutze nur Pakete, die du verwenden darfst. Die Dateien bleiben in
                 deinem Browser.“
                 **Lesen** (`src/textures/zip.ts`, `png.ts`, `pack.ts`): eigener ZIP-Leser mit
                 `DecompressionStream('deflate-raw')` und eigener PNG-Decoder, keine neue
                 Abhängigkeit (fflate also nicht nötig, sync:licenses unverändert). Gelesen
                 werden nur `assets/*/textures/block/**.png`, `assets/*/textures/item/**.png`,
                 deren `.png.mcmeta` und `pack.mcmeta`; alles andere wird nie entpackt. Ein
                 Paket eine Ebene tiefer (`MeinPaket/assets/...`) wird gefunden, Pakete mit
                 `textures/blocks` oder `items` (vor 1.13) bekommen „nicht unterstützt“.
                 Grenzen: 250 MB entpackt je Paket (auch gegen gelogene Größen im Verzeichnis),
                 20 000 Dateien, 4096 × 4096 px je PNG. Defekt, verschlüsselt, zu groß, kein
                 Paket: verständliche Meldung, kein Absturz. Das Lesen läuft in einem Web
                 Worker (`pack.worker.ts`) mit Fortschritt; ohne Worker auf dem Hauptthread.
                 Nachweis, dass wirklich der Worker liest: `data-textures-reader="worker"`, von
                 check:texturen (Dev-Server) und check:export (gebauter Export unter `/vault`)
                 verlangt.
                 **TextureStore** (`src/textures/store.ts`, `index.ts`): `resolve(key)`,
                 `subscribe`, `useTexture(key)`, Reihenfolge, An/Aus, Override, Bericht (gesamt,
                 neu, doppelt, davon pixelgleich, davon andere Größe). Pixelgleich = gleicher
                 64-Bit-Hash über Breite, Höhe und RGBA (eigener Hash, weil VAULT-OS oft über
                 HTTP läuft und dort kein `crypto.subtle` hat). Ablage in IndexedDB
                 (`vault-os-textures`), bleibt nach dem Neuladen, „Alle entfernen“ löscht alles.
                 **Duplikat-Regel**: Paket 1 hat Vorrang; ein Schlüssel, den ein früheres
                 aktives Paket liefert, wird später übersprungen. Jede Änderung rechnet sofort
                 neu, offene Fenster folgen ohne Neuladen.
                 **Besondere Texturen**: animierte Streifen nehmen das erste Bild, Lava bekommt
                 bis zu 4 gleichmäßig verteilte Bilder für die 4 Lava-Kacheln. Gras-Oberseite,
                 Gras-Seiten-Overlay, Laub und Wasser werden fest eingefärbt (#91BD59, #77AB2F,
                 #3F76E4, Richtwerte, nicht geprüft; so in TEXTUREN.md). Gemischte Auflösungen:
                 Die Atlas-Kachel ist die größte genutzte Auflösung (höchstens 128 px),
                 kleinere werden ganzzahlig mit Nearest vergrößert, die Textur nutzt
                 NearestFilter. Der Atlas behält seine Proportionen (Rand = Kachel / 8), damit
                 die UVs der Meshes gleich bleiben (bei 128 px: Atlas 2560 px).
                 **Theme-Entscheidung**: Paket-Texturen bleiben in allen Themes unverändert;
                 die Nachbearbeitung der Themes (Aquarell, Pixel) wirkt wie bisher über das
                 ganze Bild. Nur die eigenen Platzhalter-Kacheln werden je Theme gemalt.
                 **Tabelle ID zu Schlüssel** (`src/textures/map.ts`), gegen `blocks.ts` und
                 `atlas.ts` geprüft und in TEXTUREN.md ausgeschrieben. Truhe und Schild
                 (entity/) und das eigene Dach bleiben beim Platzhalter. Block-Items werden als
                 Würfel aus Oberseite und zwei Seiten gezeichnet.
Angeschlossen:   Gesucht mit `grep` nach `itemIcon(`, `<ItemIcon`, `artFor(`, `TILE.` und dem
                 Atlas-Aufbau. Angeschlossen: DNA-Suche (Item-Karte und Lebenslinie über
                 `apps/dna/itemArt.ts` und `Lifeline.tsx`), `apps/shared/ItemIcon.tsx` (damit
                 Inventar-App, Spielerkarte mit Inventar, Hotbar im Replay-HUD
                 `replay3d/hud/Hud.tsx` und die Vorschau in TEXTUREN.exe), Replay-Atlas
                 (`replay3d/world/atlas.ts`, `fx/materials.ts` baut die Atlanten neu und setzt
                 `needsUpdate`), das fallende Item und das Item in der Hand
                 (`replay3d/players/item.ts`, `scene.ts`). Truhen-Inhalte zeichnet das Replay
                 nicht. Archiv-Seiten, Rollback, Spielerkarte (außer dem Inventar), Forum und
                 Karte zeichnen keine Item- oder Blockbilder (nur Text und Marker); dort war
                 nichts anzuschließen. Für die Mock-Akten mit Füll-Gegenständen
                 (Diamantspitzhacke, Netheritschwert, ...) gibt es jetzt echte Item-IDs
                 (`FILLER_MATERIALS` in `data/mock/case.ts`), damit auch deren Karten ein
                 Paket-Bild bekommen können.
Prüfung:         Vitest `src/textures/textures.test.ts` (14 Tests, Pakete im Code erzeugt mit
                 `node:zlib`, keine Mojang-Dateien): ZIP gespeichert und deflate, PNG-Varianten,
                 Schlüssel und Namespaces, Unterordner, Duplikat-Regel und Gewinnerwechsel,
                 Zähler, An/Aus, Override, animierter Streifen, gemischte Auflösungen und
                 Färbung, kaputtes und verschlüsseltes ZIP, Größengrenzen, Paket vor 1.13.
                 Neu `npm run check:texturen` (Playwright, Hilfen in
                 `scripts/lib/minipack.mjs`): lädt per `setInputFiles` „Rot“ (Stein und
                 Diamant-Spitzhacke rot) und „Blau“ (dieselben Schlüssel blau, dazu Erde grün)
                 und beweist per Pixel: (a) DNA-Suche zeigt die Spitzhacke rot, (b) im Replay ist
                 Stein rot und Erde grün, (c) das Inventar-Symbol stimmt, (d) Tausch ergibt
                 Blau, (e) Entfernen bringt die Platzhalter zurück, (f) nach dem Neuladen sind
                 die Pakete noch da, (g) in allen drei Themes. Dazu ein 128-px-Paket für die
                 Budgets. Ergebnis auf dem Endstand: alle drei Themes bestanden; mit dem
                 128-px-Paket Atlas 2560 px, Replay bei Hoch höchstens 47.860 Dreiecke und 87
                 Draw Calls (Realistisch; Aquarell 47.844 / 71, Pixel 29.628 / 39), Archiv
                 höchstens 40 Draw Calls (Grenzen 150.000 / 250 und 120).
                 check:export prüft zusätzlich, dass der Export kein ZIP, kein `pack.mcmeta` und
                 keinen Ordner `assets/minecraft/` enthält.
Offen:           Modelle, Blockstates, Entity-Texturen, OptiFine/CTM und Pakete vor 1.13 werden
                 bewusst nicht unterstützt (TEXTUREN.md). Die Einfärbung ist ein Richtwert, je
                 Biom färbt das Spiel anders. Mit echten Paketen aus dem Netz nicht geprüft (nur
                 mit im Test erzeugten Paketen).
Nachtrag:        Im Gesamtlauf vor dem Release fiel check:plugin durch: Die Fenster-Tabelle
                 in `docs/ARCHITEKTUR.md` muss jeden Eintrag der Registry nennen, TEXTUREN.exe
                 fehlte seit diesem Teil. Die Zeile ist nachgetragen (eigener Commit), der
                 Check ist wieder grün. Nach Teil B und C hatte ich check:plugin übersehen.

## Runde nach Etappe 10, Teil C: Welt als Text („vaultscene“) (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Gebaut von:      Opus 5.5 (Commit „Welt als Text: vaultscene, Leser im Worker, Bereich WELT“)
Auftrag:         Auftrag vom 12.12.2026, Teil C. Format und Messwerte in
                 `docs/WELTFORMAT.md`, dort auch die Plugin-Regeln als ENTWURF.

Fertig:          **Format** (`src/replay3d/world/vaultscene.ts`): JSON, auch als `.json.gz`
                 (an den ersten Bytes erkannt, `DecompressionStream('gzip')`). Pflicht:
                 `format`, `version` 1, `world`, `dimension`, `bounds`, `palette` (echte
                 Blockzustände als Text), `chunks`, `focus`; dazu `important`, `extras`,
                 `source`, `createdAt`. Chunks an Weltkoordinaten ausgerichtet, je Spalte Paare
                 aus Anzahl und Palette-Index in der Reihenfolge y, z, x, leere Luftschichten
                 oben und unten entfallen. Eine Zeile je Chunk, damit Diffs lesbar bleiben.
                 **Spalte statt Sektion** nach Messung: gezippt 2,59 MB gegen 2,72 MB für
                 16er-Sektionen mit eigener Palette, und einfacher.
                 **Exporter**: `npm run scene:export` schreibt aus dem Diorama-Generator
                 (Seed 88492) `public/scenes/tatort-demo.vaultscene.json` (17.257 Byte, gzip
                 3.457 Byte, 25 Spalten, 17 Blockarten). Der Generator bleibt für Tests und als
                 Rückfall.
                 **Leser** (`build.ts`, `build.worker.ts`, `loadScene.ts`): `World` hat jetzt
                 eigene Grenzen je Instanz; Licht, Höhlenkanten, Mesher, Overlays, Minikarte,
                 Kameras und Sichtlinien lesen sie von der Welt statt aus `layout.ts`. Höhen,
                 Fackeln und Bäume leitet der Leser aus den Blöcken ab. Dekodieren, Licht und
                 Meshes laufen in einem Web Worker mit Fortschritt; die Puffer kommen als
                 Transfer zurück. Ohne Worker läuft derselbe Code im Hauptthread; dass im
                 Export wirklich der Worker baut, prüft check:export
                 (`data-world-where="worker"`). Blocknamen gehen über `blockNames.ts` auf
                 dieselben Kacheln wie in Teil B; unbekannte Blöcke werden graue Kisten und
                 je Name gezählt.
                 **Nicht geladene Chunks** sind Luft. Figuren dort zeigen nur den Namensmarker
                 mit „außerhalb der geladenen Chunks“ (statt durch den Boden zu fallen).
                 **Bereich WELT** in REPLAY.exe (`panels/WorldPanel.tsx`, alle Themes): Datei,
                 Größe, Chunk-Spalten, Blockarten, Grenzen; Auswahl „Nur wichtige Chunks“
                 (Standard), Radius 1, 2, 4, 8 (Radien, die die Datei schon abdecken,
                 entfallen), „Alle“; Knopf „3D-Welt erstellen“ mit Fortschritt (Phase, Spalten
                 x von y, Dreiecke, Dauer), Hinweis „Kann dauern“ bei großen Mengen, Bericht
                 danach. Wichtige Chunks: `important` der Datei plus aus der Akte die Orte der
                 Ereignisse, die Wegpunkte im Zeitfenster und der Mittelpunkt des Zeugenradius,
                 je mit 1 Chunk Rand (Beispielwelt: 21 von 25 Spalten).
                 **Budget**: 100.000 Welt-Dreiecke und 100 Welt-Meshes je Aufbau, damit das
                 Bild bei Hoch unter 150.000 Dreiecken und 250 Draw Calls bleibt, dazu höchstens
                 40 Millionen Zellen im Raster. Gebaut wird vom Tatort nach außen; wird eine
                 Grenze erreicht, fehlen die entferntesten Spalten und das wird gemeldet.
                 Niedrig kürzt wie bisher mit `nearChunks`.
                 **Akten-Assistent**: [3D-TATORT-REPLAY GENERIEREN] macht im Prototyp den
                 Schnappschuss (aus dem Generator, mit `important` aus der Akte), zeigt im
                 Fortschritt Größe und Chunk-Zahl und öffnet das Replay mit dieser Datei.
Entscheidungen:  Beim Öffnen baut das Replay gleich die wichtigen Chunks, damit es wie bisher
                 ohne Klick eine Welt zeigt. Ein neuer Aufbau tauscht die Engine aus und behält
                 Zeit, Kamera, Regie und offenen Reiter (Zustand im Render angepasst, kein Ref im
                 Render). Der Canvas bekommt dabei einen neuen Schlüssel, sonst zeichnete er
                 die alte Engine weiter. Der Fortschritt wird mit `flushSync` gezeichnet, weil
                 die Worker-Nachrichten sonst hinter einem schweren 3D-Bild liegen bleiben.
                 Fackeln stehen jetzt in Blockreihenfolge statt in Generator-Reihenfolge (die
                 Liste ist dieselbe, der Round-Trip prüft das).
Prüfung:         Vitest `vaultscene.test.ts` (11 Tests): Round-Trip Generator, Export, Laden
                 ergibt ein byte-gleiches Raster aller 406.912 Blöcke, gleiche Höhen, Fackeln,
                 Bäume, gleiches Licht und gleiche Meshes; gzip; Formatfehler (kaputtes JSON,
                 falsches Format, falsche Version, fehlendes Feld, Palette-Index außerhalb,
                 zu kurze Läufe, kaputtes gzip); unbekannte Blöcke; fehlende Chunks; nur
                 wichtige Chunks; weniger Dreiecke bei kleinerer Auswahl; Budget-Abbruch;
                 Zellgrenze.
                 Neu `npm run check:welt` (Playwright, alle drei Themes): Auswahl wechseln, „3D-
                 Welt erstellen“, Fortschritt sichtbar, die Dreiecke fallen mit kleinerer
                 Auswahl, Budget im Bild, Bau im Worker, kein Konsolenfehler, Akten-Assistent
                 öffnet das Replay mit `tatort-2026-ITM-88492.vaultscene.json`. Ergebnis auf
                 dem Endstand in allen drei Themes: alle 25 Spalten 68.376 Welt-Dreiecke,
                 wichtige 21 Spalten 65.652, Radius 1 (9 Spalten) 45.008; im Bild höchstens
                 49.872 Dreiecke.
                 **Bilder vorher und nachher** (`scripts/shoot-welt.mjs`, 3 Themes, 5 Kameras
                 beim Fall um 00:33:40.412, Qualität hoch; vorher aus einem Worktree auf dem
                 Stand vor Teil C): Abweichung über dem Rauschen zweier Vorher-Aufnahmen
                 (4 × 4 verkleinert, Schwelle 24 Stufen) höchstens 0,89 % (Pixel, Bodycam) bei
                 „Alle“ und 0,80 % bei „wichtig“; Realistisch 0,00 %, Aquarell höchstens
                 0,63 %. Bilder und Vergleichsskript in den Projektdateien unter
                 `game-server/vault-os/welt/`.
Messung:         Große Testwelt (`npm run scene:measure`, im Test erzeugt, nicht im Repo),
                 Werte in WELTFORMAT.md. 32 × 32 Spalten, Höhe −64 bis 320: Text 15,10 MB,
                 gzip 2,59 MB; Radius 4: 844.632 Dreiecke, Meshes 1,3 s; Radius 8: 3,0 Mio.
                 Dreiecke, 5,4 s; alle: 10,4 Mio. Dreiecke, 16,4 s (ohne Budget). Wörtlich
                 32 Spalten: Text 0,44 MB, gzip 78,7 KB; 4 Spalten 66.058 Dreiecke, 8 Spalten
                 123.930, alle 32 376.420. Der Engpass ist das Dreiecksbudget, nicht die Datei.
                 Vorschlag (nicht gebaut): Greedy Meshing und das Weglassen unsichtbarer
                 Höhlenflächen.
Offen:           `extras` (Schilder, Truhen) wird gelesen, aber noch nicht gezeichnet. Die
                 Blocktabelle kennt nur die Blöcke des Dioramas; Wasser, Sand, Erze und
                 Steinsorten erscheinen als graue Kisten. Ladezeiten im Browser nur für die
                 Beispielwelt gemessen (Worker, Software-Rendering: Blöcke 36 bis 45 ms, Licht
                 19 bis 21 ms, Meshes 125 bis 159 ms), die große Testwelt nur in Node.


## Runde nach Etappe 10, Teil D: check:os im Pixel-Theme, Ursache gefunden (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Gebaut von:      Opus 5.5 (Commit „check:os: Ziehen verliert das Fenster nicht mehr“)
Auftrag:         Auftrag vom 12.12.2026, Teil D. In Etappe 10 fiel check:os einmal im
                 Pixel-Theme beim Ziehen durch („window did not follow the drag“, das Fenster
                 folgte nur dem ersten von acht Mausschritten), die Wiederholung war grün.

Läufe mit dem alten Check (nur um ein Ereignis-Protokoll ergänzt), Dev-Server:
                 Pixel einzeln 10 von 10 grün (46 bis 49 s), Realistisch 3 von 3 (50 bis 51 s),
                 Aquarell 3 von 3 (51 bis 54 s), Pixel unter Volllast (4 rechnende
                 Node-Prozesse auf 4 Kernen) 5 von 5 (56 bis 58 s), alle drei Themes
                 nacheinander wie im Etappe-10-Lauf 3 von 3 (137 bis 141 s). 30 Theme-Läufe
                 ohne Fehler; so nicht reproduzierbar.
Ursache:         Nachgewiesen, als der Check auf Zustände statt auf Zeit wartete: Er begann
                 danach früher zu ziehen, und gleich der erste Pixel-Lauf zeigte den Fehler
                 wieder (Fenster 23/11 statt 180/90 px), diesmal mit Protokoll. Es zeigt: `pointerdown` auf der Titelleiste, `gotpointercapture`, eine
                 Bewegung, dann `lostpointercapture` am Dokument (die Titelleiste war aus dem
                 Dokument entfernt), alle weiteren Bewegungen landen im Ladebild des Fensters.
                 Grund: Solange der Code eines Programms lädt, zeigt der Fenster-Manager einen
                 Lade-Rahmen mit eigener Titelleiste. Kommt das Programm, ersetzt es diesen
                 Rahmen, und die Titelleiste ist ein neues Element. Die Zieh-Listener hingen
                 an der alten Titelleiste und gingen mit ihr verloren. Zwei Dinge machten den
                 Test dafür anfällig: Der Marker `data-app-ready`, auf den der Test wartet,
                 stand auch im Lade-Rahmen (entgegen seinem Kommentar), und danach wartete der
                 Test fest 250 ms. War der Code nach 250 ms noch nicht da, brach das Ziehen ab.
                 Unter Last fasst der Browser die Bewegungen meist zu einer zusammen, dann fiel
                 es nicht auf; das erklärt die Seltenheit.
Fertig:          **Programm** (`src/os/WindowManager.tsx`): Verschieben und Größe ändern hören
                 auf Bewegung und Loslassen am Fenster (`window`), gefiltert nach dem Zeiger,
                 nicht an der Titelleiste. Wird die Titelleiste während des Ziehens ersetzt,
                 folgt das Fenster trotzdem. Das war ein echter Fehler für Nutzer, die ein
                 Fenster gleich nach dem Öffnen ziehen. Der Lade-Rahmen trägt den Marker
                 `data-app-ready` nicht mehr (`AppFrame` mit `fallback`).
                 **Check** (`scripts/check-os.mjs`): `dragTitle` wartet auf Zustände: Das
                 Fenster hat keine laufende Öffnungs-Animation, der Druck ist als
                 `pointerdown` angekommen, jeder Mausschritt ist als `pointermove` angekommen,
                 bevor der nächste startet, und nach dem Loslassen ist `pointerup` verarbeitet
                 und zwei Bilder sind gezeichnet. Statt der festen 250 ms nach dem Öffnen wartet
                 er, bis das Fenster aktiv ist und keine Animation mehr läuft. Strecke, Schritte
                 und Erwartungen sind unverändert. Neu und strenger: Die Titelleiste muss die
                 Zeiger-Erfassung vor der ersten Bewegung haben und bis zum Loslassen
                 behalten, und jede Zieh-Meldung enthält das Ereignis-Protokoll. Neuer
                 Regressionsschritt: ALARME wird geöffnet und sofort auf dem Lade-Rahmen
                 gezogen (160/70 px); das Fenster muss trotz ersetzter Titelleiste folgen.
Gegenprobe:      Mit dem alten `WindowManager.tsx` folgte das Fenster in einer eigenen Probe
                 3 von 3 Mal nur dem ersten Schritt (23/11 px, genau das Bild aus Etappe 10);
                 im Protokoll kam das Programm 27 bis 32 ms nach dem Drücken, 3 ms später
                 `lostpointercapture`. Mit dem neuen Code 3 von 3 Mal 180/90 px. Der neue
                 Regressionsschritt in check:os fällt mit dem alten Code durch (20/9 statt
                 160/70 px) und besteht mit dem neuen.
Prüfung:         Mit dem endgültigen Check (inklusive Regressionsschritt) und dem neuen Code:
                 Pixel 10 von 10 grün (45 bis 48 s), Realistisch 3 von 3 (47 bis 49 s),
                 Aquarell 3 von 3 (51 bis 54 s). In allen 16 Läufen meldete der
                 Regressionsschritt „early drag 160/70 px, title bar replaced during the
                 drag“, der Fall wurde also jedes Mal wirklich geprüft. Vor dem
                 Regressionsschritt lief der robuste Check ebenfalls 10 + 3 + 3 Mal grün.
                 Logs lagen in /tmp und sind nicht im Repo.

## Release 1.4.0 vorbereitet (Opus 5.5)
Status:          fertig                          Datum: 2026-12-12
Gebaut von:      Opus 5.5 (Commit „Release 1.4.0 vorbereiten“)
Auftrag:         Auftrag vom 12.12.2026, Teil E. Basti erlaubt dieses Release ausdrücklich.
Gesamtlauf:      Auf dem Endstand nach Teil D (cacef45), nacheinander auf dem Dev-Server
                 (4 Kerne, Software-Rendering), alle grün: typecheck, lint, format:check,
                 test (68 Tests in 9 Dateien), npm audit (0 Schwachstellen), check:plugin,
                 check:styleguide (19 s), check:os (148 s), check:p0 (197 s), check:p1
                 (306 s), check:p2 (66 s), check:replay (674 s), check:themes (74 s),
                 check:gfx (23 s), check:states (138 s), check:alpha (32 s), check:texturen
                 (181 s), check:welt (81 s), tour in allen drei Themes (234 s), check:archive
                 mit allen Abschnitten und Hover in allen vier Schubladen (2973 s),
                 check:export --build für „/“ (116 s) und mit --base-path /vault (102 s; je
                 20 Programme aus dem Startmenü, Replay-Welt und Textur-Paket im Worker).
                 Der Export enthält kein Textur-Paket (keine .zip, kein pack.mcmeta).
                 Ehrlich: Nach Teil A und B liefen auf den Zwischenständen typecheck, lint,
                 format:check und test sowie die Checks des jeweiligen Teils; check:plugin
                 hatte ich dabei übersehen (Nachtrag bei Teil B). Der vollständige Lauf aller
                 Prüfungen ist dieser hier auf dem Endstand.
Docker:          Der Docker-Daemon ließ sich in der Cloud-Sitzung starten. `docker build .`
                 scheitert dort in der Panel-Stufe an `apt-get` (deb.debian.org ist aus der
                 Sitzung nicht erreichbar), nicht am Code. Die VAULT-OS-Stufe
                 (`--target vault`) baut durch, mit einer Kopie des Dockerfiles, die nur das
                 Zertifikat des Ausgangs-Proxys der Sitzung einfügt; das Ergebnis liegt unter
                 /vault/ (Pfade `/vault/_next/...`), mit Beispielszene, ohne Paket. Das ganze
                 Image ist hier also nicht geprüft; das baut der Workflow beim Tag.
Versionen:       `backend/main.py` (FastAPI-Version) auf 1.4.0. `web/app.js`, `web/index.html`
                 und `web/style.css` hat der Release-Commit von 1.3.0 zwar geändert, sie
                 tragen aber keine Versionsnummer (nur Kommentare wie „v1.2.4:“ an einzelnen
                 Funktionen), daher dort nichts zu erhöhen. CHANGELOG: Abschnitt
                 „[1.4.0] - 2026-12-12“ mit Hinzugefügt, Geändert, Behoben und dem Hinweis
                 auf `CRAFTCONTROL_TOKEN`. Das Panel selbst ist seit 1.3.0 unverändert.

## Runde 1.5.0, Teil A: Bedienung und Darstellung (Opus 5.6)
Status:          fertig                          Datum: 2026-12-24
Gebaut von:      Opus 5.6 (Commit „Bedienung: nichts mehr abgeschnitten …“)
Auftrag:         „Schau dir jeden Knopf an … manchmal ist so eine Markierung, wenn man
                 drüber hovert, und manchmal generell abgeschnitten.“
Vorgehen:        Neue Prüfung `check:ui` (scripts/check-ui.mjs, scripts/lib/clip.mjs). Sie öffnet
                 jedes Programm in Standard-, Mindest- und kleiner Größe, misst jeden Text, jeden
                 Knopf, jede Liste, jedes Menü samt Untermenüs und Tooltips gegen das, was sie
                 abschneidet, und vergleicht jedes Bedienelement vor und nach dem Hovern.
Gefunden:        Rund 90 Stellen. Die größten: drei Menüs des Replays lagen unsichtbar unter der
                 Szene; Auswahllisten und Tooltips wurden vom Fenster abgeschnitten; Hover und
                 „ausgewählt“ sahen gleich aus; Untermenüs liefen aus dem Bild; Schilder im Replay
                 und Namen auf der Karte überdeckten sich.
Entscheidungen:  - Auswahllisten und Tooltips hängen am Schreibtisch, nicht mehr im Fenster.
                 - Eigene Farben für Hover und Auswahl in allen drei Themes.
                 - Gekürzte Texte zeigen beim Hovern den ganzen Text.
                 - Mindestgrößen der Fenster so, dass dort nichts abgeschnitten ist.

## Runde 1.5.0, Teil B: Aussehen je Server (TEXTUREN.exe) (Opus 5.6)
Status:          fertig                          Datum: 2026-12-24
Auftrag:         Eigenes Paket hochladen; je Server automatisch die Texturen seiner Version oder
                 eine feste wie 1.21.3; wahlweise alle Server wie das Paket; aus dem zweiten Paket
                 nur, was im ersten fehlt.
Ergebnis:        Neuer Reiter „Server“. Reihenfolge überall: Paket 1, Paket 2 …, gewählte
                 Minecraft-Version, Platzhalter. Beschreibung in TEXTUREN.md.
Entscheidungen:  - Die Minecraft-Texturen holt das Panel (`backend/textures.py`), nicht der Browser:
                   Mojang erlaubt keine Abfragen aus fremden Seiten. Nur Mojang-Adressen, SHA-1
                   geprüft, nur Block- und Item-Bilder, einmal je Version.
                 - Es wird nichts mitgeliefert. Ohne Panel geht die eigene `1.21.3.jar`.
                 - „Alle Server wie meine Pakete“ ist an, damit ein geladenes Paket sofort wirkt.
                 - „Fehlende Texturen aus“ steht am Anfang auf „Keine“: Ohne Zustimmung lädt das
                   Panel nichts von Mojang.
                 - Die Vorschau kennt nur einen Beispielserver. Welches Aussehen gerade gilt,
                   wählt deshalb „Anzeigen“ für das ganze System.
Prüfung:         vitest (servers.test.ts), dev/test_textures.py gegen dev/fake_mojang.py,
                 check:texturen mit neuem Abschnitt (g) in allen drei Themes.

## Runde 1.5.0, Teil C: Unfertige Funktionen (Opus 5.6)
Status:          fertig                          Datum: 2026-12-24
Auftrag:         „Mach es fertig! Es gibt noch viele Bugs und vieles ist nicht perfekt oder fertig.“
Vorgehen:        Alle Stellen gesucht, die nur „in der Vorschau nicht verfügbar“ oder „Keine Daten“
                 meldeten (rund 20). Jede tut jetzt, was darauf steht. Das alte Hinweisfenster gibt
                 es nicht mehr.
Ergebnis:        - SERVER_PANEL: Dateien umbenennen, löschen, herunterladen; Editor und NBT-Editor
                   speichern; Konsole mit rund 30 Befehlen, Tab-Ergänzung und Download; eigene
                   Zeitpläne, die zur eingestellten Zeit laufen; Backup einspielen.
                 - SPIELER und ADMIN: Verwarnung, Mute, Kick und Ban mit Grund, Ban aufheben,
                   Rundnachricht, Beobachten. Alle Fenster zeigen dieselbe Liste „online“.
                 - INVENTAR: Item geben und entfernen, Inventar leeren.
                 - FORUM: Thema anpinnen, schließen, verschieben, löschen.
                 - ARCHIV: Akte als PDF. KARTE: Bild speichern, eigene Karten für Nether und Ende.
                 - EINSTELLUNGEN: Zwei-Faktor-Anmeldung mit echtem QR-Code (RFC 6238), IP-Liste.
                 - Desktop: Symbole umbenennen (Menü oder F2). Papierkorb: einzeln wiederherstellen
                   und löschen. Notizblock: öffnen, speichern, Schriftart, Größe.
Gefunden:        Beim Durchklicken zwei Fehler in allen Menüs: Nach einer Wahl im Untermenü blieb das
                 Hauptmenü offen, und ein Klick auf das Nachbarmenü schloss es sofort wieder.
                 Beim Öffnen stand kurz Falsches („Kein Inventar gesichert“, „Kein Spieler online“,
                 „0 Zeilen“), obwohl noch geladen wurde; jetzt steht dort „Wird geladen“.
                 In DNA_SUCHE lief im Aquarell-Theme Text aus der Item-Karte über die Zeitleiste.
                 `check:ui` hatte das übersehen und misst jetzt auch, ob Text seinen Kasten verlässt.
                 Links, eingeschaltete Knöpfe und das Logo zeigten beim Hovern nichts.
Entscheidungen:  - Änderungen am Beispielserver gelten bis zum Neuladen der Seite. Dauerhaft im
                   Browser bleiben nur Notizblock und Symbolnamen (dazu wie bisher Darstellung und Pakete).
                 - Auch die Zwei-Faktor-Anmeldung gilt nur bis zum Neuladen, damit sich niemand aus
                   der Vorschau aussperrt.
                 - Stopp, Neustart, Löschen und Sanktionen brauchen weiter die PIN und stehen im Audit-Log.
                 - Das Gelände von Nether und Ende ist wie die Oberwelt erzeugt, nicht aus einer Welt
                   gelesen. Im Fall passiert dort nichts, das steht neben der Karte.
Prüfung:         vitest (state.test.ts, lib.test.ts), neu `check:funktionen` in allen drei Themes,
                 dazu die angepassten check:os, check:p1 und check:archive.

## Runde 1.5.0, Teil D: Test mit echten Minecraft-Texturen (Opus 5.6)
Status:          fertig                          Datum: 2026-12-24
Vorgehen:        Das Panel gegen die echten Mojang-Adressen laufen lassen und sieben Versionen
                 geladen: 1.13, 1.16.5, 1.19.4, 1.21.3, 1.21.4, 1.21.11 und 26.4.1. Je Version rund
                 5 Sekunden und unter 1 MB.
Ergebnis:        - Alle Dateinamen aus `src/textures/map.ts` gibt es. Es fehlt nur, was die
                   Version noch nicht kannte (`netherite_sword`, `deepslate`).
                 - Die Farben für Gras, Laub, Wasser und Leder stimmen mit den Spieldateien überein.
                 - Fertige Seite im Panel: zwei eigene Pakete, ein Server auf „Automatisch“ (1.21.4),
                   einer auf 1.21.3. Jede Textur kommt aus der erwarteten Quelle.
Gefunden:        Truhe und Hüttendach blieben auch mit Paket beim Platzhalter, den Lederstiefeln
                 fehlten Sohle und Nähte. Im Replay lag ein Namensschild unter der Anzeige oben links.
Entscheidungen:  - Die Truhe wird aus `entity/chest/normal.png` geschnitten (`src/textures/chest.ts`),
                   für die Anordnung vor und seit 1.15. Mit 1.13, 1.21.3 und 26.4.1 angesehen.
                 - Das Dach nimmt `block/spruce_planks`, weil der Block Fichtentreppen sind.
                 - Das Schild bleibt Platzhalter, es wird nirgends gezeichnet.
Prüfung:         vitest (chest.test.ts), dev/test_textures.py, check:texturen und check:replay in allen
                 drei Themes (neu: kein Schild liegt unter der Anzeige), check:ui für TEXTUREN, REPLAY
                 und INVENTAR, check:export für `/` und `/vault`.

## Runde 1.5.1: Kameras im 3D-Replay (Opus 5.6)
Status:          fertig                          Datum: 2026-12-24
Auftrag:         „Da war das Problem so, dass die Kamera dann irgendwie so komisch war … der
                 3D-Replay und so, das war irgendwie ganz weird.“
Vorgehen:        Die Prüfrunde zu 1.5.0 hatte nur Knöpfe und Anzeigen im Replay geprüft, nicht die
                 Bewegung. Jetzt lief das ganze Replay (31.500 Bilder) durch jede Kamera; gemessen
                 wurden Drehung, Weg, Abstand zur Figur und ob das Bild in einem Block steht.
Gefunden:        - Drohne und Marker-Kamera suchten in jedem Bild neu nach einem freien Platz. In den
                   Stollen sprangen sie von einer Seite zur anderen und durch die Figur hindurch.
                 - Einige Wegpunkte liegen genau auf der Kante eines Blocks. POV und Bodycam standen
                   dort in der Wand (SpielerX 2.513 Bilder, SpielerZ immer) und zeigten den Himmel.
                 - An Ecken dreht sich der Kopf 176° in 250 ms, „schaut sich um“ schwenkt ±70° in 3 s.
                 - A und D der freien Kamera vertauscht, Ziehen verkehrt herum, beim Wechsel blitzte
                   das neue Bild vor der Überblendung auf, „Hinfliegen“ ging quer durch den Berg.
Ergebnis:        - `cameras/planner.ts`: Drohne und Marker-Kamera planen neun Sekunden voraus. Alle
                   250 ms werden 24 Richtungen in fünf Höhen nach Platz, Wunschwinkel und Drehung
                   bewertet, der günstigste Weg gewinnt. Wo keine Richtung Platz hat (Tür der Hütte),
                   geht die Kamera den Weg der Figur, 2,2 Blöcke hinter oder vor ihr.
                 - `cameras/follow.ts`: POV und Bodycam nehmen weiche Mittelwerte aus der Zeit davor
                   und danach, immer 0,3 Blöcke von Wand, Boden und Decke entfernt.
                 - Figuren werden neben der Wand gezeichnet statt halb darin. Die Wegpunkte aus dem
                   Plan bleiben unverändert, nur die Zeichnung weicht aus.
                 - Überblendung als Kopie des letzten Bildes auf einer zweiten Zeichenfläche.

                 | Ganzes Replay, SpielerX | größte Drehung | jetzt | Bilder im Block | jetzt |
                 | --- | --- | --- | --- | --- |
                 | Auto-Regie | 4.362 °/s | 213 °/s | 2.076 | 0 |
                 | POV | 704 °/s | 230 °/s | 2.513 | 0 |
                 | Bodycam | 834 °/s | 213 °/s | 1.835 | 0 |
                 | Drohne | 8.597 °/s | 159 °/s | 984 | 0 |
                 | Marker-Kamera | 9.353 °/s | 221 °/s | 2.529 | 1 |

Entscheidungen:  - Abweichung von PLAN 11.6: geplanter Weg statt Feder (0,35 s). Eine Feder reagiert
                   erst an der Wand, und in einem zwei Blöcke breiten Stollen ist es dann zu spät.
                 - Abweichung von PLAN 11.5: „schaut sich um“ mit höchstens 55° je Seite und Pausen,
                   8,4 s je Runde, und nur so weit, dass der Blick nicht direkt an der Wand endet.
                   Der Regiepunkt um 00:32:40 zeigt das 31 s lang durch die Augen von SpielerX.
                 - Der Weg aus der Hütte führt einen halben Block weiter aus der Tür, bevor er abbiegt.
                 - Anflug nur bei Sicht und bis 16 Blöcke, sonst Überblendung.
                 - Rest: Mit der Marker-Kamera wählt der Nutzer den Winkel. An der engsten Biegung
                   (SpielerY, 00:30:40) streift sie noch für 0,1 s eine Blockkante und dreht sich mit
                   370 °/s, springt aber nicht.
Prüfung:         Neu `cameras/rig.test.ts` (ganzes Replay, alle Kameras, dazu Ziehen und Flugtasten),
                 vitest gesamt (133), check:replay, check:themes, check:states, check:p0, check:p1,
                 check:p2, check:gfx, check:welt, check:texturen und check:ui (Replay) in allen drei
                 Themes, check:funktionen, check:export für `/` und `/vault`.
                 Vorher und nachher gefilmt: Hütte, Stollen und der Blick um 00:32:42.

## VaultLog Etappe 1: Aufzeichnen (Opus 5.6)
Status:          fertig                          Datum: 2026-12-25
Auftrag:         „Wie können wir es echt funktional machen? Es soll besser als CoreProtect sein.“
                 Vorschlag in fünf Etappen, „Ja!!“ zu Etappe 1.
Ergebnis:        - Das Plugin schreibt in eine SQLite-Datei: Blöcke, Behälter, Wesen, Chat, Befehle,
                   Sitzungen, Bewegungen, Inventare. `/vl` sucht darin, deutsch und englisch.
                 - Schreiben und Suchen laufen neben dem Spiel. Ist die Datenbank gesperrt oder die
                   Platte voll, warten die Einträge (bis 1 Million) und werden nachgeholt.
Entscheidungen:  - Paper 1.21.4 und Java 21 als Grundlage statt 26.3 und Java 25, sonst liefe das
                   Plugin nur auf den neuesten Servern.
                 - `V002__compact_log.sql`: Nummern statt Texte, rund 110 Byte je Block mit Indizes.
                   Die Namen aus PLAN 13.5 bleiben als Sichten.
                 - Nicht aufgezeichnet, weil es nur die Datenbank füllt: Monster ohne Namen, Schafe,
                   Druckplatten, fließendes Wasser ohne Schaden. Kolben und Kobble-Generatoren höchstens
                   alle 5 Minuten je Stelle.
                 - Befehle mit Passwörtern und eigene Suchen stehen nicht im Befehlsprotokoll.
                 - `config.yml` bleibt gleich PLAN 9.20. Die Sprache folgt dem Spiel jeder Person.
                 - check:plugin prüfte bisher, dass das Plugin NICHTS tut. Jetzt gilt das nur noch für
                   die unfertigen Pakete, dafür wird V002 mit DB-SCHEMA.md verglichen.
Gefunden:        - Der Löschauftrag gab keinen Platz frei (Treiber lehnt die Abfrage ab), Test ergänzt.
                 - Der erste Block mit Inhalt bremste den Server einmalig, die Tabelle entsteht jetzt
                   beim Start.
                 - Über RCON kam die Antwort einer Suche nie an, sie steht jetzt im Server-Log.
Prüfung:         `gradlew build` (JUnit), dev/play.mjs mit zwei Testspielern und dev/check.py mit 29
                 Prüfungen auf Paper 1.21.6, 1.21.11 und 26.1.2, alle richtig. 300 TNT auf 32.000 Blöcken
                 und 100 Truhen auf 1.21.11 und 26.3: rund 25.000 Einträge, nichts verloren, mittlerer
                 Tick 16 bis 19 ms mit und 21 ms ohne Plugin (Schwankung größer als der Unterschied),
                 längster Tick 120 ms mit und 83 ms ohne. Server mitten im Schreiben beendet
                 (kill -9): Datenbank unbeschädigt.
Offen:           Auf 26.3 gab es noch keinen Testspieler, weil mineflayer nur bis 26.1 geht. Kein Test mit
                 echten Leuten, anderen Plugins oder über mehrere Tage.

## VaultLog Etappe 2: Zurücksetzen (Opus 5.6)
Status:          fertig                          Datum: 2026-12-25
Auftrag:         Nächster Schritt des vorgeschlagenen Plans, angestoßen vom Projekt-Koordinator, während
                 Basti nicht da war. Nur auf Testservern in der Cloud, sein Server blieb unberührt.
Ergebnis:        - `/vl rollback`, `confirm`, `cancel`, `undo`, `restore` und `/vl inv` (Paket `rollback/`).
                 - Vorschau mit Geisterblöcken, die nur die eigene Person sieht.
                 - Blöcke, Truheninhalte, Schilder, Banner, Köpfe, Tiere, Rahmen, Bilder, Rüstungsständer.
Entscheidungen:  - Ohne Bestätigung ändert sich nichts, und `t:` mit `u:` oder `r:` ist Pflicht.
                 - Wo später jemand anderes baute oder etwas in die Truhe legte, bleibt es stehen
                   (`#force` hebt das auf). Türen öffnen zählt nicht als Bauen.
                 - `undone` enthält die Nummer des Zurücksetzens statt nur 1. So nimmt `undo` genau dieses
                   eine zurück, auch wenn der Server mittendrin abstürzte.
                 - Feuer kommt nie zurück und wird rund um verbrannte Stellen gelöscht, außer auf Netherrack.
                 - Kolben melden nicht jede Fahrt. Steht der verschobene Block woanders, bleibt die Stelle.
                 - Eine Rückgabe von Inventaren löscht nie etwas und macht vorher selbst eine Aufnahme.
Gefunden:        - Rahmen und Bilder verloren im Abbild des Servers ihre Richtung, dafür gibt es jetzt
                   `watch/EntityForm`. Vor 0.3.0 zerstörte Rahmen lassen sich darum nicht zurückholen.
                 - Doppeltruhen werden ohne Ereignis zu einzelnen, wenn eine Hälfte fehlt. Die stehen
                   gebliebene Hälfte wird nach dem Zurücksetzen angepasst.
                 - Was jemand aus einer noch offenen Truhe nahm, fehlte beim Zurücksetzen.
                 - Feuer brannte nach dem Zurücksetzen weiter und zerstörte alles noch einmal.
Prüfung:         `gradlew build` (JUnit, 11 neue Tests für `RollbackPlan`). dev/undo.mjs auf Paper 1.21.6,
                 1.21.11 und 26.1.2: Alex bestiehlt, verbrennt und sprengt ein Dorf, danach sind alle
                 26.010 Blöcke im Ausschnitt, alle Truhen und Wesen wie vorher; Steves Goldblock bleibt.
                 Auf 26.3 ohne Testspieler: 27.577 gesprengte Blöcke samt Truhen in 1,0 s zurück,
                 Block für Block gleich, längster Tick in der Zeit danach 93 ms. Server mitten im
                 Zurücksetzen beendet (kill -9): Datenbank unbeschädigt, nach `undo` und neuem Zurücksetzen
                 alles gleich. dev/play.mjs und check.py: weiter alle 29 Prüfungen richtig.
Offen:           Gestohlene Items im Inventar der Person bleiben dort und sind danach doppelt da (Etappe 4,
                 Item-DNA). WorldEdit wird nicht aufgezeichnet, also auch nicht zurückgesetzt. Kein Test
                 mit echten Leuten, anderen Plugins oder über mehrere Tage.

## VaultLog Etappe 3: Echte Daten in VAULT-OS (Opus 5.6)
Status:          fertig                          Datum: 2026-12-25
Auftrag:         Nächster Schritt des vorgeschlagenen Plans, angestoßen vom Projekt-Koordinator, während
                 Basti nicht da war. Nur auf Testservern in der Cloud, sein Server blieb unberührt.
Ergebnis:        - `/vl web` öffnet VAULT-OS im Browser, geliefert vom Plugin selbst (Pakete `api/`,
                   `security/`, Migration V004). Zweiter Build der Web-App mit `npm run build:plugin`.
                 - Echte Daten: Übersicht, Spieler, Chat, Karte mit Gelände und Wegen, Inventare,
                   Protokoll, Auslastung, Vorschau zum Zurücksetzen, Audit-Log.
                 - Archiv, DNA-Suche, Replay, Alarme und Lockdown sagen, dass es dafür noch nichts gibt.
Entscheidungen:  - Webserver aus dem JDK statt einer Bibliothek. Einstellungen in `web.yml`, weil
                   `config.yml` gleich PLAN 9.20 bleibt. Ist der Port belegt, wird trotzdem aufgezeichnet.
                 - Zwei Faktoren: der einmalige Link aus dem Spiel und eine PIN. Nach drei falschen PINs
                   30 Sekunden Sperre, der Link verfällt. PIN vergessen: `vl web reset Name` in der Konsole.
                 - Von Haus aus nur `127.0.0.1`. `game-port: true` lässt Browser über den Port des Spiels
                   herein, weil das ZimaOS-Panel je Server nur diesen freigibt. Aus, bis es jemand will.
                 - Der Browser ändert nichts: ROLLBACK.exe startet nur die Vorschau im Spiel.
                 - Keine Beispieldaten in diesem Build. Deutsche Blocknamen entstehen aus Regeln und einer
                   eigenen Wortliste, die Sprachdateien von Mojang dürfen nicht mitgeliefert werden.
                 - `u:*` heißt „irgendeine Person“ und ist die Vorgabe in ADMIN_TOOLS.exe. Beim
                   Zurücksetzen zählt es nicht als Angabe, wer gemeint ist.
                 - Ein Teleport ist in der Bewegungsspur markiert (Satz Art 4).
Gefunden:        - In einer normalen Welt füllten Waldbrände Liste und Karte, 709 von 1.768 Namen waren
                   englisch.
                 - Teleports sahen auf der Karte wie gelaufene Wege aus, beim Abspielen glitten Personen
                   quer durch die Welt, und wer gegangen war, blieb stehen.
                 - Die Lava-Prüfung in dev/play.mjs schlug manchmal fehl: Der Teleport des Testspielers
                   überholte seinen Eimer. Das Protokoll stimmte jedes Mal, das Skript wartet jetzt.
Prüfung:         `gradlew build` (JUnit), Vitest, tsc, ESLint, Prettier, check:plugin. Auf Paper 1.21.6,
                 1.21.11 und 26.1.2: play.mjs mit check.py (29 Prüfungen), dev/web.mjs (55 Prüfungen, vor
                 allem Anmeldung und Rechte) und dev/undo.mjs, alles richtig. dev/windows.mjs klickt auf
                 1.21.11 jedes Fenster in drei Themes durch: 110 Schritte ohne Fehler in der Konsole und
                 ohne Anfrage nach außen. Vorschau mit Beispieldaten: os, p0, p1, p2, alpha, funktionen
                 und texturen bestanden.
Offen:           Kein Test mit echten Leuten, anderen Plugins, auf ZimaOS selbst oder über mehrere Tage.
                 Die Oberfläche gibt es nur auf Deutsch. `game-port` ist unverschlüsselt und geht nicht
                 hinter Velocity oder BungeeCord. Gestohlene Items bleiben weiter doppelt (Etappe 4).
