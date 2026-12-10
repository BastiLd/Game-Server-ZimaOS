# BUILD-LOG

Bautagebuch des Prototyps VAULT-OS 95. Vorgabe ist `PLAN.md` (Abschnitt 14).
Nach jeder Etappe steht hier: fertig, offen, Entscheidungen, Credits, Commit.

## Etappenplan

| Etappe | Titel | Inhalt | Status |
| --- | --- | --- | --- |
| 0 | Fundament | Repo, Next.js, Playwright, Vitest, BUILD-LOG, CREDITS, Marke, Schriften | fertig |
| 1 | Design-System, Themes, Sound | Abschnitte 6 und 7, `/styleguide` | fertig |
| 2 | OS-Hülle | Boot, Login, Sicherheitsdialoge, Desktop, Taskleiste, Fenster-Manager, Registry (9.1 bis 9.7) | offen |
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
