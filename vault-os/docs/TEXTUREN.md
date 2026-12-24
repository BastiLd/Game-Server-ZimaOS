# Ressourcenpakete in VAULT-OS (TEXTUREN.exe)

Stand: 1.5.0. Grundlage aus der Runde nach Etappe 10 (Opus 5.5), Aussehen je Server
und Minecraft-Versionen (Opus 5.6). Für Nutzerinnen und Nutzer der Vorschau.

VAULT-OS zeichnet Items und Blöcke mit eigenen Platzhaltern. Wer möchte, lädt
eigene Ressourcenpakete der Java Edition. Dann zeigen DNA-Suche, Replay,
Inventar und Hotbar die Texturen aus dem Paket.

**Es wird kein Paket mitgeliefert.** Jede und jeder ist selbst dafür
verantwortlich, nur Pakete zu nutzen, die sie oder er verwenden darf. Das Fenster
sagt es so: „Nutze nur Pakete, die du verwenden darfst. Die Dateien bleiben in
deinem Browser.“

## So geht es

1. Startmenü, Programme, System, **TEXTUREN.exe**.
2. „Pakete hinzufügen …“ wählen (mehrere ZIP-Dateien auf einmal gehen) oder die
   ZIP-Dateien auf das Fenster ziehen.
3. Der Fortschritt steht im Fenster („rot.zip: 120 von 400 Texturen gelesen“).
4. Im Reiter „Pakete“ stehen Reihenfolge, Häkchen an/aus, Pfeile zum Verschieben
   und „Entfernen“. „Alle entfernen“ löscht alle Pakete aus dem Browser.

Deine Pakete bleiben im Browser: Sie werden nirgends hochgeladen. Abgelegt wird in der IndexedDB des Browsers
(Datenbank `vault-os-textures`), und zwar nur die benutzten Bilder (Block- und
Item-Texturen) samt Name und Reihenfolge. Nach dem Neuladen sind die Pakete noch
da. Wer die Website-Daten des Browsers löscht, löscht auch die Pakete.

## Aussehen je Server (Opus 5.6)

Der Reiter „Server“ legt fest, woher die Texturen eines Servers kommen. Die
Reihenfolge ist immer gleich:

1. Paket 1 gewinnt.
2. Paket 2 liefert nur, was in Paket 1 fehlt, Paket 3 nur, was in 1 und 2 fehlt.
3. Was dann noch fehlt, kommt aus der gewählten Minecraft-Version.
4. Der Rest bleibt der Platzhalter von VAULT-OS.

Einstellungen:

- **„Alle Server sehen aus wie meine Pakete“** (an, solange du nichts änderst):
  Die Pakete gelten für jeden Server. Aus: Je Server entscheidet das Häkchen in
  der Spalte „Meine Pakete“.
- **„Fehlende Texturen aus“** je Server:
  - „Automatisch: Version des Servers“ nimmt die Version, die im Panel für diesen
    Server eingestellt ist. Steht dort „latest“, ist es die neueste. Nach einem
    Versionswechsel zieht das Aussehen von selbst nach.
  - „Minecraft 1.21.3“ (oder jede andere Version ab 1.13) nimmt genau diese.
  - „Keine“ lässt die Platzhalter stehen.
- **„Für alle übernehmen“** setzt die gleiche Auswahl bei allen Servern.
- **„Anzeigen“** bestimmt, wie welcher Server VAULT-OS gerade aussieht. Die
  Beispieldaten kennen nur einen Server, deshalb gibt es eine Auswahl für das
  ganze System.

Woher die Minecraft-Texturen kommen:

- **Mit Panel** (`/vault/`): Das Panel lädt die Client-Datei der Version von Mojang,
  prüft die SHA-1-Summe, behält nur Block- und Item-Texturen und die Truhe und legt sie unter
  `.textures/<version>.zip` im Datenordner ab. Der Browser holt dieses ZIP einmal
  und speichert es in seiner IndexedDB. Geladen wird erst, wenn eine Version
  ausgewählt ist.
- **Ohne Panel**: Die Datei `.minecraft/versions/1.21.3/1.21.3.jar` aus dem eigenen
  Spiel über „Pakete hinzufügen …“ wählen. VAULT-OS erkennt sie an ihrer
  `version.json` (oder am Namen) und führt sie als Minecraft-Version, nicht als
  Paket.

Die Texturen gehören Mojang. Weder das Repository noch das Docker-Image enthält sie.

## Welche Pakete funktionieren

- Java Edition **ab 1.13**: Texturen unter `assets/<namespace>/textures/block/`
  und `assets/<namespace>/textures/item/`.
- Liegt der Inhalt eine Ebene tiefer (`MeinPaket/assets/...`), wird das Paket
  trotzdem gelesen.
