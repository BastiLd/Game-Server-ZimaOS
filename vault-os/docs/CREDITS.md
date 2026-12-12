# CREDITS

Herkunft und Lizenz jeder importierten oder generierten Datei (PLAN.md,
Abschnitte 3 und 8).

## Higgsfield-Budget

Budget laut Bauplan: **50 Credits**, davon höchstens **30** ausgeben,
mindestens 20 bleiben Reserve.

| Datum | Zweck | Prompt | Datei | Credits | Rest vom Budget |
| --- | --- | --- | --- | --- | --- |
| 10.12.2026 | Startstand, nur Abfrage | – | – | 0 | 50 |
| 11.12.2026 | Trailer-Musik Realistisch (ElevenLabs Music v2.5, 48 s, instrumental) | Instrumental cinematic thriller trailer score for a mystery about a digital evidence archive, 48 seconds. Opens with a quiet ticking clock, a low analog synth drone and sparse detuned piano notes. At 12 seconds a pulsing bass ostinato and taut staccato strings enter, tension builds with rising risers. At 30 seconds heavy braam hits and driving percussion, peak intensity. At 43 seconds one final impact, then a short reverb tail into silence. Dark, serious, modern. No vocals. | `hf_20261211_115648_b7ffcfa2-51fa-46e9-b53c-084c686f1324.mp3` | 6,98 | 43,02 |
| 11.12.2026 | Trailer-Musik Aquarell (ElevenLabs Music v2.5, 48 s, instrumental) | Instrumental whimsical storybook trailer music, 48 seconds. Gentle felt piano and soft celesta open with a curious, slightly mysterious melody. At 12 seconds pizzicato strings, warm nylon guitar and light brushed percussion join with a playful detective feeling. At 30 seconds a warm orchestral swell with flutes and glockenspiel, hopeful and bright. Ends at 44 seconds with a soft chime and a gentle fade out. Cozy, hand-painted, warm. No vocals. | `hf_20261211_115648_2f48ac7b-d085-4b9e-9fc9-ca574204ab28.mp3` | 6,98 | 36,04 |
| 11.12.2026 | Trailer-Musik Pixel (ElevenLabs Music v2.5, 48 s, instrumental) | Instrumental 8-bit chiptune trailer music like a retro 1990s video game soundtrack, made only of square wave, triangle wave and noise channels, 48 seconds. Starts with a blinking arpeggio intro. At 8 seconds a catchy upbeat square-wave lead melody with driving noise drums at 140 BPM. At 30 seconds a key change and faster arpeggios for the climax. Ends at 45 seconds with a short victory jingle stinger and silence. Energetic and fun. No vocals. | `hf_20261211_115649_676e1b53-339a-43e0-bb57-ac59bb8633ae.mp3` | 6,98 | 29,06 |

Kontostand laut Higgsfield: vor der Trailer-Musik 230,89 Credits, danach 209,95. Maßgeblich
ist das Budget von 50, nicht der Kontostand. Die Prompts stehen wörtlich so in der Tabelle,
wie sie an Higgsfield gingen (Opus 5.5).

(Opus 5.5) Etappe 5 (3D-Archiv) hat keine Credits gebraucht: Stahl, Holz, Papier,
Pappe, Wand und Unterlage zeichnet `web/src/theme/gfx/textures.ts` im Code, die
Beschriftungen `web/src/archive3d/labels.ts`. Begründung im BUILD-LOG, Etappe 5,
Entscheidung 21.

(Opus 5.5) Etappen 6 bis 8 haben ebenfalls keine Credits gebraucht: Replay-Welt,
Skins und Sounds entstehen im Code, Etappe 8 ist nur Plugin-Skelett und Text. Stand
nach Etappe 8: verbraucht 0, Rest 50.

