# Weltformat „vaultscene“ (Tatort als Text)

Stand: Runde nach Etappe 10, Teil C (Opus 5.5).

Das Replay speichert keine 3D-Welt, sondern nur Text: welche Blöcke wo stehen,
als Blocknamen mit Lauflängen. Erst im Browser entsteht daraus die 3D-Welt
(„3D-Welt erstellen“ im Bereich WELT von REPLAY.exe). So passt viel mehr Welt in
eine Akte, und beim Laden lässt sich wählen, wie viel davon gebaut wird.

- Leser und Schreiber: `web/src/replay3d/world/vaultscene.ts`
- Aufbau im Web Worker: `world/build.ts`, `world/build.worker.ts`, `world/loadScene.ts`
- Blocknamen zu Replay-Blöcken: `world/blockNames.ts` (Kacheln aus `world/blocks.ts`,
  Paket-Texturen aus derselben Tabelle wie die Ressourcenpakete, `textures/map.ts`)
- Beispieldatei: `web/public/scenes/tatort-demo.vaultscene.json`, geschrieben mit
  `npm run scene:export` aus dem Diorama-Generator (Seed 88492). Der Generator
  bleibt für Tests und als Rückfall, wenn die Datei nicht lesbar ist.
- Messung: `npm run scene:measure` (große Testwelt, nur im Speicher).

## Aufbau

Eine JSON-Datei, auch gezippt lesbar (`.json.gz`; erkannt an den ersten zwei
Bytes, gelesen mit `DecompressionStream('gzip')`).

```json
{ "format": "vaultscene", "version": 1, "world": "world",
  "dimension": "minecraft:overworld",
  "bounds": { "x0": 104, "x1": 172, "y0": -12, "y1": 76, "z0": -64, "z1": 4 },
  "palette": [ "minecraft:air", "minecraft:wall_torch[facing=south]", "…",
               "minecraft:bedrock", "minecraft:deepslate[axis=y]", "minecraft:stone" ],
  "focus": [ 138, 63, -25 ],
  "important": [ [ 7, -3 ], [ 8, -2 ], [ 9, -1 ] ],
  "source": "VAULT-OS Prototyp: Diorama-Generator, Seed 88492 (keine echte Welt)",
  "chunks": [
{"cx":6,"cz":-4,"y0":-12,"y1":70,"runs":[128,5,1408,7,7672,8,4,9,28,8,…]},
{"cx":7,"cz":-4,"y0":-12,"y1":69,"runs":[256,5,2816,7,15365,8,…]}
]}
```

Je Chunk steht eine Zeile: Die Datei bleibt im Editor lesbar, und ein Diff zeigt,
welcher Chunk sich geändert hat.

| Feld | Pflicht | Bedeutung |
| --- | --- | --- |
| `format` | ja | immer `"vaultscene"` |
| `version` | ja | `1`. Eine andere Zahl lehnt der Leser ab (`version`). |
| `world` | ja | Name der Welt auf dem Server, zum Beispiel `world` |
| `dimension` | ja | `minecraft:overworld`, `minecraft:the_nether`, … |
| `bounds` | ja | genaue Blockgrenzen des Schnappschusses, untere Grenzen einschließlich, obere ausschließlich. So sieht das Diorama gleich aus wie im Spiel, auch wenn die Grenzen nicht auf Chunks fallen. Höchstens 1024 × 1024 Blöcke Fläche und 4096 Schichten. |
| `palette` | ja | echte Minecraft-Blockzustände als Text, zum Beispiel `minecraft:grass_block` oder `minecraft:oak_log[axis=y]`. Index 0 ist Luft (Konvention des Schreibers; der Leser nimmt jeden Luftnamen). Fehlt der Namespace, gilt `minecraft:`. |
| `chunks` | ja | Chunk-Spalten (siehe unten) |
| `focus` | ja | Mittelpunkt des Tatorts (x, y, z). Die Auswahl „Radius“ zählt von seiner Chunk-Spalte aus. |
| `important` | nein | Chunk-Spalten `[cx, cz]` mit Ereignissen der Akte, vom Exporter geschrieben |
| `extras` | nein | alles, was kein Block ist: `signs` (`pos`, `lines`), `containers` (`pos`, `kind`, `label`). Version 1 liest es mit, zeichnet es aber noch nicht. |
| `source`, `createdAt` | nein | freier Text: woher der Schnappschuss stammt, wann er entstand (ISO 8601) |