- Gelesen werden nur `assets/*/textures/block/**.png`,
  `assets/*/textures/item/**.png`, die Truhe
  (`textures/entity/chest/normal.png`), die zugehörigen `.png.mcmeta` und
  `pack.mcmeta` (Name, `pack_format`). Alles andere bleibt im ZIP und wird nie
  ausgepackt.
- ZIP gespeichert oder mit Deflate gepackt.

Nicht unterstützt:

- Pakete **vor 1.13** (Ordner `blocks` und `items`). Sie werden mit „nicht
  unterstützt“ abgelehnt.
- **Modelle und Blockstates** (`models/`, `blockstates/`) werden nicht
  ausgewertet. Blöcke mit mehreren Flächen laufen über die Tabelle unten.
- **Entity-Texturen** (`textures/entity/`) außer der Truhe.
- **OptiFine, CTM** und ähnliche Erweiterungen.
- Verschlüsselte ZIP-Dateien und ZIP64.

Grenzen gegen Zip-Bomben und Riesendateien: höchstens 250 MB entpackt je Paket,
höchstens 20 000 Dateien im ZIP (80 000 in einer Minecraft-JAR), höchstens 4096 × 4096 Pixel je Bild. Größere
Bilder und beschädigte Bilder werden übersprungen und im Bericht gezählt. Ein
beschädigtes, verschlüsseltes oder zu großes ZIP, oder eines, das kein Paket ist,
gibt eine Meldung im Fenster statt eines Absturzes.

## Die Duplikat-Regel

- Jede Textur hat einen Schlüssel: `<namespace>:<art>/<pfad>` in
  Kleinbuchstaben, zum Beispiel `minecraft:block/stone` oder
  `minecraft:item/diamond_pickaxe`.
- Pakete haben eine Reihenfolge. **Paket 1 hat die höchste Priorität**, wie im
  Spiel.
- Liefert ein früheres aktives Paket einen Schlüssel schon, ist er in jedem
  späteren Paket ein Duplikat und wird dort übersprungen. Aus späteren Paketen
  kommen nur Schlüssel, die vorher noch fehlten („neu“).
- Reihenfolge ändern oder ein Paket an- oder ausschalten rechnet sofort neu. Alle
  offenen Fenster (auch ein laufendes Replay) übernehmen das ohne Neuladen.
- Der Bericht je Paket zeigt: gesamt, neu übernommen, doppelt übersprungen, davon
  pixelgleich, davon andere Größe. Pixelgleich heißt gleiche Größe und gleiche
  RGBA-Werte; die Dateien selbst dürfen sich unterscheiden. Verglichen wird über
  einen 64-Bit-Prüfwert der Pixel.
- Der Reiter „Doppelte“ zeigt jede doppelte Textur mit beiden Versionen
  nebeneinander. „Stattdessen diese nehmen“ wählt für diesen einen Schlüssel die
  andere Version (Override), „Nach Reihenfolge“ hebt das wieder auf.
- Der Reiter „Das nutzt VAULT-OS“ zeigt jede benutzte Item- und Block-ID mit dem
  Paket-Bild oder, grau markiert, mit dem bisherigen Platzhalter.

## Besondere Texturen

- **Animierte Texturen** (senkrechter Streifen mit `.png.mcmeta`): Es gilt das
  erste Bild. Lava im Replay bekommt bis zu vier gleichmäßig verteilte Bilder des
  Streifens für ihre vier Kacheln.
- **Gemischte Auflösungen** (16, 32, 64, 128 Pixel): Die Kachelgröße des
  Replay-Atlas ist die größte benutzte Auflösung, höchstens 128 Pixel. Kleinere
  Texturen werden mit Nearest vergrößert (bei Zweierpotenzen ganzzahlig), nie
  weichgezeichnet. Größere werden auf 128 Pixel abgetastet. Item-Bilder in den
  Fenstern behalten ihre eigene Auflösung.
- **Einfärbung:** Gras-Oberseite, Laub und Wasser sind im Paket grau und werden
  vom Spiel je Biom gefärbt. VAULT-OS färbt sie fest: Gras `#91BD59`, Laub
  `#77AB2F`, Wasser `#3F76E4`. Die Lederstiefel bekommen `#A06540`, darüber liegt
  `item/leather_boots_overlay` (Sohle und Nähte). Das sind die Werte des Spiels für
  die Ebene und für ungefärbtes Leder, verglichen mit 1.21.3, 1.21.4 und 26.4.1.
- **Truhe:** Im Spiel liegen alle Flächen aufgefaltet in einem Bild. VAULT-OS
  schneidet Deckel, Seite, Front und Schloss heraus (`src/textures/chest.ts`). Vor
  1.15 (`pack_format` unter 5) lagen die Flächen anders; beide Anordnungen gehen.