(Opus 5.5) Etappe 9 hat keine Credits gebraucht: Bildschirmschoner, CRT-Bild,
Minikarte und Fehlerbildschirm zeichnet der Code (`web/src/os/saver/draw.ts`,
`web/src/archive3d/rig/crt.ts`). Endstand: **verbraucht 20,94 (nur Trailer-Musik), Rest 29,06 von 50**; der Prototyp selbst hat keine Credits gebraucht,
es gibt keine generierten Dateien (`web/public/assets/generated/` enthält nur `.gitkeep`).
Die Lizenzliste im Fenster ÜBER VAULT-OS 95 erzeugt `web/scripts/sync-licenses.mjs`
beim Start aus `package.json` und den Paketen in `node_modules`.

## Eigene Bilddateien der Etappe 10 (Opus 5.5)

| Datei | Herkunft | Lizenz |
| --- | --- | --- |
| `web/public/favicon.ico` (16, 32, 48 px) | aus `web/src/app/icon.svg` gerendert (eigene Zeichnung aus Etappe 0) | wie das Projekt |
| `web/public/apple-touch-icon.png` (180 px) | ebenso aus `icon.svg` | wie das Projekt |
| `web/public/og-image.png` (1200 × 630) | Screenshot des eigenen Desktops im Theme Realistisch, `web/scripts/og-image.mjs` | wie das Projekt |

Keine Higgsfield-Credits, keine fremden Bilder, keine Inhalte aus Minecraft.

## Schriften

Alle Schriften stehen unter der SIL Open Font License 1.1 (Special Elite:
Apache 2.0) und werden lokal aus
den npm-Paketen `@fontsource/*` eingebunden (nur Teilmenge `latin`).

| Schrift | Paket | Nutzung | Lizenz |
| --- | --- | --- | --- |
| Jersey 15 | `@fontsource/jersey-15` | Oberfläche, Theme Realistisch | OFL 1.1 |
| Special Elite | `@fontsource/special-elite` | Aktenschrift | Apache 2.0 |
| Courier Prime | `@fontsource/courier-prime` | Aktenschrift, Ausweichschrift | OFL 1.1 |
| VT323 | `@fontsource/vt323` | Konsolen, Text im Theme Pixel | OFL 1.1 |
| Patrick Hand | `@fontsource/patrick-hand` | Oberfläche, Theme Aquarell | OFL 1.1 |
| Caveat | `@fontsource/caveat` | Überschriften, Theme Aquarell | OFL 1.1 |
| Reenie Beanie | `@fontsource/reenie-beanie` | Handnotizen | OFL 1.1 |
| Press Start 2P | `@fontsource/press-start-2p` | Titel und Buttons, Theme Pixel | OFL 1.1 |
| Silkscreen | `@fontsource/silkscreen` | Text, Theme Pixel | OFL 1.1 |

## Bibliotheken

Laufzeit-Abhängigkeiten stehen in `web/package.json` (alle MIT oder Apache 2.0):
next, react, react-dom, three, @react-three/fiber, @react-three/drei,
@react-three/postprocessing, postprocessing, zustand.

Nur zum Prüfen (nicht im ausgelieferten Prototyp): playwright-core (Apache 2.0),
@axe-core/playwright (MPL 2.0), vitest, eslint, prettier, typescript.

## Eigene Grafiken und Sounds

Alle Icons, Texturen, Skins und Sounds entstehen per Code in diesem Projekt.
Es sind keine fremden Bild- oder Tondateien enthalten.

## Trailer (Nachtrag 11.12.2026, Opus 5.5)

Die vier Trailer liegen nicht im Repository (Projektdateien, Ordner
`game-server/vault-os/trailer/`), die Skripte dazu in `web/scripts/trailer/`.

- Bild: Aufnahmen des Prototyps selbst, Titel und Infografiken aus `titles.html`
  mit den Schriften oben.
- Musik: drei Instrumentalstücke, erzeugt mit ElevenLabs Music v2.5 über
  Higgsfield (je 48 s, zusammen 20,94 Credits; vorher Preis geprüft). Trailer 4
  nutzt Ausschnitte aller drei Stücke.
- Soundeffekte: per Code erzeugt (`sfx.py`), keine fremden Tondateien.
