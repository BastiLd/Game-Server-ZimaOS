# CREDITS

Herkunft und Lizenz jeder importierten oder generierten Datei (PLAN.md,
Abschnitte 3 und 8).

## Higgsfield-Budget

Budget laut Bauplan: **50 Credits**, davon höchstens **30** ausgeben,
mindestens 20 bleiben Reserve.

| Datum | Zweck | Prompt | Datei | Credits | Rest vom Budget |
| --- | --- | --- | --- | --- | --- |
| 10.12.2026 | Startstand, nur Abfrage | – | – | 0 | 50 |

Kontostand bei der Abfrage am 10.12.2026: 230,89 Credits. Maßgeblich ist das
Budget von 50, nicht der Kontostand. Erzeugt wurde noch nichts.

(Opus 5.5) Etappe 5 (3D-Archiv) hat keine Credits gebraucht: Stahl, Holz, Papier,
Pappe, Wand und Unterlage zeichnet `web/src/theme/gfx/textures.ts` im Code, die
Beschriftungen `web/src/archive3d/labels.ts`. Begründung im BUILD-LOG, Etappe 5,
Entscheidung 21.

(Opus 5.5) Etappen 6 bis 8 haben ebenfalls keine Credits gebraucht: Replay-Welt,
Skins und Sounds entstehen im Code, Etappe 8 ist nur Plugin-Skelett und Text. Stand
nach Etappe 8: verbraucht 0, Rest 50.

(Opus 5.5) Etappe 9 hat keine Credits gebraucht: Bildschirmschoner, CRT-Bild,
Minikarte und Fehlerbildschirm zeichnet der Code (`web/src/os/saver/draw.ts`,
`web/src/archive3d/rig/crt.ts`). Endstand des Prototyps: **verbraucht 0, Rest 50**,
es gibt keine generierten Dateien (`web/public/assets/generated/` enthält nur `.gitkeep`).
Die Lizenzliste im Fenster ÜBER VAULT-OS 95 erzeugt `web/scripts/sync-licenses.mjs`
beim Start aus `package.json` und den Paketen in `node_modules`.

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