### Chunk-Spalten

- Ausgerichtet an den Weltkoordinaten wie in Minecraft: `cx = floor(x / 16)`,
  `cz = floor(z / 16)`. Eine Spalte am Rand umfasst nur den Teil innerhalb von
  `bounds`.
- `y0` (einschließlich) bis `y1` (ausschließlich): die Schichten mit Blöcken.
  Leere Luftschichten oben und unten entfallen; eine Spalte nur aus Luft
  entfällt ganz. Eine fehlende Spalte ist Luft.
- `runs`: Paare aus Anzahl und Palette-Index, `[Anzahl, Index, Anzahl, Index, …]`,
  in der Reihenfolge y (außen), dann z, dann x (innen).
- Fackeln sind Blöcke wie im Spiel (`minecraft:torch`,
  `minecraft:wall_torch[facing=…]`). Die Fackelliste, die Bäume und die Höhenkarte
  leitet der Leser aus den Blöcken ab; sie stehen nicht in der Datei.

### Spalte statt 16er-Sektion (Entscheidung nach Messung)

Gemessen an der großen Testwelt (unten): Spalten mit einer Palette für die ganze
Datei ergeben 15,10 MB Text und 2,59 MB gezippt, 16 Blöcke hohe Sektionen mit
eigener Palette 14,86 MB Text und 2,72 MB gezippt. Gezippt ist die Spalte kleiner,
und sie ist einfacher zu lesen. Darum ist die Spalte die Einheit.

## Leser

`loadScene(Quelle, Optionen)` liest die Datei (URL unter `public/`, Bytes, Text
oder ein Schnappschuss im Speicher), prüft sie und baut im Web Worker die Welt:
Blöcke dekodieren, Licht berechnen, Meshes bauen. Ohne Worker läuft derselbe Code
im Hauptthread.

- **Fehler** brechen mit einem Code ab, nie mit einem Absturz: `json` (kein
  JSON), `format`, `version`, `field` (Feld fehlt oder ist falsch), `palette`
  (Index außerhalb der Palette), `runs` (Lauflängen passen nicht zur Spalte),
  `gzip`. REPLAY.exe zeigt dann die eingebaute Beispielwelt aus dem Generator und
  nennt den Code im Bereich WELT.
- **Unbekannte Blöcke** (nicht in `blockNames.ts`) werden als graue Kiste
  gezeichnet und im Bericht gezählt („12 unbekannte Blöcke“), je Blockname.
- **Auswahl**: „Nur wichtige Chunks“ (Standard), „Radius 1, 2, 4, 8 Chunks um den
  Tatort“ (Chebyshev-Abstand in Chunk-Spalten), „Alle“. Radien, die die Datei schon
  ganz abdecken, entfallen. Wichtige Chunks sind die aus `important`, dazu aus der
  Akte die Orte der Ereignisse (Blockänderungen, Behälter, Item-Ereignisse), die
  Wegpunkte der Figuren im Zeitfenster und der Mittelpunkt des Zeugenradius,
  jeweils mit einem Chunk Rand.
- **Grenzen**: Gebaut wird von innen nach außen (nächste Spalte zum Tatort
  zuerst). Das Budget je Aufbau ist 100.000 Welt-Dreiecke und 100 Welt-Meshes, damit
  das Bild bei Hoch mit Schattenpass und Figuren unter 150.000 Dreiecken und 250
  Draw Calls bleibt (Beispielwelt: 68.376 Welt-Dreiecke ergaben höchstens 98.574
  im Bild). Dazu kommen höchstens 40 Millionen Zellen im Raster (Blöcke, Licht und
  Mesher brauchen zusammen etwa 4 Byte je Zelle). Wird eine Grenze erreicht, hört
  der Aufbau bei den entferntesten Spalten auf und meldet das.