- **Themes:** Paket-Texturen bleiben in allen drei Themes unverändert. Die
  Nachbearbeitung der Themes (Aquarell, Pixel) wirkt wie bisher über das ganze
  Bild. Die Theme-Färbung des Atlas gilt nur für die eigenen Platzhalter.
- Das fallende Item im Replay (die Eisenschaufel) nimmt `item/iron_shovel` auf 16
  × 16 Pixel gerastert, damit ein 128-Pixel-Paket nicht mehr Dreiecke erzeugt.

## Tabelle: ID zu Schlüssel

Die Dateinamen sind gegen die echten Spieldateien von 1.13, 1.16.5, 1.19.4,
1.21.3, 1.21.4, 1.21.11 und 26.4.1 geprüft. Es fehlt dort nur, was es noch nicht
gab (`netherite_sword` vor 1.16, `deepslate` vor 1.17). Fehlt ein Schlüssel im
Paket, bleibt der Platzhalter.

### Replay-Atlas (Kacheln aus `replay3d/world/blocks.ts`)

| Kachel | Schlüssel (Datei unter `assets/minecraft/textures/`) | Hinweis |
| --- | --- | --- |
| grassTop | `block/grass_block_top` | eingefärbt |
| grassSide | `block/grass_block_side` + `block/grass_block_side_overlay` | Überlagerung eingefärbt, falls vorhanden |
| dirt | `block/dirt` | |
| stone | `block/stone` | |
| deepslate | `block/deepslate` | |
| bedrock | `block/bedrock` | |
| planks | `block/oak_planks` | |
| logSide | `block/oak_log` | |
| logTop | `block/oak_log_top` | |
| leaves | `block/oak_leaves` | eingefärbt |
| glass | `block/glass` | |
| benchTop, benchSide, benchFront | `block/crafting_table_top`, `_side`, `_front` | |
| torch | `block/torch` | |
| lava0 bis lava3 | `block/lava_still` | bis zu vier Bilder des Streifens |
| lampOff, lampOn | `block/redstone_lamp`, `block/redstone_lamp_on` | |
| lever | `block/lever` | |
| pistonHead, pistonSide | `block/piston_top`, `block/piston_side` | |
| string | `item/string` | |
| path | `block/dirt_path_top`, ersatzweise `block/grass_path_top` | alter Name vor 1.17 |
| redstone | `block/redstone_dust_dot` | |
| chestSide, chestTop, chestFront | `entity/chest/normal` | aus dem aufgefalteten Bild geschnitten |
| roof | `block/spruce_planks` | das Dach ist aus Fichtentreppen |
| sign | (keiner) | wird nirgends gezeichnet, Platzhalter |

### Items (Inventar, Hotbar, DNA-Karte)

Flache Items nehmen `item/<id>`, ersatzweise `block/<id>` (so findet die Fackel
`block/torch`, die im Spiel keine eigene Item-Datei hat). Diese IDs werden
gezeichnet: `iron_shovel`, `stone_shovel`, `diamond_pickaxe`, `iron_pickaxe`,
`stone_pickaxe`, `iron_axe`, `stone_hoe`, `iron_sword`, `bow`, `arrow`,
`iron_ingot`, `gold_ingot`, `diamond`, `emerald`, `coal`, `redstone`,
`ender_pearl`, `torch`, `bread`, `apple`, `cooked_beef`, `water_bucket`,
`iron_helmet`, `iron_chestplate`, `iron_leggings`, `iron_boots`, `leather_boots`
und für die DNA-Suche `netherite_sword`, `elytra`, `trident`, `fishing_rod`,
`golden_helmet`.

Block-Items werden als Würfel gezeichnet (Oberseite plus zwei Seiten, wie im
Inventar des Spiels):

| ID | Oberseite | Seiten |
| --- | --- | --- |
| cobblestone | `block/cobblestone` | `block/cobblestone` |
| oak_planks | `block/oak_planks` | `block/oak_planks` |
| dirt | `block/dirt` | `block/dirt` |
| oak_log | `block/oak_log_top` | `block/oak_log` |

## Wo die Texturen ankommen

- DNA-Suche: Bild der Item-Karte (`apps/dna/Lifeline.tsx`).
- Replay: Atlas aller Blöcke (`replay3d/world/atlas.ts`), das fallende Item und
  die Hand in der Ich-Ansicht (`replay3d/players/item.ts`), die Hotbar im HUD
  (`replay3d/hud/Hud.tsx`).
- Inventar-App (`apps/inventory/InventoryView.tsx`), auch in der Spielerkarte.
- Archiv-Seiten, Rollback und Forum zeichnen keine Item- oder Blockbilder; dort
  gibt es nichts anzuschließen.