- **Nicht geladene Fläche** ist Luft. Figuren dort erscheinen nur als
  Namensmarker (ohne Körper, Zusatz „außerhalb der geladenen Chunks“); sie fallen
  nicht durch den Boden. Kameras, Sichtlinien, Radar, Minikarte und Röntgenbild
  arbeiten mit der kleineren Welt weiter.

## Messwerte

### Beispielwelt (Seed 88492)

68 × 88 × 68 = 406.912 Blöcke, 25 Chunk-Spalten, 17 Blockarten.

| Größe | Wert |
| --- | --- |
| Text | 17.257 Byte |
| gzip -9 | 3.457 Byte |
| Round-Trip (Vitest) | byte-gleiches Raster, gleiche Höhen, Fackeln, Bäume, gleiches Licht und gleiche Meshes |
| Aufbau im Browser (Worker, Chromium mit Software-Rendering, Dev-Server, wichtige Chunks: 21 von 25 Spalten) | Blöcke 36 bis 45 ms, Licht 19 bis 21 ms, Meshes 125 bis 159 ms, 65.652 Dreiecke |
| Radius 1 (9 Spalten) | 45.008 Dreiecke |

Die Beispielwelt ist ein günstiger Fall: große gleichförmige Schichten, wenige
Höhlen.

### Große Testwelt (`npm run scene:measure`)

Im Test erzeugt, nie gespeichert: 32 × 32 Chunk-Spalten (512 × 512 Blöcke),
Höhe −64 bis 320 (100,7 Millionen Zellen), Gelände mit Wasser und Sand,
Steinsorten, Erzadern, Höhlen (`cave_air`, Lava unter −54), Bäume und zwölf
Häuser. „32 Chunks“ lässt sich zweifach lesen; beides ist gemessen: als
32 × 32 Spalten (damit Radius 4 und 8 echte Teilmengen sind) und wörtlich als
Datei mit 32 Spalten (8 × 4 aus derselben Welt), von der 4, 8 und alle 32 Spalten
gebaut werden. Gemessen in Node 22 auf der Cloud-Maschine dieser Runde, nicht im
Browser. Zwei Läufe wichen in den Zeiten um bis zu 35 % voneinander ab; die
Tabellen zeigen den zweiten Lauf, Größen und Dreiecke waren gleich.

| Größe | Wert |
| --- | --- |
| Text | 15,10 MB (15,1 KB je Spalte) |
| gzip | 2,59 MB (2,6 KB je Spalte) |
| 16er-Sektionen mit eigener Palette | 14,86 MB Text, 2,72 MB gzip |
| Lesen (JSON.parse und Prüfung) | 172 ms |
| Lesen gzip (entpacken, parsen, prüfen) | 323 ms |

| Auswahl | Spalten | Zellen | Blöcke | Licht | Meshes | Dreiecke (ohne Budget) |
| --- | --- | --- | --- | --- | --- | --- |
| wichtige (2 Spalten + Rand) | 12 | 1,2 Mio. | 64 ms | 88 ms | 299 ms | 147.586 |
| Radius 4 | 81 | 8,0 Mio. | 263 ms | 520 ms | 1.311 ms | 844.632 |
| Radius 8 | 289 | 28,4 Mio. | 996 ms | 1.503 ms | 5.383 ms | 3.015.396 |
| alle | 1.024 | 100,7 Mio. | 2.951 ms | 4.527 ms | 16.365 ms | 10.402.736 |

Datei mit nur 32 Spalten (8 × 4, wörtliche Lesart): Text 0,44 MB, gzip 78,7 KB,
Lesen 2 ms, Lesen gzip 57 ms.

| Gebaut | Zellen | Blöcke | Licht | Meshes | Dreiecke (ohne Budget) |
| --- | --- | --- | --- | --- | --- |
| 4 nächste Spalten | 0,4 Mio. | 27 ms | 31 ms | 85 ms | 66.058 |
| 8 nächste Spalten | 1,2 Mio. | 34 ms | 65 ms | 177 ms | 123.930 |
| alle 32 | 3,1 Mio. | 101 ms | 139 ms | 466 ms | 376.420 |

Mit Budget baut der Aufbau bei Radius 4 und 8 nur die nächsten 11 Spalten
(92.600 Dreiecke) und meldet „Budget erreicht“; bei „Alle“ greift vorher die
Zellgrenze (höchstens 311 Spalten im Raster, Meldung „Speichergrenze erreicht“).
1,6 Millionen Blöcke der Testwelt sind „unbekannt“ (Wasser, Sand, Erze,
Steinsorten): Die Tabelle kennt nur die Blöcke des Dioramas.

**Ehrliche Bewertung**: Die Datei bleibt klein genug (2,6 MB gezippt für
512 × 512 × 384, 78,7 KB für 32 Spalten). Der Engpass ist das Dreiecksbudget,
nicht die Dateigröße: Die Testwelt mit Höhlen hat fast viermal so viele Dreiecke
je Spalte wie die Beispielwelt (10.159 gegen 2.735 im Mittel, nahe der Mitte mit
den Häusern bis 16.500). Schon 8 Spalten (123.930 Dreiecke) liegen über dem
Aufbau-Budget von 100.000; dort hält der Aufbau an und meldet das. Eine
Binärvariante oder Sektionen lohnen sich nach diesen Zahlen nicht (Sektionen
gezippt sogar 5 % größer) und wurden nicht gebaut.

**Vorschlag (nicht gebaut)**: Greedy Meshing (gleiche Flächen mit gleicher
Kachel und gleichem Licht zu Rechtecken zusammenfassen) und das Weglassen von
Höhlenflächen, die weder Himmelslicht noch eine Sichtlinie zum Tatort haben. Beides
zusammen sollte die Dreiecke je Spalte um ein Vielfaches senken; gemessen ist das
nicht. Weitere Blocknamen (Wasser, Sand, Erze, Steinsorten) brauchen eigene Kacheln.

## Regeln für das spätere Plugin (ENTWURF)

Kein Java-Code in dieser Runde. So soll das Plugin den Schnappschuss schreiben:

1. **Wann**: beim Anlegen der Akte, einmal, aus der Live-Welt.
2. **Was**: die Chunk-Spalten um den Tatort, mindestens alle Spalten mit
   Ereignissen der Akte plus ein Chunk Rand, höchstens ein einstellbarer Radius
   (Vorschlag: `replay.scene-radius-chunks`, Vorgabe 8). Höhe: die ganze Welt
   (−64 bis 320), leere Luftschichten entfallen von selbst. `important` bekommt
   die Spalten mit Ereignissen, `focus` den Ort der Tat.
3. **Zeitpunkt der Tat**: Liegt der Tatzeitpunkt vor dem Anlegen der Akte, rollt
   das Plugin den Schnappschuss mit den Einträgen aus `block_changes` rückwärts auf
   diesen Zeitpunkt zurück: alle Änderungen im Bereich mit `at` nach dem
   Tatzeitpunkt, neueste zuerst, setzen `material_before` an ihre Position.
4. **Speichern**: in der Akte (Vorschlag: eine Tabelle `case_scenes` mit
   `case_id`, `created_at` und der gezippten Datei), dauerhaft wie die Akte.
   Grund: Akten sind dauerhaft (`retention.case-files: forever`), das
   Block-Protokoll verfällt aber nach `retention.block-log-days` (Vorgabe 90 Tage),
   und die Welt verändert sich weiter. Ohne den Schnappschuss ließe sich der Tatort
   später nicht mehr rekonstruieren.
5. **Format**: genau dieses Format, Version 1; Blockzustände so, wie
   `material_before` sie schon schreibt (`redstone_lamp[lit=false]`, ohne
   Namespace erlaubt).
6. **Last**: Lesen der Chunks im Hauptthread des Servers nur als Kopie
   (Chunk-Snapshot), Kodieren und Zippen asynchron.

Offen und nicht geprüft: wie lange das Lesen von 289 Spalten (Radius 8) auf einem
echten Server dauert, und ob Paper dafür eine bessere Schnittstelle bietet.
