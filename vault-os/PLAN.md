# Bauplan für Opus: Retro-Ermittlungs-OS (nur Visuelles)

## 1. Startanweisung an Opus

Du baust die komplette visuelle Oberfläche eines Retro-Ermittlungs-Betriebssystems für einen Minecraft-Server: alle Screens, Fenster, 3D-Szenen, Themes und Sounds, ausschließlich mit Mock-Daten. Lies dieses Dokument (die Datei PLAN.md im Projektordner) vollständig, bevor du Code schreibst.

**Leitbild.** Das Ergebnis soll sich wie ein echtes, liebevoll gemachtes Behörden-Betriebssystem der 90er anfühlen, mit einer 3D-Beweismittelkammer darin. Es darf nicht wie eine Webseite mit Retro-Schrift wirken. Atmosphäre, Details und Animationen sind der Kern der Aufgabe.

**Arbeitsweise (verbindlich)**

1. Lies das ganze Doc. Lege danach `docs/BUILD-LOG.md` an und trage deine Etappenplanung ein. Abschnitt 14 ist die Vorgabe: Du darfst verfeinern, aber keine Etappe streichen.
2. Arbeite die Etappen der Reihe nach ab und nimm dir Zeit. Eine Etappe fertig und gut ist besser als alle halb.
3. Prüfe nach jeder Etappe selbst: Dev-Server starten, die Ergebnisse im Browser ansehen (Playwright-Screenshots aller neuen Screens in allen drei Themes nach `docs/screenshots/`), Konsolenfehler beheben und nachbessern, bis es aussieht wie beschrieben.
4. Committe nach jeder Etappe (mindestens ein Commit pro Etappe) und aktualisiere `docs/BUILD-LOG.md`: fertig, offen, getroffene Entscheidungen.
5. Stelle keine Rückfragen. Bei Unklarheit entscheidest du im Sinne dieses Dokuments und notierst die Entscheidung im BUILD-LOG.
6. Wenn dein Kontext knapp wird oder du neu startest: Lies dieses Doc (die Datei PLAN.md) und `docs/BUILD-LOG.md` und mache bei der ersten offenen Etappe weiter. Beim Neustart genügen die Abschnitte 1 bis 4, Abschnitt 14 und die Quellen der aktuellen Etappe, den Rest liest du bei Bedarf nach.

**Was „nur Visuelles“ heißt.** Alles lässt sich bedienen, aber nichts ist angeschlossen: Fenster ziehen, Schubladen öffnen, blättern, Replay abspielen, Kameras wechseln und Themes umschalten funktionieren alle mit Mock-Daten. Es gibt kein Backend und keine echten Daten. Die Grenzen stehen in Abschnitt 2.

## 2. Ziel und Abgrenzung

Das Ziel ist ein vollständiger, klickbarer Prototyp im Browser, an den später nur noch Funktionen angeschlossen werden müssen. Gebaut wird das Aussehen und Verhalten der Oberfläche, nicht die Technik dahinter.

| Bereich | Ja: bauen | Nein: nicht bauen |
| --- | --- | --- |
| Screens | alle Fenster und Screens aus Abschnitt 9 mit realistischen Mock-Inhalten | – |
| 3D | Archivszene (Abschnitt 10) und Replay mit Dummy-Welt (Abschnitt 11), beide in allen 3 Themes | echte Weltdaten, echte Skins von Mojang |
| Themes | 3-fach-Umschalter für 2D und 3D, live (Abschnitte 6 und 12) | – |
| Sounds | synthetisierte Sounds pro Theme (Abschnitt 7) | Voice-Chat-Aufnahme |
| Interaktion | Fenster, Menüs, Drag and Drop, Slider, Timeline, Kamerawechsel, Seitenblättern, alle Zustände | Server-Anbindung, Datenbank, API-Routen mit Logik |
| Login und 2FA | alle drei Sicherheitsstufen als Dialoge, die sich visuell prüfen lassen | echte Authentifizierung |
| Daten | typisierter MockProvider mit dem Drehbuch aus Abschnitt 5 | echte Minecraft-Daten |
| Plugin | Ordner `plugin/` mit Skelett (Abschnitt 13) | Plugin-Logik |
| Export | Button zeigen, deaktiviert | echter Video-Export |
| Mobile | – | Handy-Layout: Mindestgröße 1280×720, darunter ein Hinweisfenster im Theme-Stil |

**Nicht angeschlossene Buttons.** Jede Schaltfläche reagiert sichtbar (Pressed-Zustand, Sound). Gehört ihre Funktion nicht zu diesem Auftrag, öffnet sie das OS-eigene Hinweisfenster „Diese Funktion ist in der Vorschau nicht verfügbar.“ im aktuellen Theme, nie ein leeres Nichts. Baue dafür eine zentrale Funktion `notAvailable(featureName)`.

**Login-Eingaben.** Sie werden nur visuell geprüft: Ein leeres Feld oder das Passwort `falsch` zeigt den Fehlerdialog, alles andere lässt durch. Damit sind beide Zustände ansehbar.

## 3. Verbindliche Regeln

Diese Regeln gelten für die gesamte Arbeit und haben Vorrang vor Geschmacksentscheidungen.

**Urheberrecht und Marken**

- Keine Original-Minecraft-Texturen, -Modelle, -Logos oder -Sounds. Blöcke, Items und Skins entstehen als eigene, per Code erzeugte Pixel-Texturen im Blockstil.
- Keine Microsoft- oder Windows-Logos, -Schriften, -Icons oder -Sounds. Alle Icons zeichnest du selbst (SVG oder Pixelraster).
- Der Name des Systems ist fiktiv: `VAULT-OS 95`. Servername und Bodycam-Marke sind ebenfalls fiktiv (`BC-04 // VAULT-CAM`). Alle Namen liegen zentral in `config/brand.ts`.
- Keine echten Marken im UI, zum Beispiel keine Bodycam-Hersteller.
- Der Aquarell-Look ist vom Stil des Films Spider-Man: Across the Spider-Verse inspiriert (Halbtonpunkte, versetzte Farbkanten, Pastellflächen). Keine Figuren, Logos oder Bildmaterial daraus.
- Die Referenzvideos (Copper Panel, CopperCreek Forums) sind nur Funktions-Inspiration. Kein 1:1-Nachbau, sondern eigene Gestaltung im jeweiligen Theme.
- Schriften nur mit freier Lizenz (OFL oder Apache), lokal eingebunden über `@fontsource/*`.

**Qualität**

- TypeScript strict, kein `any` ohne Kommentar, ESLint ohne Fehler, keine Konsolenfehler im Normalbetrieb.
- Sichtbare Texte auf Deutsch, Datum als TT.MM.JJJJ, Uhrzeit im 24-Stunden-Format. Code, Bezeichner und Kommentare auf Englisch.
- Kein „Lorem ipsum“ und kein „TODO“ in der Oberfläche. Jedes Feld bekommt passende Mock-Inhalte aus dem Drehbuch.
- Jedes bedienbare Element hat Hover-, Pressed-, Disabled- und Fokuszustand, passend zum Theme.
- Tastatur: Fenster, Menüs und Dialoge sind per Tab, Enter und Escape bedienbar. `prefers-reduced-motion` ersetzt Kamerafahrten und Blätteranimationen durch Überblendungen.

**Performance**

- Ziel: 60 FPS bei 1080p auf einem durchschnittlichen Laptop im Theme „realistisch“. Das Pixel-Theme rendert 3D intern niedrig aufgelöst.
- 3D-Szenen werden lazy geladen (dynamischer Import, kein SSR für WebGL) und beim Schließen sauber entsorgt (`dispose()` für Geometrien, Materialien und Texturen).
- Archiv: `frameloop="demand"`, wenn nichts animiert. Replay: Welt als Chunk-Meshes mit nur sichtbaren Flächen, Instancing für Kleinteile (Fackeln, Partikel).
- Eine neue Abhängigkeit über 5 MB braucht eine Begründung im BUILD-LOG.

**Hygiene**

- Keine Secrets und keine Laufzeit-Requests nach außen. Alle Schriften, Texturen und Sounds liegen lokal im Projekt.
- Jede generierte oder importierte Datei steht in `docs/CREDITS.md` mit Herkunft und Lizenz.

## 4. Tech-Stack und Projektstruktur

Das Projekt ist ein Monorepo mit der Web-App unter `web/`, dem Plugin-Skelett unter `plugin/` und der Dokumentation unter `docs/`.

| Bereich | Wahl |
| --- | --- |
| Framework | Next.js (aktuelle stabile Version, App Router), React, TypeScript strict |
| Paketmanager | npm, oder pnpm falls schon vorhanden |
| 3D | `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` mit `postprocessing`. Wähle zueinander und zur React-Version passende Versionen und prüfe die Peer-Dependencies. |
| State | `zustand` für Fenster, Theme, Archiv und Replay |
| Styling | CSS-Variablen plus CSS Modules in einer eigenen Komponentenbibliothek `ui/` (Abschnitt 6). Tailwind nur dort, wo es die Themes nicht behindert. `98.css` (MIT) darf als Referenz oder Basis des realistischen Themes dienen. |
| Schriften | `@fontsource/*` (Abschnitt 6) |
| Audio | eigene WebAudio-Engine (Abschnitt 7) |
| Verifikation | Playwright für Screenshots und Konsolencheck. Vitest nur für choreo/ (11.10) und die Config-Prüfung (13.4), sonst keine Unit-Tests. |

```
repo/
├─ web/                       Next.js-App (alles Visuelle)
│  ├─ src/
│  │  ├─ app/                 / (OS) und /styleguide
│  │  ├─ os/                  Fenster-Manager, Desktop, Taskleiste, Startmenü, Boot, Login, Dialoge
│  │  ├─ apps/                ein Ordner pro Programm (online-tracker, lockdown, console, ...)
│  │  ├─ archive3d/           Aktenschrank-Szene, Ordner, Seiten-Texturen, Page-Flip
│  │  ├─ replay3d/            Weltgenerator, Spieler, Kameras, Timeline, HUDs
│  │  ├─ ui/                  retro-ui-Komponenten (theme-fähig)
│  │  ├─ theme/               Tokens, Provider, gfx/ (3D-Materialfabrik, Post-Processing)
│  │  ├─ audio/               WebAudio-Engine und Sound-Definitionen
│  │  ├─ data/                types.ts, provider.ts, mock/ (Drehbuch)
│  │  ├─ i18n/                de.ts, alle sichtbaren Texte
│  │  └─ config/brand.ts      OS-Name, Servername, Kamera-Marke, Fall-Konstanten
│  └─ public/assets/          generated/ (optional, Higgsfield), icons/
├─ plugin/                    Java/Paper-Skelett, keine Logik (Abschnitt 13)
├─ docs/                      BUILD-LOG.md, CREDITS.md, DB-SCHEMA.md, ARCHITEKTUR.md, screenshots/
├─ PLAN.md                    dieser Bauplan, nicht ändern
└─ README.md                  Start, Struktur, Themes, bekannte Lücken
```

**Daten-Schicht.** Alle Daten laufen über das Interface `DataProvider` (zum Beispiel `getCases()`, `getItemTimeline(dnaId)`, `getPresence(from, to)`, `getReplay(caseId)`). Die einzige Implementierung ist `MockProvider` mit den Drehbuch-Daten aus Abschnitt 5. Er antwortet mit künstlicher Latenz von 150 bis 600 ms, damit Lade- und Fortschrittsanzeigen sichtbar werden. Füllmaterial (weitere Akten, Chatzeilen, Logeinträge) erzeugst du deterministisch mit einem seed-basierten Zufallsgenerator (`seed = 88492`), damit jeder Seitenaufruf gleich aussieht. Die Typen in `data/types.ts` spiegeln das geplante Datenbankschema (Abschnitt 13), damit später nur ein `ApiProvider` hinzukommt.

**App-Registry.** Jedes Fenster ist ein Eintrag in `apps/registry.ts` mit `id`, `titel`, `icon`, `defaultSize` und `component`. Desktop-Icons, Startmenü und Taskleiste werden daraus erzeugt, damit ein neues Fenster nur an einer Stelle hinzukommt.

**Einstieg.** `npm run dev` in `web/` startet alles. Die Hauptseite `/` zeigt Boot, Login und Desktop. Die Seite `/styleguide` zeigt alle UI-Komponenten in allen drei Themes nebeneinander (Pflicht in Etappe 1).

## 5. Das Drehbuch: einheitliche Mock-Daten

Alle Screens, Akten und das Replay erzählen denselben Fall, damit Zeiten, Orte und Namen überall übereinstimmen. Lege die Daten in `data/mock/` ab. Koordinaten und Zeiten dieses Abschnitts sind verbindlich. Die Geometrie der Welt darfst du frei gestalten, solange diese Orte stimmen.

**Rahmen**

- Datum des Falls: 07.12.2026 (Montag). Welt: `world`. Servername: Konstante `SERVER_NAME`, Standard `EICHENHAIN`.
- Hauptfall: Diebstahl einer Eisenschaufel. Aktenzeichen `2026-ITM-88492`, Item-DNA `#DNA-88492` (Eisenschaufel, Effizienz II, Haltbarkeit 241/250).
- Nebenakten: `2026-LOG-0412` (Vorfall 00:33:40, Drop), `2026-LCK-0007` (Lockdown gegen SpielerX), `2026-PER-0031` (Personenakte SpielerX).

**Figuren**

| Name | Rolle | UUID (Mock) | Dummy-Skin |
| --- | --- | --- | --- |
| SpielerA | Besitzer der Schaufel | 3f9a21c4-7be1-4a5d-8c60-12d9e4b7a801 | blauer Pullover, weiße Streifen |
| SpielerX | Verdächtiger | 7c1e5a90-3b2d-4f6a-9e41-0d8b2a6c5f13 | roter Hoodie, schwarze Kapuze |
| SpielerY | Komplize, hebt das Item auf | d84b06e2-91af-4c37-b5e8-6a20f3c91d44 | grünbraune Jacke |
| SpielerZ | versteckter Lauscher im Untergrund | 12e7c9ab-5d08-4b61-a3f2-9c47e0b8d625 | violette und graue Kleidung |
| ADMIN\_01 | Administrator, unsichtbar (Vanish) | 5a0d3e77-c2b9-4e18-8f6b-31a9d7c04e92 | Schwarz mit goldenen Details |

Die Skins entstehen prozedural auf einem 64×64-Canvas im Standard-Skin-Layout. Gesicht, Haare und Kleidung müssen klar unterscheidbar sein. Weitere Namen für Füllmaterial: NordwindMC, Lavendel, KaktusKai, Pixelfuchs, BauMeisterTom.

**Schlüsselorte** (Koordinaten X, Y, Z; Y ist die Höhe, die Oberfläche liegt bei Y 64)

| Ort | Koordinaten | Beschreibung |
| --- | --- | --- |
| Lagerhütte | X 118 bis 126, Z -44 bis -36, Y 64 bis 68 | kleine Holzhütte mit Tür nach Süden, innen die Truhe |
| Truhe | 122, 64, -40 | Tatort 1 |
| Mineneingang | 141, 63, -22 | alte Mine, oben an der Spiralrampe |
| Spiralrampe | um die Achse X 141, Z -18, Radius 4 | Treppe von Y 63 hinunter nach Y 12 (51 Blöcke Fall) |
| Tunnelanfang | 141, 12, -14 | unten an der Rampe, Tunnel führt nach Osten |
| Kolbentür | 144, 12, -14 | zwei Kolben, die den Rückweg versperren |
| Stolperdraht | 147, 12, -14 | im Tunnel |
| Kammer | X 150 bis 155, Z -14 bis -9, Y 12 bis 15 | Endkammer, Treffpunkt von SpielerX und SpielerY |
| Drop-Punkt | 152.14, 12.00, -11.88 | Tatort 2, Item-Entity #4912 |
| Lava-Becken | 153, 11, -10 | Südostecke der Kammer, Becken 2×2 (X 153 bis 154, Z -10 bis -9) |
| Lauscher-Nische | 146, -8, -16 | 20 Blöcke unter dem Drop-Punkt, Tiefenschiefer. Hebel bei 146, -7, -17, Redstone-Lampe bei 146, -6, -17 |
| Redstone-Schacht | X 146, Z -15, Y -7 bis 12 | Leitung von der Nische zur Kolbentür |
| Verhörraum | 200, 80, 200 | Glasbox hoch in der Luft |

**Ereignisse am 07.12.2026**

| Zeit | Ereignis | Akteur | Ort | Details |
| --- | --- | --- | --- | --- |
| 00:25:00.118 | Item gecraftet, DNA vergeben | SpielerA | 120.4, 64.0, -40.2 | Werkbank, `#DNA-88492` |
| 00:28:10.502 | In Truhe gelegt | SpielerA | 122, 64, -40 | Hotbar-Slot 2 → Truhen-Slot 12 |
| 00:30:12.337 | Aus Truhe genommen | SpielerX | 122, 64, -40 | Truhen-Slot 12 → Hotbar-Slot 4, Ping 24 ms, SURVIVAL, Blick Nordwest (Yaw 135°, Pitch 35°) |
| 00:31:20 | betritt die Mine | SpielerX | 141, 63, -22 | schleicht ab hier |
| 00:33:11.300 | Stolperdraht ausgelöst | SpielerX | 147, 12, -14 | Signal läuft durch den Redstone-Schacht |
| 00:33:12.100 | Redstone-Lampe in der Nische leuchtet | – | 146, -6, -17 | Hinweis für den Lauscher |
| 00:33:14.200 | Hebel umgelegt | SpielerZ | 146, -7, -17 | Redstone-Leitung leuchtet rot |
| 00:33:15.904 | Kolbentür schließt | – | 144, 12, -14 | Rückweg versperrt |
| 00:33:40.412 | Item gedroppt (Taste Q) | SpielerX | 152.14, 12.00, -11.88 | Hotbar-Slot 4 → Welt, Entity #4912, Vorfall `2026-LOG-0412` |
| 00:33:42.540 | Item aufgehoben | SpielerY | 152.4, 12.0, -11.6 | landet in Inventar-Slot 12 |
| 00:36:02 | Sicherheits-PIN bestätigt (Stufe 2) | ADMIN\_01 | – | vor dem Lockdown |
| 00:36:07 | In-Game-Code bestätigt (Stufe 3) | ADMIN\_01 | – | `/auth 482913` |
| 00:36:10.000 | Lockdown ausgelöst | ADMIN\_01 | 151.0, 12.0, -10.5 | SpielerX friert an Ort und Stelle ein, `2026-LCK-0007` |
| 00:36:40.000 | In den Verhörraum versetzt | ADMIN\_01 | 200, 80, 200 | isolierter Verhör-Chat |
| 00:38:40.200 | Item in Lava zerstört | – | 153, 11, -10 | letzter Besitzer SpielerY |
| 00:41:55.320 | Verlässt das Spiel während des Lockdowns | SpielerX | Verhörraum | Anti-Combat-Log: Inventar gesperrt, NPC-Klon bleibt stehen |
| 00:44:03.118 | Betritt das Spiel erneut | SpielerX | Verhörraum | sofort wieder im Lockdown |

**Bewegungen** (Wegpunkte, dazwischen interpolieren; Gehen 4,3 Blöcke pro Sekunde, Sprinten 5,6, Schleichen 1,3; Kopfdrehungen plausibel erzeugen)

| Spieler | Zeit | Position | Verhalten |
| --- | --- | --- | --- |
| SpielerX | 00:30:00 | 123.5, 64, -38.6 | steht vor der Truhe |
| SpielerX | 00:30:40 | 131.5, 64, -31.0 | sprintet |
| SpielerX | 00:31:00 | 136.0, 63, -26.0 | geht, schaut sich um |
| SpielerX | 00:31:20 | 141.0, 63, -22.0 | Mineneingang, schleicht ab hier |
| SpielerX | 00:32:14 | 141.0, 12, -14.0 | unten an der Rampe |
| SpielerX | 00:32:40 | 146.0, 12, -14.0 | bleibt stehen, schaut sich um |
| SpielerX | 00:33:11.300 | 147.0, 12, -14.0 | tritt auf den Stolperdraht |
| SpielerX | 00:33:20 | 150.0, 12, -13.0 | sprintet in die Kammer |
| SpielerX | 00:33:38 | 152.1, 12, -11.9 | bleibt stehen, droppt um 00:33:40.412 |
| SpielerY | 00:30:00 | 150.0, 64, -10.0 | läuft zur Mine |
| SpielerY | 00:30:41 | 141.0, 63, -22.0 | betritt die Rampe |
| SpielerY | 00:31:40 | 155.1, 12, -8.9 | wartet in der Kammer, Blick Nordwest (Yaw 135°) |
| SpielerY | 00:33:42.540 | 152.4, 12, -11.6 | hebt das Item auf, geht danach zurück zu 153.5, 12, -10.2 |
| SpielerZ | ab 00:30:00 | 146, -8, -16 | schleicht in der Nische, Armschwung beim Hebel um 00:33:14.200 |
| SpielerA | ab 00:30:00 | 118.0, 64, -52.0 | steht nördlich hinter der Hütte, Blick Nord, baut |
| ADMIN\_01 | ab 00:30:00 | 190, 75, 40 | unsichtbar (Vanish), bewegt sich nicht |

**Zeugen-Radar** (Radius 128 Blöcke, Höhenfenster ±32 Blöcke; Stimmreichweite des Voice-Chats 48 Blöcke)

Vorfall `2026-LOG-0412` (00:33:40.412, Drop-Punkt):

| Spieler | Entfernung | Sichtlinie | Status |
| --- | --- | --- | --- |
| SpielerY | 4,2 Blöcke | frei | Blick Nordwest, schaut direkt zu SpielerX |
| SpielerZ | 21,3 Blöcke | Wand dazwischen | SNEAKING, \[IN HÖRWEITE – POTENZIELLER LAUSCHER\] |
| SpielerA | 74,0 Blöcke | Wand dazwischen | außerhalb der Hörweite, 52 Blöcke höher (außerhalb des Höhenfensters, gedämpft gelistet, zählt nicht als Zeuge) |
| ADMIN\_01 | 90,0 Blöcke | Wand dazwischen | VANISHED, außerhalb der Hörweite, 63 Blöcke höher (außerhalb des Höhenfensters, gedämpft gelistet, zählt nicht als Zeuge) |

Entnahme `2026-ITM-88492` (00:30:12.337, Truhe):

| Spieler | Entfernung | Sichtlinie | Status |
| --- | --- | --- | --- |
| SpielerA | 12,6 Blöcke | Wand dazwischen (Hütte) | baut, Blick Nord |
| SpielerY | 41,0 Blöcke | Wand dazwischen (Hütte) | steht, hält Ausschau (Blick Nordwest zur Hütte) |
| SpielerZ | 79,6 Blöcke | Erde dazwischen | SNEAKING, außerhalb der Hörweite, 72 Blöcke tiefer (außerhalb des Höhenfensters, gedämpft gelistet, zählt nicht als Zeuge) |
| ADMIN\_01 | 105,6 Blöcke | Wand dazwischen | VANISHED |

**Chat-Protokoll** (Ausschnitt, ergänze weitere Zeilen im gleichen Ton)

```
[00:28:31] <SpielerA> neue schaufel liegt jetzt in der truhe, finger weg
[00:28:44] <SpielerX> effizienz 2? nicht schlecht
[00:28:52] <SpielerA> jap, hab ewig dafuer gesammelt
[00:30:15] <SpielerX> bin kurz weg, muss was erledigen
[00:30:41] <SpielerY> komm runter zur alten mine
[00:30:50] <SpielerX> bin unterwegs
[00:33:05] [VOICE] SpielerX spricht 7 s (in Hoerweite: SpielerY, SpielerZ)
[00:33:12] <SpielerX> was war das
[00:33:21] <SpielerX> der weg ist zu!!
[00:33:25] <SpielerY> hab dir doch gesagt, das hier ist nicht sicher
[00:33:39] <SpielerY> gib her
[00:33:44] <SpielerY> danke
[00:36:12] [SERVER] SpielerX wurde von ADMIN_01 festgesetzt
```

**Verhör-Chat** (`2026-LCK-0007`, isolierter Kanal zwischen ADMIN\_01 und SpielerX): ADMIN\_01 fragt nach der Schaufel `#DNA-88492`, hält SpielerX das Log von 00:30:12 und 00:33:40 vor, SpielerX weicht erst aus und schweigt dann. Schreibe 8 bis 10 Zeilen.

**Online-Tracker-Abfrage** (Zeitfenster 17:20:00 bis 17:20:59 am 07.12.2026)

| Spieler | Status | Details |
| --- | --- | --- |
| ADMIN\_01 | online | seit 16:45:12, aktiv bis 18:10:04 |
| SpielerA | online | seit 17:02:40, aktiv bis 17:44:19 |
| SpielerZ | online | seit 17:18:02, aktiv bis 18:31:47 |
| SpielerX | JOINED um 17:20:30 | Spawn 12, 68, -45, Client 1.21.4 |
| SpielerY | LEFT um 17:20:30 | letzte Position -310, 70, 205, Grund: Connection Lost (Timed out) |

**Item-Beispiel mit Charge** (für die DNA-Suche): `#BATCH-4410-QTY64` (64 Diamanten) → Tochter `#BATCH-4410-SUB1-QTY10` (entnommen von SpielerX um 00:12:31), Rest `#BATCH-4410-QTY54`.

**Schrankfüllung** (Aktenzeichen nach Muster `JAHR-KÜRZEL-NUMMER`, Kürzel ITM, LOG, LCK, PER)

| Schublade | Inhalt |
| --- | --- |
| 2025 | 10 Ordner, ältere Fälle, Seiten aus Vorlagen generiert |
| 2026 | Trennkarten ITEM-DNA und LOG & CHAT, 14 Ordner. Die vier Hauptakten aus diesem Abschnitt sind voll ausgearbeitet, der Rest aus Vorlagen. |
| PERSONEN | 8 Ordner (`2026-PER-0025` bis `2026-PER-0032`), darunter SpielerX als `2026-PER-0031` |
| LOCKDOWN | 5 Ordner (`2026-LCK-0003` bis `2026-LCK-0007`) |

## 6. Design-System und die 3 Themes (2D)

Die Oberfläche besteht aus einer eigenen, theme-fähigen Komponentenbibliothek in `ui/`. Die drei Themes tauschen Farben, Rahmen, Schriften und Effekte, nie die Struktur der Komponenten.

**Theme-Mechanik**

- `data-theme="realistic|watercolor|pixel"` am `<html>`-Element. Farben, Abstände, Rahmen, Schatten, Schriften und Animationsdauern sind CSS-Variablen (zum Beispiel `--c-face`, `--c-title-active`, `--bevel-light`). Komponenten lesen nur Variablen. Zusatzformen eines Themes (SVG-Filter, Muster) liegen in `theme/<name>.css`.
- Der Umschalter sitzt in der Taskleiste (Abschnitt 9). Der Wechsel ist live, ohne Neuladen und ohne Zustandsverlust: offene Fenster, Scrollpositionen und 3D-Kameras bleiben. Jedes Theme hat einen kurzen Übergangseffekt (Tabelle unten).
- Gemerkt werden nur Theme und Lautstärke (`localStorage`, mit try/catch).
- Alle drei Themes müssen vollständig sein. Jedes neue Bauteil wird auf `/styleguide` in allen dreien geprüft.

**Die drei Themes im Vergleich**

| Merkmal | Realistisch (Standard) | Aquarell (Spider-Verse-Stil) | Pixel (PS1 / DOS) |
| --- | --- | --- | --- |
| Charakter | Windows-95-Behörden-OS: grau, kantig, nüchtern | handgemaltes Skizzenbuch: Papier, Farbwäschen, Tinte, Halbton | Windows 3.1 trifft DOS-Adventure: grob, hart, 16 Farben |
| Farben | Fläche `#C0C0C0`, Desktop Petrol `#008080`, aktive Titelleiste `#000080`, inaktiv `#808080`, Fehler `#AA0000` | Papier `#F6F0E4`, Rosa `#F4A6C0`, Türkis `#7FD6D0`, Lila `#9D8CF0`, Gelb `#F7DE87`, Tinte `#2B2540`, Fehler `#E5604D` | feste EGA-Palette mit 16 Farben: `#000000 #0000AA #00AA00 #00AAAA #AA0000 #AA00AA #AA5500 #AAAAAA #555555 #5555FF #55FF55 #55FFFF #FF5555 #FF55FF #FFFF55 #FFFFFF` |
| Rahmen | 2-px-Bevel (hell `#FFFFFF` und `#DFDFDF`, dunkel `#808080` und `#000000`), Eingabefelder eingesunken, Fokus 1 px gepunktet | unregelmäßige Pinselstrich-Kanten (SVG `feTurbulence` plus `feDisplacementMap`), weiche Farbfleck-Schatten, Druckversatz Rosa und Türkis um 2 bis 3 px | 2 px vollflächig Schwarz oder Weiß, keine Verläufe, keine Rundungen, Schatten als Dither-Raster (jeder zweite Pixel) |
| Titelleiste | `#000080` mit weißer, fetter Schrift | aufgetragene Farbfläche mit ausblutendem Rand | blauer Pixelbalken, Systemfeld links, Pfeile rechts im Stil von Windows 3.1 |
| Schrift UI | klare Pixel-Sans, 12 bis 13 px, ohne Glättung (`Pixelify Sans` oder ähnliche OFL-Schrift) | gut lesbare Handschrift (`Patrick Hand`, `Caveat`), mindestens 15 px | `Press Start 2P` für Titel und Buttons (sparsam), `VT323` oder `Silkscreen` für Text, nur ganzzahlige Größen |
| Schrift Akten | Schreibmaschine (`Special Elite` oder `Courier Prime`), Konsolen in `VT323` | Schreibmaschine plus Handnotizen (`Reenie Beanie`) | 8×8-Pixelschrift auf gerastertem Blatt |
| Effekte | dezente Scanlines und Vignette (abschaltbar), harter 1-px-Schatten | Papierkörnung, Halbtonraster, Skizzenlinien um Icons | Dithering, kein Anti-Aliasing (`image-rendering: pixelated`) |
| Icons | 32×32-Pixelraster, harte Kanten, 16 Farben | Tintenstrich mit Aquarellfüllung, die leicht über die Linie läuft | 16×16 oder 32×32, höchstens 4 Farben je Icon |
| Animation | kurz und mechanisch (80 bis 120 ms) | weich, ease-in-out (250 bis 400 ms) | schrittweise mit `steps()`, keine weichen Übergänge |
| Umschalt-Effekt | 120 ms Röhrenmonitor-Flackern | Farbwäsche zieht über den Bildschirm (400 ms) | Pixel-Dissolve (300 ms) |
| Cursor | klassischer Pfeil, Sanduhr, Hand (eigene Zeichnung) | Pinsel-Pfeil | Pixel-Pfeil |

Die Aquarell-Schriften müssen lesbar bleiben. Lesbarkeit geht vor Dekor, auch bei Tabellen und Konsolen.

**Komponenten in `ui/`** (alle in allen drei Themes mit den Zuständen aus Abschnitt 3)

Window (Titelleiste, Minimieren, Maximieren, Schließen, acht Resize-Griffe, Statusleiste), Button (normal, Standard, gedrückt, deaktiviert), Checkbox (mit X als Häkchen), Radio, TextField, PasswordField, NumberStepper, Select, Slider, ProgressBar (Blockbalken und glatt), Tabs, ListView mit sortierbaren Spalten, TreeView, Menüleiste mit Untermenüs, Kontextmenü, Tooltip, Scrollbar, Dialog (Info, Warnung, Fehler, Frage), Balloon-Benachrichtigung, GroupBox, Panel (erhaben und eingesunken), Badge (zum Beispiel `[IN HÖRWEITE – POTENZIELLER LAUSCHER]`, `VANISHED`, `SNEAKING`), Tabelle, Konsolenblock, Zeitfeld `hh:mm:ss`, Icon-Raster.

**Icons.** Zeichne alle Symbole selbst als SVG, in drei Varianten (Pixel-Bevel, Tinte mit Aquarell, 16-Farben-Pixel): ARCHIV\_2026.exe (Aktenschrank), ONLINE\_TRACKER.exe (Uhr mit Spielerliste), LOCKDOWN.exe (Vorhängeschloss), SERVER\_PANEL.exe (Terminal), REPLAY.exe (Filmklappe), INVENTAR.exe (Truhe), ROLLBACK.exe (Pfeil gegen den Uhrzeigersinn), CHAT\_INTERCEPT.log (Sprechblase mit Lupe), DNA\_SUCHE.exe (Lupe über Helix), SPIELER.exe (Passfoto), KARTE.exe (Karte mit Pfad), FORUM (Brett mit Zetteln), EINSTELLUNGEN.exe (Zahnrad), ADMIN\_TOOLS.exe (Schlüsselbund), ALARME.log (Glocke), HILFE.hlp (Buch mit Fragezeichen), NOTIZBLOCK (Block mit Stift), TASK-MANAGER (Balkendiagramm), Papierkorb (leer und voll), Ordner, Datei, Info, Warnung, Fehler, Frage und das Start-Symbol (Schlüssel auf Ordner, kein Windows-Logo).

## 7. Sounds

Alle Sounds werden zur Laufzeit per WebAudio synthetisiert, es sind keine Audiodateien nötig. Dateien aus Abschnitt 8 dürfen einzelne Sounds ersetzen, die Synthese bleibt dann als Fallback im Code.

**Engine** (`audio/engine.ts`)

- Ein `AudioContext`, der erst nach der ersten Nutzer-Interaktion startet. Der Boot-Screen zeigt dafür „Beliebige Taste drücken, um zu starten“ im BIOS-Stil.
- `play(soundId, options)`, Master-Lautstärke (Standard 0,4), Stumm-Schalter und Lautstärkeregler im Tray, Begrenzer gegen Übersteuern (`DynamicsCompressorNode`), höchstens 8 gleichzeitige Sounds, bei Wiederholungen zufällig ±5 % Tonhöhe.
- Sounds, die an eine Animation gekoppelt sind (Schublade, Blättern), folgen deren Dauer und Geschwindigkeit.
- Jeder Sound hat drei Rezepte, eines pro Theme. Beim Themewechsel wird automatisch das passende gewählt.

**Sound-Liste**

| Ereignis | Realistisch | Aquarell | Pixel |
| --- | --- | --- | --- |
| Klick (Button, Menü) | mechanischer Tastenklick: Rauschimpuls 8 ms, Bandpass 2 kHz, dazu dumpfer Thump | weiches Tupfen: gefiltertes Rauschen 40 ms, Tiefpass | Rechteck-Blip 880 Hz, 40 ms |
| Fenster öffnen und schließen | zweistufiges, leises Klacken | Papierwisch: Rauschen mit auf- beziehungsweise absteigendem Bandpass, 150 ms | zwei auf- beziehungsweise absteigende Blips |
| Fehlerdialog | tiefer Doppelton (Sinus 440 und 330 Hz) | dumpfer Glockenton mit Nachhall | Rechteck-Abfall von 440 auf 110 Hz |
| Info-Dialog | heller Einzelton | Glöckchen | zwei hohe Blips |
| Boot | Festplattenrattern (Rauschen mit LFO) und Piepton 1 kHz, 120 ms | sanfter Dreiklang aus gestaffelten Sinustönen | Chiptune-Jingle aus 4 Noten |
| Login: Erfolg und Fehler | Doppelpiep und langer tiefer Ton | Glockenakkord und dumpfer Ton | Aufwärts-Arpeggio und Abwärtston |
| Schublade rollen | tiefes Rumpeln (Rauschen, Tiefpass 300 Hz) und metallisches Klirren am Ende (Dreieck 180 Hz plus Rauschen) | weiches Schleifen ohne Klirren | gestufte Rauschstöße |
| Ordner heben und ablegen | kurzer Kartonschlag | Papierwisch | Blip |
| Blättern | Rascheln: Rauschen, Bandpass 3 bis 6 kHz, 200 ms, Länge folgt der Ziehbewegung | weiches Pinselstreichen | drei schnelle Blips |
| Stempel | dumpfer Schlag (Sinus 80 Hz abfallend plus Rauschburst 30 ms) | Farbklecks-Plopp | tiefer Blip plus Rauschen |
| Bodycam an, Kamerawechsel | doppelter Piepton 1 kHz (2 × 90 ms), REC-Piep alle 30 s sehr leise | derselbe Piep als Glöckchen | derselbe Piep als Blip |
| Röntgen an und aus | tiefer Sweep von 200 auf 2000 Hz | schimmernder Sweep | Chip-Sweep |
| Spieler markieren | Radar-Ping (Sinus 1,2 kHz, 150 ms, mit Echo) | Glöckchen | Ping-Blip |
| Lockdown ausgelöst | leise Sirene (2 s) und Schloss-Klack | dumpfer Gong | Alarm-Blips |
| Tippen (Konsole, Textfelder) | leises Tastenklicken | leises Tupfen | kurzer, sehr leiser Blip |

## 8. Asset- und Credit-Budget

Du hast 50 Higgsfield-Credits für Bilder, Sounds oder Videos. Alles Übrige erzeugst du selbst per Code. Behandle das Guthaben als knappes Budget: Gib höchstens 60 Prozent aus (rund 30 Credits), mindestens 40 Prozent bleiben als Reserve unangetastet.

**Regeln**

1. Prüfe vor jeder Generierung das Guthaben und schätze die Kosten (die Higgsfield-Werkzeuge bieten Guthabenabfrage und Kostenschätzung). Ist keine Schätzung möglich, erzeuge zuerst genau ein Testbild und lies danach das Guthaben aus.
2. Eine einzelne Aktion über 5 Credits ist nur erlaubt, wenn sie in der Prioritätenliste unten steht. Erzeuge nichts ein zweites Mal, bevor du das erste Ergebnis geprüft hast.
3. Das Projekt muss ohne diese Assets laufen. Für jede generierte Textur und jeden Sound gibt es eine prozedurale Variante im Code, die automatisch greift, wenn die Datei fehlt.
4. Keine Videos, keine Upscales, keine 3D-Modelle, keine Varianten auf Verdacht.
5. Keine Marken, Logos, Figuren oder erkennbaren Minecraft-Texturen in Prompts.
6. Halte jede Generierung in `docs/CREDITS.md` fest: Datum, Zweck, Prompt, Dateiname, verbrauchte Credits, Restguthaben.
7. Ablage unter `web/public/assets/generated/`.
8. Sind die Credits aufgebraucht oder die Kosten unklar, arbeitest du prozedural weiter und fragst nicht nach.

**Prioritäten** (nur in dieser Reihenfolge und nur bei klarem Qualitätsgewinn)

| Prio | Asset | Nutzung | Fallback im Code |
| --- | --- | --- | --- |
| 1 | gebürsteter, leicht zerkratzter Stahl (Textur) | Aktenschrank-Front und Schubladen | Streifenrauschen plus Kratzerlinien auf Canvas |
| 2 | vergilbtes Aktenpapier mit Fasern (Textur) | Seiten im Theme Realistisch | Canvas-Rauschen, Verlauf und Flecken |
| 3 | Manila-Karton (Textur) | Hängeordner und Ordnerdeckel | Canvas-Farbe mit Körnung |
| 4 | Aquarellpapier mit Körnung (Textur) | Aquarell-Effekt und Seiten im Theme Aquarell | fBm-Rauschen auf Canvas |
| 5 | Soundeffekte (Schublade, Blättern, Stempel) | nur wenn die Soundbibliothek des Connectors kostenlos oder sehr günstig ist | WebAudio-Synthese (Abschnitt 7) |

**Qualität der Texturen.** Prüfe die Kachelbarkeit. Ist ein Ergebnis nicht nahtlos, mache es per Code kachelbar (Versatz und Überblenden) oder nutze es als einzelne große Textur. Auflösung 1024 reicht, erzeuge nichts in 4K.

## 9. Screen-Katalog (2D-Fenster)

Jeder Screen ist ein Fenster oder ein Vollbild mit Mock-Inhalt aus Abschnitt 5. P0 ist Pflicht, P1 sind die gewünschten Extras, P2 ist Politur. Größenangaben sind Standardwerte, die Fenster bleiben skalierbar.

**Fenster-Registry (Gesamtübersicht).** `apps/registry.ts` enthält genau diese Einträge. Startmenü, Desktop-Icons, Taskleiste und Alt+Tab lesen nur daraus. Die Größen sind Startwerte und dürfen um bis zu 15 % angepasst werden, solange ein Fenster samt Taskleiste auf 1280×720 passt.

| Fenster (Titelleiste) | Startgröße | Startmenü-Gruppe | Absicherung | Prio | Abschnitt |
| --- | --- | --- | --- | --- | --- |
| ARCHIV\_2026.exe | 1100×720 | Ermittlung | PIN einmal pro Sitzung, Schubladen PERSONEN und LOCKDOWN jeweils erneut | P0 | 9.8 und 10 |
| DNA\_SUCHE.exe | 1000×680 | Ermittlung | keine | P0 | 9.9 |
| ONLINE\_TRACKER.exe | 860×600 | Ermittlung | keine | P0 | 9.10 |
| LOCKDOWN.exe | 1000×700 | Ermittlung | PIN und /auth beim Auslösen und Aufheben | P0 | 9.11 |
| CHAT\_INTERCEPT.log | 900×600 | Ermittlung | keine | P0 | 9.12 |
| REPLAY.exe | 1280×760 | Ermittlung | keine | P0 | 9.13 und 11 |
| SPIELER.exe | 1000×680 | Ermittlung | PIN für IP-Anzeige und Sanktionen | P1 | 9.15 |
| KARTE.exe | 1000×700 | Ermittlung | keine | P1 | 9.16 |
| INVENTAR.exe | 760×560 | Ermittlung | PIN bei jedem Eingriff | P1 | 9.17 |
| ALARME.log | 900×600 | Ermittlung | keine | P1 | 9.22 |
| SERVER\_PANEL.exe | 1100×720 | Server | PIN für Stopp, Neustart, Kill, Schreiben von Dateien und NBT, Wiederherstellen | P1 | 9.14 |
| ROLLBACK.exe | 820×620 | Server | PIN und /auth beim Ausführen | P1 | 9.18 |
| ADMIN\_TOOLS.exe | 640×520 | Server | PIN bei Eingriffen | P1 | 9.21 |
| FORUM (VAULT-BROWSER) | 1100×720 | Server | keine | P1 | 9.19 |
| EINSTELLUNGEN.exe | 940×680 | System | PIN beim Speichern von Sicherheit und Rechten | P1 | 9.20 |
| PAPIERKORB, EIGENSCHAFTEN, ÜBER VAULT-OS, HILFE.hlp, NOTIZBLOCK, TASK-MANAGER | 360 bis 640 breit | System | keine | P2 | 9.23 |

### P0: Kernscreens

**9.1 Boot und BIOS**

- Beginnt mit „Beliebige Taste drücken, um zu starten“ (schaltet Audio frei). Dann BIOS-Text „VAULT BIOS v1.02“: Speichertest zählt bis 640 K hoch, danach eine Geräteliste („Laufwerk C: Beweisdatenbank erkannt“, „Netzwerk: EICHENHAIN-01 verbunden“, beides Mock). Es folgt das Startlogo (Schlüssel auf Ordner) mit einem Blockbalken, in dem blaue Quadrate wandern. Dauer etwa 6 s, jede Taste überspringt.
- Theme-Varianten: Realistisch zeigt grüne und graue Terminalschrift auf Schwarz. Aquarell lässt Tintentropfen auf Papier verlaufen, die die Zeilen nachzeichnen. Pixel zeigt einen DOS-Prompt mit Bootmeldungen und blinkendem Cursor.

**9.2 Login (Stufe 1)**

- Zentriertes Dialogfenster „Anmeldung bei VAULT-OS“ mit Benutzername, Passwort, 2FA-Code (sechs Einzelfelder), Buttons Anmelden und Abbrechen und der Statuszeile „Letzte Anmeldung: 07.12.2026 00:21“. Darüber ein Banner: „Zugriff nur für autorisiertes Personal. Alle Aktionen werden protokolliert.“
- Zustände: Leeres Feld oder Passwort `falsch` zeigt den Fehlerdialog „Benutzername oder Passwort falsch.“, der Dialog wackelt, ein Zähler zeigt „Noch 2 Versuche“. Der Code `000000` zeigt „2FA-Code ungültig.“ Erfolg zeigt den Fortschrittsbalken „Profil wird geladen…“ und danach den Desktop.

**9.3 Sicherheits-PIN (Stufe 2)**

- Grauer Dialog mit blauer Titelleiste „SICHERHEITSABFRAGE“, Warnsymbol und dem Text „WARNUNG: Kritischer Eingriff. Bitte Sicherheits-PIN eingeben.“ Vier maskierte Ziffernfelder plus klickbarer Ziffernblock. Darunter die Zeile „Aktion: Lockdown gegen SpielerX, Akte 2026-LCK-0007“ (die Aktion wechselt je nach Auslöser).
- Zustände: falsche PIN (`0000`) lässt den Dialog rot blinken und zählt mit, nach 3 Fehlversuchen erscheint „Gesperrt für 30 Sekunden“ mit Countdown.
- Erscheint beim Öffnen von ARCHIV\_2026.exe (einmal pro Sitzung), beim Öffnen der Schubladen LOCKDOWN und PERSONEN sowie vor Lockdown, Rollback und Inventar-Eingriffen.

**9.4 In-Game-Verifizierung (Stufe 3)**

- Dialog „IN-GAME-BESTÄTIGUNG“: „Gib im Minecraft-Chat ein:“ und darunter groß `/auth 482913`. Ein ablaufender Zeitbalken (60 s), die Statuszeile „Warte auf Bestätigung vom Spielserver…“ mit animierter Sanduhr.
- Nach 4 s (Mock) erscheint „Bestätigt“ mit grünem Haken und die Aktion läuft weiter. Zeitüberschreitung zeigt „Code abgelaufen“ mit „Neuen Code anfordern“. Button Abbrechen.

**9.5 Desktop**

- Hintergrund je Theme. Icon-Raster links (Rasterweite 90 px) mit allen Programmen der Fenster-Registry (Tabelle am Anfang von Abschnitt 9, Symbole aus Abschnitt 6) und dem Papierkorb. Klick markiert, Doppelklick öffnet, ein Aufziehrahmen wählt mehrere aus, Icons lassen sich ziehen und rasten im Raster ein.
- Kontextmenü Desktop: Anordnen, Aktualisieren, Eigenschaften. Kontextmenü Icon: Öffnen, Eigenschaften, Umbenennen (nicht verfügbar). Unten rechts ein dezentes Wasserzeichen „VAULT-OS 95 // EICHENHAIN“.

**9.6 Taskleiste und Startmenü**

- Taskleiste (30 px hoch): Start-Button, Schaltflächen offener Fenster (aktives gedrückt) und rechts der Tray. Im Tray: der Theme-Umschalter als Dreier-Segmentschalter mit eigenen Symbolen und Tooltips (Realistisch, Aquarell, Pixel), der Lautsprecher (Klick öffnet Lautstärkeregler mit Stumm), die Alarmglocke mit Zähler 3 (öffnet ALARME.log), die LED „DB: ONLINE“ mit Tooltip „Mock-Verbindung“ und die Uhr (Mock-Zeit ab 19:20:00, 24 Stunden, Tooltip „Montag, 07.12.2026“).
- Startmenü: vertikaler Balken mit „VAULT-OS 95“. Einträge mit Untermenüs, die bei Hover nach rechts aufklappen: Programme (gruppiert in Ermittlung, Server, System), Dokumente (zuletzt geöffnete Akten), Einstellungen, Suchen (öffnet DNA\_SUCHE), Hilfe, Abmelden, Herunterfahren.

**9.7 Fenster-Manager und Systemdialoge**

- Fenster lassen sich an der Titelleiste ziehen, über 8 Griffe in der Größe ändern, minimieren (fliegt in 150 ms zur Taskleiste), maximieren (auch per Doppelklick auf den Titel) und schließen. Neue Fenster kaskadieren, inaktive Titelleisten sind ausgegraut, Mindestgrößen gelten, ein Fenster lässt sich nie ganz aus dem Bild ziehen.
- Systemdialoge: Info, Warnung, Fehler, Frage (Ja, Nein, Abbrechen), Fortschritt („Akten werden geladen…“), „Diese Funktion ist in der Vorschau nicht verfügbar.“, das Banner „Verbindung zum Server getrennt“ und der Hinweis „Bildschirm zu klein“ unter 1280×720.

**9.8 ARCHIV\_2026.exe (Fensterhülle der 3D-Szene)**

- Standardgröße 1100×720. Menüleiste (Datei, Ansicht, Hilfe), Werkzeugleiste mit Zurück-Button, Jahr-Auswahl und Suchfeld „Aktenzeichen oder Item-ID“ (die Eingabe `88492` öffnet die Schublade 2026 und hebt die Akte hervor). Statusleiste mit Aktenzeichen, Seite x von y und Theme. Inhalt ist die 3D-Szene aus Abschnitt 10.

**9.9 DNA\_SUCHE.exe**

- Oben die Suchzeile (Item-ID, Spieler, Koordinaten, Zeitraum, Button Suchen). Links die Trefferliste (Aktenzeichen, Item, letzter Besitzer, Status aktiv oder zerstört), rechts Karteireiter.
- Reiter Lebenslinie: eine Item-Karte (selbst gezeichnete Pixel-Eisenschaufel mit Verzauberungsglanz, Haltbarkeitsbalken 241/250, DNA, Erstzeitpunkt) und ein vertikaler Zeitstrahl mit farbigen Knoten für jede Station aus Abschnitt 5 (Zeit in Millisekunden, Akteur, Ort, Slots). Checkboxen „Chat einblenden (±2 Minuten)“, „Zeugen einblenden“, „Laufweg auf Karte“.
- Reiter Charge: Baumansicht für `#BATCH-4410` mit Tochter-Charge und Mengen. Reiter Karte: Mini-Karte mit dem Weg.
- Ein Klick auf einen Knoten öffnet das Ereignis-Fenster „EREIGNIS-AKTE #99402 – ITEM-TRANSFER“ mit Zeit, Verdächtiger (Ping, Gamemode), Vorgang, Position mit Blickrichtung, Personen in Sichtweite und „Nachfolgendes Ereignis (+2,1 s)“. Buttons „Akte öffnen“ (springt ins Archiv) und „Replay erzeugen“.

**9.10 ONLINE\_TRACKER.exe**

- Eingabe: Datum (Standard 07.12.2026) und Uhrzeit `hh:mm:ss` oder ein Zeitfenster von bis (Auswahl Zeitpunkt oder Zeitfenster), Button Abfragen.
- Kopfzeile „SERVER-PRÄSENZ-PROTOKOLL // 07.12.2026 – 17:20:00 bis 17:20:59“. Ergebnisliste mit gezeichneten Statuspunkten (grün online, gelb JOINED, rot LEFT) und den Spalten Spieler, Status, seit oder um, aktiv bis, Details. Darunter ein Zeitband von 00:00 bis 24:00 mit einem Balken je Spieler und einer senkrechten Marke bei der Abfragezeit. Ein Klick auf das Band setzt die Zeit.
- Leerer Zustand: „Keine Spieler im gewählten Zeitraum online.“ Mock-Daten aus Abschnitt 5.

**9.11 LOCKDOWN.exe**

- Links die Liste der Spieler online (Skin-Kopf, Name, Gamemode, Welt und Koordinaten, Ping). Rechts das Lockdown-Panel: Auswahl „An Ort und Stelle einfrieren“ oder „In Verhörraum versetzen“, Checkboxen (Bewegung, Abbauen, Enderperlen und Befehle gesperrt; Verhör-Chat isolieren; Anti-Combat-Log aktiv), Freitext „Grund“ und der Button „LOCKDOWN AUSLÖSEN“. Er öffnet den PIN-Dialog, dann die In-Game-Verifizierung, dann erscheint ein rotes Banner „SpielerX – LOCKDOWN AKTIV seit hh:mm:ss“.
- Unten Reiter: Verhör-Chat (Verlauf mit Eingabezeile), Anti-Combat-Log (Statuskarte mit Leave 00:41:55, Inventar gesperrt, NPC-Klon, Rejoin 00:44:03, sofort wieder im Lockdown) und Protokoll (`2026-LCK-0007`). Button „Lockdown aufheben“ mit Bestätigung.
- Zustände: kein Spieler gewählt (Button deaktiviert), Lockdown aktiv, aufgehoben. Die Uhrzeit im Banner stammt von der Mock-Uhr beim Auslösen; der historische Fall 2026-LCK-0007 (00:36:10) erscheint nur im Protokoll-Reiter und im Archiv.

**9.12 CHAT\_INTERCEPT.log**

- Konsolenoptik. Filterzeile mit Spieler, Zeitraum, Checkboxen Chat, Voice, System und Suchfeld mit Treffermarkierung. Zeilen farbig je Spieler. `[VOICE]`-Zeilen zeigen nur Metadaten (Dauer, wer in Hörweite war) mit kleinem Pegelbalken, keine Audiowiedergabe. Ein Klick auf einen Zeitstempel springt visuell in die zugehörige Akte. Quelle ist das Chat-Protokoll aus Abschnitt 5 plus etwa 60 Füllzeilen.

**9.13 Replay-Fenster**

- Siehe Abschnitt 11. Standardgröße 1280×760 mit Vollbild-Button. Es öffnet sich aus der Akte, aus DNA\_SUCHE und aus KARTE.exe.

### P1: Erweiterte Fenster (die gewünschten Extras)

Diese Fenster gehören zum Auftrag und werden nach den P0-Fenstern gebaut (Etappenplan in Abschnitt 14). Es gelten dieselben Regeln: nur Mock-Daten, nicht angeschlossene Aktionen öffnen `notAvailable`.

**Gemeinsame Mock-Basis für P1 und P2**

- Mock-Jetzt ist Montag, 07.12.2026, 19:20:00. Die Taskleistenuhr startet dort und läuft in Echtzeit weiter. Alle live wirkenden Anzeigen (Konsole, Graphen, Alarme, „zuletzt gesehen vor …“) rechnen mit dieser Mock-Uhr, nie mit der echten Zeit.
- Online sind 5 von 20 Plätzen: SpielerX (seit 17:20:30, Oberwelt 14, 70, -41, Ping 38 ms) und die Statisten Tannenzapfen, LavaLisa, Nebelwolf und KupferKarl. Offline sind SpielerA (zuletzt 17:44:19), SpielerY (zuletzt 17:20:30, Connection Lost), SpielerZ (zuletzt 18:31:47) und ADMIN\_01 (zuletzt 18:10:04). Das deckt sich mit den Online-Tracker-Daten aus Abschnitt 5.
- Es gibt 14 Spieler: die 5 Hauptfiguren und 9 frei erfundene Statisten (Tannenzapfen, LavaLisa, Nebelwolf, KupferKarl, FelsFritz, Brotkrume, BlockBäcker, Moosmann77, PixelPilz). Sie erhalten Mock-UUIDs, prozedurale Skins, Beitrittsdaten und Spielzeiten aus dem Seed. Namensähnlichkeiten mit echten Konten sind Zufall.
- Die 8 Personenakten der Schublade PERSONEN: `2026-PER-0025` Tannenzapfen, `0026` LavaLisa, `0027` Nebelwolf, `0028` KupferKarl, `0029` SpielerA, `0030` SpielerY, `0031` SpielerX, `0032` SpielerZ. ADMIN\_01 ist Personal und hat keine Personenakte.
- Gebannt ist Moosmann77. Verwarnt sind SpielerX (07.12.2026, Akte `2026-LCK-0007`) und FelsFritz.

**9.14 SERVER\_PANEL.exe (Konsole, Ressourcen, Dateien, Backups, Zeitpläne)**

- Kopfleiste: Servername `EICHENHAIN`, Statuslampe (ONLINE grün pulsierend, STARTET gelb, STOPPT orange, OFFLINE grau, ABGESTÜRZT rot), Version „Paper 1.21.4 (Mock)“, Laufzeit „3 Tage 14:22:07“ (zählt hoch), Spieler 5/20, TPS 19,9, RAM 5,1 von 8,0 GB, CPU 38 %. Buttons Start, Stopp, Neustart und Kill (rot, doppelte Bestätigung). Stopp, Neustart und Kill verlangen die PIN.
- Der Serverzustand ist global. Stopp läuft über „STOPPT …“ (Konsolenzeilen „Saving worlds“, „Closing server“) auf OFFLINE, Start über „STARTET …“ (Zeilen bis „Done“) zurück auf ONLINE. Bei OFFLINE zeigen Live-Listen in anderen Fenstern (LOCKDOWN, SPIELER, KARTE) den Leerzustand „Server offline“, und das Tray-Symbol wird rot.
- Reiter links: Konsole, Ressourcen, Dateien, Backups, Zeitpläne.
- **Konsole:** Monospace-Ausgabe (höchstens 500 Zeilen, Auto-Scroll mit Pfeil „Zum Ende“). Farben: INFO hell, WARN gelb, ERROR rot, Chat türkis, Zeilen des Plugins `[VaultLog]` in der Akzentfarbe. Alle 1 bis 4 Sekunden kommt eine neue Zeile aus einem seed-basierten Pool mit mindestens 40 Vorlagen (Beitritte, Chat der Statisten, Speichermeldungen, ein seltener Tick-Rückstand, `[VaultLog]`-Meldungen wie „3 Container-Zugriffe protokolliert“). Eingabezeile mit Verlauf (Pfeiltasten) und Tab-Vervollständigung für `list`, `say`, `lockdown`, `dna`, `vanish`, `rollback`, `inspect`, `auth`. Ein Befehl erscheint als `> befehl`, nach 200 bis 400 ms folgt eine vorbereitete Antwort (`list` → „Es sind 5 von 20 Spielern online: …“), alles andere antwortet „Befehl in der Vorschau nicht ausgeführt.“ Oben ein Filter (Text, Stufe) und die Buttons Leeren, Pause und Herunterladen (notAvailable).
- **Ressourcen:** vier Liniendiagramme (CPU in %, RAM in MB mit Limit-Linie bei 8192, TPS mit Soll 20, Spieleranzahl), Zähler für Netzwerk ein und aus (KB/s), geladene Chunks und Entities sowie die Tabelle der Welten (`world`, `world_nether`, `world_the_end` mit Größe, Chunks, Entities). Das Fenster zeigt 4 Minuten, alle 2 Sekunden kommt ein Punkt dazu, Hover zeigt ein Fadenkreuz mit den Werten. Die Diagramme werden selbst als SVG gezeichnet.
- **Dateien:** Pfadleiste, Baum links, Liste rechts (Name, Größe, Geändert, Rechte). Mock-Struktur: `world/`, `world_nether/`, `world_the_end/`, `plugins/VaultLog/` (mit `config.yml` und `data.db`), `logs/` (mit `latest.log` und `2026-12-06-1.log.gz`), `backups/`, `crash-reports/`, `server.properties`, `ops.json`, `whitelist.json`, `paper-global.yml`. Rechtsklick: Öffnen, Umbenennen, Löschen, Herunterladen (alles außer Öffnen führt zu `notAvailable`). Doppelklick auf Textdateien öffnet den Editor, Doppelklick auf `.dat` den NBT-Editor.
- **Editor** (eigenes Fenster „EDITOR – config.yml“, 720×520): Zeilennummern, Syntaxfarben für YAML und Properties, Statusleiste „Zeile 12, Spalte 8 · UTF-8“. Speichern verlangt die PIN und führt zu `notAvailable`. Der Inhalt der `config.yml` entspricht der Vorschau aus 9.20.
- **NBT-Editor** (eigenes Fenster „NBT – 7c1e5a90….dat“, 780×560): Baum mit Typ-Symbolen (Compound, Liste, Byte, Short, Int, Long, Float, Double, String, Arrays), aufklappbar, rechts ein Wert-Editor mit Feld, Typ und Rückgängig. Beispiel ist die Spielerdatei von SpielerX: `Pos` (14.0, 70.0, -41.0), `Health` 20.0f, `foodLevel` 20, `XpLevel` 17, `playerGameType` 0 und eine `Inventory`-Liste mit mindestens 8 Einträgen, darunter eine Diamantspitzhacke mit dem Unterbaum `PublicBukkitValues` → `vaultlog:dna` = `DNA-60417`. Eine Änderung färbt den Eintrag gelb und zeigt „Ungespeicherte Änderungen“. Speichern verlangt die PIN und führt zu `notAvailable`.
- **Backups:** Tabelle mit Name, Zeitpunkt, Größe, Typ (Auto, Manuell) und Status. Sechs Zeilen: täglich von `backup-2026-12-07-0300.zip` (1,84 GB) zurück bis zum 02.12., dazu ein manuelles `vor-rollback-test.zip`. „Jetzt sichern“ zeigt einen Fortschrittsbalken über 5 Sekunden und fügt eine Zeile `…-manuell` hinzu. „Wiederherstellen“ zeigt Warnung, PIN und /auth und führt zu `notAvailable`. Hinweiszeile „Aufbewahrung: 20 Backups oder 30 Tage“ mit Link zu EINSTELLUNGEN, Reiter Protokollierung.
- **Zeitpläne:** drei Zeilen mit Schalter: Backup 03:00, Datenbereinigung 03:30, Neustart 04:00 (Chat-Warnung 5 und 1 Minute vorher). „Neu“ führt zu `notAvailable`.

**9.15 SPIELER.exe (Spielerliste und Personalakten)**

- Links die Liste mit Suchfeld und Filterchips (Alle 14, Online 5, Offline 9, Gebannt 1, Verwarnt 2). Zeile: Skin-Kopf, Name, Statuspunkt, Rollenmarke (Administrator, Spieler) und „online seit 17:20“ oder „zuletzt vor 2 h“. Sortierbar nach Name, zuletzt gesehen und Spielzeit.
- Rechts die Personalakte mit Kopfzeile (Skin-Büste, Name, UUID mit Kopier-Button, Status, Rolle) und dem Button „Akte im Archiv öffnen“, der zur Personenakte springt (nur wenn eine existiert, siehe Mock-Basis).
- Reiter **Übersicht:** erster und letzter Beitritt, Spielzeit gesamt, Anzahl Sitzungen, Client-Version, letzter Ort mit Button „Auf Karte zeigen“, Schalter „Watchlist“. Die IP-Adresse steht maskiert (`•••.•••.•••.•••`), „Anzeigen“ verlangt die PIN und zeigt dann eine Adresse aus dem Dokumentationsbereich `203.0.113.x`. Fußzeile: „Personenbezogene Daten. Jeder Zugriff wird protokolliert.“
- Reiter **Inventar:** bettet die Ansicht aus 9.17 ein.
- Reiter **Sitzungen:** Tabelle mit Beitritt, Verlassen, Dauer, Welt und Grund (Quit, Timed out, Kick, Lockdown-Verlassen). Die Daten des 07.12.2026 stimmen mit dem Online-Tracker überein.
- Reiter **Verwarnungen und Notizen:** Karten in zeitlicher Folge mit Typ-Marke (Verwarnung, Notiz, Mute, Ban), Datum, Autor und Text. Das Formular „Notiz hinzufügen“ legt lokal eine Karte an, die bis zum Neuladen bleibt. Verwarnung, Mute und Ban verlangen die PIN und führen zu `notAvailable`.
- Reiter **Akten:** Karten der verknüpften Aktenzeichen mit Button „Öffnen“. Reiter **Statistik:** Balken der Spielzeit der letzten 14 Tage und Kennzahlen (abgebaute und platzierte Blöcke, Chat-Nachrichten, Tode, geöffnete Container) als eigene SVG-Diagramme.
- Feste Werte für SpielerX: erster Beitritt 14.09.2026, Spielzeit 63 h 12 min, 41 Sitzungen, Verwarnung vom 07.12.2026 (Akte `2026-LCK-0007`), Watchlist an, aktuelle Sitzung seit 17:20:30 (Spawn 12, 68, -45, Client 1.21.4). Verknüpfte Akten: `2026-ITM-88492`, `2026-LOG-0412`, `2026-LCK-0007`, `2026-PER-0031`. Für SpielerA, SpielerY und SpielerZ gelten die Rollen aus der Figurentabelle, alle übrigen Werte kommen aus dem Seed.

**9.16 KARTE.exe (2D-Karte und Laufwege)**

- Kartenfläche mit selbst erzeugtem Gelände (Rauschen mit Wald, Wiesen, Fluss, Berg und einigen Gebäuden), Mock-Ausschnitt von X -340 bis 260 und Z -100 bis 260. Er enthält alle Orte aus Abschnitt 5: Spawn (12, -45), Truhe (122, -40), Mineneingang (141, -22), Verhörraum (200, 200) und die letzte Position von SpielerY (-310, 205). Zoom mit dem Mausrad (0,5 bis 8 Pixel pro Block), Verschieben mit gedrückter Maustaste, Doppelklick zentriert.
- Statusleiste unter der Karte: Cursor-Koordinate, Chunk und Biom, zum Beispiel „X 141  Z -22  Chunk (8, -2)  Wald“. Oberhalb die Reiter Oberwelt, Nether und Ende (die beiden letzten zeigen „Keine Daten in der Vorschau“).
- Ebenen (Schalter links): Spieler live, Laufwege, Ereignisse, Container, Redstone-Falle, Lockdown und Verhörraum, Zeugenradius (128-Blöcke-Kreis um den gewählten Punkt), Chunk-Gitter, Koordinatengitter, Beschriftungen.
- Höhenwahl: Oberfläche, „Y 12 (Tunnel)“ und „Y -8 (Nische)“. Y 12 zeigt Tunnel, Kolbentür (X 144, Z -14), Stolperdraht (X 147, Z -14), Kammer (X 150 bis 155, Z -14 bis -9) und Lava (X 153, Z -10) im Grundriss. Y -8 zeigt die Lauscher-Nische (X 146, Z -16) und den Redstone-Schacht (X 146, Z -15).
- Rechtes Panel: Spielerauswahl mit Farbpunkten (SpielerA bis ADMIN\_01), Schalter „Laufweg anzeigen“ und die Detailkarte zum gewählten Marker (Ereignis, Zeit, Akteur, Koordinaten, Buttons „Akte öffnen“ und „Replay erzeugen“).
- Laufwege sind Linienzüge mit Richtungspfeilen aus den Wegpunkten in Abschnitt 5, die Ereignismarker kommen aus der Ereignistabelle. Unten eine Zeitleiste von 00:25:00 bis 00:44:03 mit Wiedergabe (1x, 2x, 4x), die Spielerpunkte laufen mit. Beim Öffnen ist der Weg des Falls sichtbar.
- Themes: Realistisch als gedämpfte Satellitenkarte mit weichen Schatten, Aquarell als gemalte Karte mit Papierkörnung und Tintenlinien, Pixel als Kachelkarte mit 16 Farben und Gitter. „Karte speichern“ führt zu `notAvailable`.

**9.17 INVENTAR.exe (Inventar-Ansicht)**

- Kopfzeile: Spielerauswahl (Standard SpielerX) und Zeitpunkt-Auswahl: „Live (19:20:00)“, „Beim Beitritt 17:20:30“, „00:30:12.337 nach Entnahme“ (Eisenschaufel in Hotbar-Slot 4) und „00:33:42.540 nach Aufheben“ (bei SpielerY, Eisenschaufel in Inventar-Slot 12). Für andere Spieler erscheinen passende Mock-Zeitpunkte.
- Hauptbereich: Hotbar (9 Slots), Inventar (27), vier Rüstungs-Slots, Zweithand und ein Reiter „Endertruhe“. Items sind selbst gezeichnete Pixel-Icons (20 bis 30 Stück, per Canvas erzeugt, keine Mojang-Texturen). Items mit DNA tragen eine goldene Ecke, Stapel zeigen die Menge und einen schmalen Chargenstreifen.
- Hover-Tooltip: Name, Verzauberungen, Haltbarkeit, DNA und „Erstmals gesehen 00:25:00.118 (SpielerA)“. Ein Klick wählt den Slot, rechts erscheint das Detailpanel mit den Buttons „Zeitleiste öffnen“ (öffnet DNA\_SUCHE mit dem Item) und „Mit Snapshot vergleichen“ (Diff-Ansicht, neue Items grün, fehlende rot).
- Die Eingriffe „Item entfernen“, „Item geben“ und „Inventar leeren“ (rot, mit Warnsymbol) sind nur bei „Live“ eines online befindlichen Spielers aktiv, verlangen PIN und /auth und führen zu `notAvailable`. Snapshots sind schreibgeschützt („Snapshot, nur Lesen“).
- Zustände: Spieler offline (nur Snapshots wählbar), Snapshot fehlt („Für diesen Zeitpunkt wurde kein Inventar gesichert.“), Laden.

**9.18 ROLLBACK.exe (Weltänderungen rückgängig machen)**

- Oben ein rotes Warnband: „Ein Rollback verändert die Welt. Vorher wird ein Backup erstellt.“ Formular links: Zeitraum (von, bis), Region (X, Y, Z jeweils von bis, Button „Aus Karte wählen“ öffnet KARTE.exe im Auswahlmodus), Spielerfilter (alle oder Auswahl), Aktionsarten als Checkboxen (Blöcke abgebaut, Blöcke platziert, Zustandsänderungen, Container-Inhalte, Explosionen) und der vorgewählte Schalter „Backup vor Rollback erstellen“.
- Voreinstellung als Beispiel: 07.12.2026, 00:33:00 bis 00:34:00, Region (140, -8, -20) bis (155, 14, -8), alle Spieler, alle Aktionsarten. „Vorschau“ liefert nach 600 ms die Zeile „6 Änderungen in 2 Chunks“ und diese Tabelle:

| Zeit | Block | Position | Änderung | Quelle |
| --- | --- | --- | --- | --- |
| 00:33:11.300 | Stolperdraht | 147, 12, -14 | ruhend → ausgelöst | SpielerX |
| 00:33:11.350 | Redstone-Leitung | 146, 2, -15 | aus → an | Redstone |
| 00:33:12.100 | Redstone-Lampe | 146, -6, -17 | aus → an | Redstone |
| 00:33:14.200 | Hebel | 146, -7, -17 | aus → an | SpielerZ |
| 00:33:14.250 | Redstone-Leitung | 146, -7, -16 | aus → an | Redstone |
| 00:33:15.904 | Kolben (Kolbentür) | 144, 12, -14 | eingefahren → ausgefahren | Redstone |

- Neben der Tabelle eine Schichtansicht mit Y-Regler: die betroffenen Blöcke als farbige Kacheln, links vorher, rechts nachher. „Rollback ausführen“ (rot) verlangt PIN und /auth, zeigt den Fortschritt „Blöcke werden wiederhergestellt …“ und danach „Rollback abgeschlossen: 6 Blöcke wiederhergestellt (Vorschau).“ 30 Sekunden lang erscheint der Button „Rückgängig machen“.
- Zustände: leere Auswahl („Keine Änderungen im gewählten Bereich.“), Bereich zu groß (Warnung ab 100 000 Blöcken), Server offline (Button deaktiviert).

**9.19 FORUM (VAULT-BROWSER)**

- Fensterrahmen „VAULT-BROWSER – EICHENHAIN-Forum“ mit Zurück, Vor, Neu laden, Startseite, Adressleiste (`http://forum.eichenhain.lan/`) und Lesezeichenleiste (Forum, Regeln, Hilfe). Es gibt nur einen Tab. Die Seite ist eine kleine, selbst entworfene Forum-Oberfläche im aktiven Theme (kein Nachbau einer bestehenden Forensoftware), die Fußzeile nennt „VAULT-FORUM 0.1 (fiktiv)“.
- Kopf: Banner „EICHENHAIN Community“, Suchfeld, Anmeldestatus „Angemeldet als ADMIN\_01 (Administrator)“ und Navigation (Start, Regeln, Mitglieder, Meldungen, Staff).
- Startseite: Bereichsliste mit Zählern (Themen, Beiträge) und letztem Beitrag. Bereiche: Ankündigungen (nur Staff schreibt; Themen „Serverregeln (Stand 01.12.2026)“ angepinnt und „Wartung am Dienstag um 04:00“), Allgemeines („Vorstellungsrunde“, „Wer baut am Marktplatz mit?“), Bauprojekte („Mein Hafen“ mit prozedural gezeichneten Platzhalterbildern), Handel und Märkte („Suche Diamanten, biete Eisenbarren“), Meldungen und Beschwerden (sichtbar für Autor und Staff), Ban-Einsprüche und Staff-Bereich (Schloss-Symbol, nur Administratoren: „Dienstplan“, „Lockdown-Protokoll 2026-LCK-0007“).
- Bereichsansicht: Themenliste mit Titel, Autor, Antworten, Aufrufen und letztem Beitrag, Marken (angepinnt, geschlossen, neu) und Seitenzahlen („Seite 1 von 3“). Themenansicht: Beiträge mit Skin-Kopf, Name, Rollenmarke, Beitragszahl, Datum, Text und Signatur sowie den Buttons Zitieren, Melden und Antworten. Die Moderationsleiste (Anpinnen, Schließen, Verschieben, Löschen) führt zu `notAvailable`. Der Antwort-Editor hat eine Werkzeugleiste (Fett, Kursiv, Zitat, Code, Liste), „Absenden“ hängt lokal einen Beitrag mit der Mock-Jetzt-Zeit an, der bis zum Neuladen bleibt.
- Story-Thema: im Bereich Meldungen und Beschwerden „Eisenschaufel aus meiner Truhe verschwunden“ von SpielerA, 07.12.2026 01:12, Marke „In Bearbeitung“. Beiträge: SpielerA schildert den Verlust (Eisenschaufel mit Effizienz II aus der eigenen Truhe), ADMIN\_01 antwortet um 01:20 „Danke für die Meldung. Die Akte ist angelegt, wir melden uns.“, SpielerA bedankt sich um 01:31. Über dem Thema steht ein Staff-Kasten (nur für Administratoren): „Verknüpfte Akte: `2026-ITM-88492`“ mit dem Button „Akte öffnen“, der ARCHIV\_2026.exe öffnet.
- Weitere Seiten: Profil (Skin, Rang, Beitragszahl, Mitglied seit), Mitgliederliste (14 Spieler), „Neues Thema“, „Melden“-Dialog mit Grund-Auswahl, Suchergebnisse mit Treffermarkierung und die Fehlerseite „404 – Seite nicht gefunden“ im Theme-Stil.
- Mindestens 12 Mock-Themen mit kurzen, familienfreundlichen deutschen Texten, Autoren aus den 14 Spielern. Bilder sind prozedurale Platzhalter, keine fremden Screenshots.

**9.20 EINSTELLUNGEN.exe (Einstellungen und Rechte)**

- Layout: links eine senkrechte Reiterliste (Radar und Replay, Item-DNA, Protokollierung, Sicherheit, Lockdown, Darstellung und Ton, Rollen und Rechte, config.yml), rechts der Inhalt. Eine feste Leiste unten zeigt „Keine Änderungen“ oder „3 ungespeicherte Änderungen“ und die Buttons Verwerfen, Standardwerte und Speichern. Speichern verlangt in den Reitern Sicherheit, Lockdown und Rollen und Rechte die PIN und zeigt danach „Gespeichert (Vorschau)“. Die Werte bleiben für die Sitzung erhalten.
- Bedienelemente: Schalter, Zahlenfelder mit Stepper und Bereichsprüfung (außerhalb des Bereichs rote Umrandung und Hinweis), Slider, Chip-Listen und Dropdowns. Jede Einstellung hat Beschriftung, Kurzhilfe (Tooltip) und darunter in kleiner Monospace-Schrift ihren Schlüssel. Gesperrte Einstellungen zeigen ein Schloss und eine Begründung im Tooltip.
- Schlüssel, Standardwerte und Bereiche der Reiter Radar und Replay (`radar`, `replay`, `voice`), Item-DNA (`dna`), Protokollierung (`logging`, `retention`), Sicherheit (`security`) und Lockdown (`lockdown`) stehen in dieser `config.yml`. Dieselbe Datei erscheint im Reiter config.yml und im Plugin-Skelett (Abschnitt 13). Die Kommentare nennen den zulässigen Bereich, das Wort „gesperrt“ markiert Schalter, die sich nicht ändern lassen.

```yaml
# VaultLog 0.1.0 – config.yml (Standardwerte)
server-name: EICHENHAIN

radar:
  horizontal-chunks: 8         # 1–16, entspricht 128 Blöcken
  vertical-chunks: 2           # 0–8, nach oben und unten, entspricht 32 Blöcken; wer außerhalb steht, wird gedämpft gelistet und zählt nicht als Zeuge
  include-staff: true          # Personal im Radar anzeigen
  mark-vanished: true          # unsichtbare Personen als VANISHED kennzeichnen

replay:
  window-before-seconds: 60    # 10–300
  window-after-seconds: 60     # 10–300
  sample-interval-ms: 250      # 50–1000
  max-duration-minutes: 30     # 1–120
  voice-range-blocks: 48       # 8–128, nur für die Anzeige

voice:
  log-metadata: true           # nur Metadaten: wer, wann, wie lange, wer in Hörweite
  record-audio: false          # gesperrt: Tonaufnahmen sind nicht vorgesehen (Rechtslage AT/EU)

dna:
  enabled: true
  tag-non-stackables: true
  lazy-tagging: true           # Markierung erst bei der ersten Interaktion
  batch-stackables: true       # stapelbare Items als Chargen mit Mengen protokollieren
  hopper-aggregate-seconds: 5  # 1–60
  watch-materials: [DIAMOND, NETHERITE_INGOT, ELYTRA, ENCHANTED_GOLDEN_APPLE, SHULKER_BOX, TOTEM_OF_UNDYING]

logging:
  join-leave: true
  chat: true
  commands: true
  container-access: true
  block-changes: true
  movement: true
  inventory-snapshots: true
  inventory-snapshot-interval-minutes: 5   # 1–60

retention:
  chat-days: 180               # 7–730
  movement-days: 30            # 1–365
  block-log-days: 90           # 7–365
  inventory-snapshot-days: 14  # 1–90
  backups-keep: 20             # 1–100
  backups-max-age-days: 30     # 1–365
  case-files: forever          # gesperrt: Akten bleiben bestehen

security:
  two-factor: true             # gesperrt
  ingame-confirmation: true    # /auth bei kritischen Aktionen
  pin-length: 4                # 4–8
  pin-max-attempts: 3          # 1–10
  pin-lock-seconds: 30         # 10–600
  session-timeout-minutes: 15  # 5–240
  audit-log: true              # gesperrt, kann nicht abgeschaltet werden

lockdown:
  default-mode: freeze         # freeze oder interrogation-room
  interrogation-room: {world: world, x: 200, y: 80, z: 200}
  blocked: [movement, block-break, ender-pearl, commands]
  isolate-chat: true
  anti-combat-log: true
  npc-clone-seconds: 300       # 10–600
  auto-release-minutes: 0      # 0–1440, 0 = nie
```

- Reiter Sicherheit zeigt zusätzlich die Tabelle „Aktive Sitzungen“ (ADMIN\_01, dieses Gerät, jetzt; ADMIN\_01, Büro-PC, 07.12.2026 00:21, abgelaufen) mit dem Button „Beenden“, den Block „2FA einrichten“ (selbst gezeichnetes, nicht scanbares Muster und ein Code-Feld) und die Chip-Liste „IP-Freigabe“ (leer, Hinweis „Keine Einschränkung“).
- Reiter Darstellung und Ton gilt nur für die Oberfläche und steht nicht in der `config.yml`: drei Theme-Karten mit Vorschau (Realistisch, Aquarell, Pixel), ein Klick schaltet live um (derselbe Mechanismus wie der Tray-Schalter), Master-Lautstärke (Standard 0,4, wie der Regler im Tray, Abschnitt 7) plus Schalter „Ton an“, 3D-Qualität (Auto, Hoch, Mittel, Niedrig; Abschnitt 12), Schalter „Reduzierte Bewegung“ (aus der Systemeinstellung vorbelegt), Schriftgröße (100, 110, 125 %) und Sprache (Deutsch aktiv, Englisch ausgegraut mit „bald“). Die Werte liegen im Browser-Speicher (`localStorage`, in try/catch).
- Reiter config.yml: die Datei oben als Monospace-Ansicht mit Zeilennummern und Syntaxfarben, live aus den aktuellen Werten erzeugt, geänderte Zeilen gelb hinterlegt, Button „Kopieren“ und der Hinweis „Die Datei wird in der Vorschau nicht geschrieben.“
- Reiter Rollen und Rechte: Rollenkarten mit Mitgliederzahl, darunter die Matrix. Ein Klick auf eine Zelle schaltet das Recht um, geänderte Zellen erhalten einen farbigen Rahmen, die Spalte Administrator ist gesperrt. Darunter die Zuordnungstabelle (Name, Rolle als Dropdown): ADMIN\_01 Administrator, Nebelwolf Ermittler, Tannenzapfen Moderator, LavaLisa Beobachter. Rechte mit Warnstufe „hoch“ tragen ein Warndreieck und verlangen beim Speichern eine zusätzliche Bestätigung.

| Recht | Schlüssel | Administrator | Ermittler | Moderator | Beobachter | Warnstufe |
| --- | --- | --- | --- | --- | --- | --- |
| Akten lesen | `archive.view` | ✓ | ✓ | ✓ | ✓ | – |
| Schublade PERSONEN | `archive.personen` | ✓ | ✓ | – | – | – |
| Schublade LOCKDOWN | `archive.lockdown` | ✓ | ✓ | – | – | – |
| DNA-Suche und Online-Tracker | `dna.search` | ✓ | ✓ | ✓ | ✓ | – |
| Spieler und Karte ansehen | `players.view` | ✓ | ✓ | ✓ | ✓ | – |
| Chat-Intercept | `chat.view` | ✓ | ✓ | ✓ | – | – |
| Voice-Metadaten | `voice.meta` | ✓ | ✓ | – | – | – |
| Replay erzeugen | `replay.generate` | ✓ | ✓ | – | – | – |
| Lockdown auslösen | `lockdown.use` | ✓ | ✓ | – | – | hoch |
| Inventar ansehen | `inventory.view` | ✓ | ✓ | ✓ | – | – |
| Inventar ändern | `inventory.edit` | ✓ | – | – | – | hoch |
| Rollback ausführen | `rollback.run` | ✓ | – | – | – | hoch |
| Vanish und Silent Chest | `vanish.use` | ✓ | ✓ | ✓ | – | – |
| Konsole benutzen | `console.use` | ✓ | – | – | – | hoch |
| Server steuern | `server.control` | ✓ | – | – | – | hoch |
| Dateien und NBT bearbeiten | `files.edit` | ✓ | – | – | – | hoch |
| Backups verwalten | `backups.manage` | ✓ | – | – | – | hoch |
| Forum moderieren | `forum.moderate` | ✓ | – | ✓ | – | – |
| Einstellungen ändern | `settings.edit` | ✓ | – | – | – | – |
| Rechte bearbeiten | `roles.edit` | ✓ | – | – | – | hoch |
| Audit-Log lesen | `audit.view` | ✓ | ✓ | – | – | – |

**9.21 ADMIN\_TOOLS.exe (Werkzeuge und Audit-Log)**

- Zwei Reiter: Werkzeuge und Audit-Log. Fußzeile: „Angemeldet als ADMIN\_01. Alle Aktionen werden im Audit-Log festgehalten.“
- Reiter Werkzeuge als Kartenraster (2 × 3), jede Karte mit Titel, Erklärung, Zustand und Aktion:
  - **Vanish:** Schalter EIN oder AUS, „Unsichtbar für Spieler, Beitritts- und Austrittsmeldungen unterdrückt, im Radar als VANISHED markiert.“ Befehl `/vanish` mit Kopier-Button.
  - **Silent Chest:** Schalter, „Behälter ohne Geräusch und Animation ansehen. Zugriffe werden trotzdem protokolliert.“ Befehl `/silentchest`.
  - **Inspect:** Felder X, Y, Z (oder „Aus Karte“) und Button „Block abfragen“. Das Ergebnis ist der Verlauf des Blocks (Zeit, Spieler, Aktion, vorher → nachher). Beispiel für 122, 64, -40: 00:28:10.502 SpielerA legt ein Item in Truhen-Slot 12, 00:30:12.337 SpielerX entnimmt Truhen-Slot 12. Befehl `/inspect`.
  - **Inventar ansehen:** Spielerauswahl und Button „INVENTAR.exe öffnen“.
  - **Beobachten und teleportieren:** Spielerauswahl, „Beobachten“ und „Zu Spieler teleportieren“ (beide verlangen die PIN und führen dann zu `notAvailable`).
  - **Rundnachricht:** Textfeld mit Zeichenzähler (256) und Button „An alle senden“ (`notAvailable`).
- Reiter Audit-Log: Tabelle mit Zeit, Akteur, Aktion und Ziel, filterbar nach Akteur, neueste Zeile oben, insgesamt mindestens 14 Zeilen (die festen Zeilen unten, der Rest aus dem Seed). Geheimnisse wie der `/auth`-Code oder die PIN stehen nie im Log. Der Reiter hat keine Löschfunktion.

| Zeit | Akteur | Aktion | Ziel |
| --- | --- | --- | --- |
| 07.12.2026 19:15:06 | ADMIN\_01 | Anmeldung am Web-Panel (2FA bestätigt) | – |
| 07.12.2026 03:00:12 | System | Backup erstellt (1,84 GB) | – |
| 07.12.2026 01:04:10 | ADMIN\_01 | Verwarnung ausgesprochen | SpielerX |
| 07.12.2026 01:02:48 | ADMIN\_01 | Lockdown aufgehoben | SpielerX, `2026-LCK-0007` |
| 07.12.2026 00:36:40 | ADMIN\_01 | In den Verhörraum versetzt | SpielerX |
| 07.12.2026 00:36:10 | ADMIN\_01 | Lockdown ausgelöst | SpielerX, `2026-LCK-0007` |
| 07.12.2026 00:36:07 | ADMIN\_01 | In-Game-Bestätigung (Stufe 3) | – |
| 07.12.2026 00:36:02 | ADMIN\_01 | Sicherheits-PIN bestätigt (Stufe 2) | – |
| 07.12.2026 00:21:14 | ADMIN\_01 | Anmeldung am Web-Panel (2FA bestätigt) | – |

**9.22 ALARME.log (Alarm-Feed und Benachrichtigungen)**

- Layout im Stil eines Chat-Programms: links Kanäle (#alle, #item-alarm, #redstone-falle, #lockdown, #combat-log, #sicherheit, #system) mit Ungelesen-Zählern, in der Mitte der Feed (älteste oben, neueste unten, Auto-Scroll), rechts Filter (Kritisch, Warnung, Hinweis, Info als Checkboxen), Suchfeld und die Schalter „Ton“ und „Benachrichtigungen“.
- Jeder Alarm ist eine Karte mit farbigem Streifen links (rot kritisch, orange Warnung, gelb Hinweis, blau Info), Titel, Zeit, Feldern (Spieler, Item, Ort, Aktenzeichen) und den Buttons „Akte öffnen“, „Replay“ und „Als gelesen markieren“ (Replay nur bei Item-, Fallen-, Lockdown- und Combat-Log-Alarmen).
- Fester Mock-Feed am 07.12.2026:

| Zeit | Kanal | Stufe | Titel | Felder |
| --- | --- | --- | --- | --- |
| 00:30:12 | #item-alarm | Kritisch | Wertgegenstand von Nicht-Besitzer entnommen | `#DNA-88492`, SpielerX, Truhe (122, 64, -40), `2026-ITM-88492` |
| 00:33:11 | #redstone-falle | Warnung | Falle ausgelöst | Stolperdraht (147, 12, -14), SpielerX |
| 00:36:10 | #lockdown | Kritisch | Lockdown ausgelöst | SpielerX, durch ADMIN\_01, `2026-LCK-0007` |
| 00:38:40 | #item-alarm | Warnung | Item in Lava zerstört | `#DNA-88492`, (153, 11, -10), letzter Besitzer SpielerY |
| 00:41:55 | #combat-log | Kritisch | Verlassen während des Lockdowns | SpielerX, Inventar gesperrt, NPC-Klon |
| 00:44:03 | #combat-log | Hinweis | Wiedereintritt, sofort wieder im Lockdown | SpielerX |
| 03:00:12 | #system | Info | Backup erfolgreich | 1,84 GB |
| 17:20:30 | #sicherheit | Hinweis | Watchlist-Spieler beigetreten | SpielerX, Spawn (12, 68, -45) |
| 17:20:30 | #system | Info | Verbindung getrennt (Timed out) | SpielerY, letzte Position (-310, 70, 205) |
| 19:09:31 | #system | Warnung | TPS-Einbruch | 14,2 TPS für 38 Sekunden |

- Die drei neuesten Karten (19:09:31 und die beiden von 17:20:30) sind ungelesen. Der Zähler an der Tray-Glocke (3) folgt dem Feed, „Alle als gelesen markieren“ setzt ihn auf 0.
- „Test-Alarm auslösen“ in der Werkzeugleiste fügt eine neue Karte hinzu (Kritisch, „Test-Alarm (Vorschau)“), erhöht den Zähler, spielt einen Sound aus Abschnitt 7 (Kritisch: Fehlerdialog, Warnung und Hinweis: Info-Dialog) und zeigt einen Toast.
- Toasts: Neue Alarme erscheinen als Karte über dem Tray (rechts unten, 320 px breit, farbiger Streifen, Titel, eine Zeile, Buttons „Öffnen“ und „×“), höchstens 3 gleichzeitig, 6 Sekunden sichtbar, Hover pausiert den Timer. Ein Rechtsklick auf die Glocke schaltet „Nicht stören“ (keine Toasts, keine Töne). Alle Toast-Varianten folgen dem Theme.

### P2: Politur und Kleinfenster

P2 wird gebaut, wenn alle P0- und P1-Fenster fertig und verifiziert sind. Nichts hiervon darf Zeit aus P0 oder P1 abziehen.

**9.23 Kleinfenster und Extras**

- **PAPIERKORB** (520×380): Listenansicht mit drei gelöschten Mock-Dateien (`alte_notizen.txt`, `entwurf_regeln.doc`, `test_lockdown.log`, jeweils mit Größe und „gelöscht am“). Wiederherstellen und Endgültig löschen führen zu `notAvailable`, „Papierkorb leeren“ zeigt eine Bestätigung und danach den Leerzustand „Der Papierkorb ist leer.“, das Desktop-Icon wechselt auf das leere Symbol.
- **EIGENSCHAFTEN** (Dialog, 380×460): Reiter Allgemein und Details für ein Desktop-Icon oder eine Datei mit Typ, Ort, Größe, Version, Erstellt und Geändert (Mock).
- **ÜBER VAULT-OS 95** (Dialog, 440×360): Logo, „Version 0.1.0 (Vorschau)“, Servername, die Zeile „Alle Daten in dieser Vorschau sind erfunden.“ und der Button „Lizenzen“, der die Liste der verwendeten Pakete und Schriften mit Lizenznamen öffnet (aus `package.json` und den Schrift-Paketen erzeugt, Abschnitt 3).
- **HILFE.hlp** (760×520): links ein Themenbaum (Erste Schritte, Akten lesen, Item-DNA verstehen, Replay bedienen, Themes und Töne, Tastenkürzel, Fehlerbehebung), rechts der Text mit je ein bis zwei kurzen deutschen Absätzen und Bildplatzhaltern. F1 öffnet das Thema des aktiven Fensters.
- **NOTIZBLOCK** (560×420): schlichtes Textfenster mit Menü (Datei, Bearbeiten, Format). Der Text bleibt für die Sitzung erhalten, Speichern führt zu `notAvailable`.
- **TASK-MANAGER** (geöffnet per Rechtsklick auf die Taskleiste, 560×440): Liste der offenen Fenster mit Status „läuft“ und Speicher (Mock), der Button „Task beenden“ schließt das Fenster. Zweiter Reiter Leistung mit vier Kurzdiagrammen (CPU, Speicher, Bilder pro Sekunde der Oberfläche, 3D-Auslastung).
- **Bildschirmschoner** nach 120 Sekunden ohne Eingabe, jede Eingabe beendet ihn, Schalter im Reiter Darstellung und Ton (Standard an). Realistisch: langsam schwebende Aktenordner-Silhouetten auf dunklem Grund. Aquarell: Tintentropfen, die zu Mustern verlaufen. Pixel: wandernde Schlüssel auf einem Raster. Eigene Entwürfe, keine bekannten Bildschirmschoner nachbauen.
- **Blauer Bildschirm** als Easter Egg: der Konsolenbefehl `crash` im Server-Panel oder fünf schnelle Klicks auf das Logo im Über-Dialog zeigen einen eigenen Fehlerbildschirm „VAULT-OS 95 – Ein schwerwiegender Fehler ist aufgetreten“ mit erfundenem Code `0xE1C4E488`. Jede Taste startet neu (Boot-Sequenz aus 9.1). Pro Theme eigene Gestaltung (Realistisch klassisch blau, Aquarell als blaue Lasur, Pixel als Textmodus).
- **Desktop-Widget „Server-Status“** (optional): kleine Karte oben rechts auf dem Desktop mit Statuslampe, Spieler 5/20, TPS und Alarmzähler. Rechtsklick auf den Desktop blendet sie ein oder aus.

**9.24 Querschnittsregeln für alle Fenster**

- **Zustände:** Jedes datengetriebene Fenster hat Laden (Skeleton im Theme-Stil, 150 bis 600 ms durch den MockProvider), Normal, Leer (eigener Text mit kleiner Zeichnung) und Fehler (Fehlerdialog mit „Erneut versuchen“). Für die Entwicklung erzwingt der URL-Parameter `?state=loading`, `?state=empty` oder `?state=error` den Zustand aller geöffneten Fenster, damit sich jeder Zustand per Screenshot prüfen lässt. Der Parameter ist nur im Entwicklungsmodus aktiv.
- **Tastatur:** logische Tab-Reihenfolge, sichtbarer Fokus je Theme, Esc schließt das oberste Menü oder den obersten Dialog, Enter bestätigt, Pfeiltasten steuern Menüs, Listen und die Zeitleisten. App-Kürzel: `Alt+W` wechselt zum nächsten Fenster, `Alt+Q` schließt das aktive, `Alt+M` minimiert es, `F1` öffnet die Hilfe. Kürzel, die Browser oder Betriebssystem reservieren (Alt+Tab, Alt+F4, Strg+Alt+Entf), werden nicht belegt.
- **Barrierefreiheit:** Alle Icon-Buttons haben `aria-label`, Fenster tragen `role="dialog"` mit `aria-labelledby` auf die Titelleiste. Text erreicht in allen Themes ein Kontrastverhältnis von mindestens 4,5:1 (Aquarell: dunkle Tinte auf hellem Papier, nie Text auf Farbverläufen ohne Unterlage). `prefers-reduced-motion` ersetzt Fensteranimationen, Bootsequenz, Seitenblättern und bewegte Shader durch Einblenden oder Standbilder. Mindestschriftgröße 12 px, im Pixel-Theme 14 px.
- **Texte und Formate:** Alle sichtbaren Texte stehen in `i18n/de.ts`, nichts ist hartkodiert. Dezimalzahlen in Texten und Kennzahlen mit Komma („19,9 TPS“, „1,84 GB“), Koordinaten und Zeitstempel mit Punkt wie im Spiel („152.14, 12.00, -11.88“, „00:33:40.412“). Aktenzeichen `JAHR-KÜRZEL-NNNN` und `JAHR-KÜRZEL-NNNNN`, Item-IDs `#DNA-NNNNN`, Chargen `#BATCH-NNNN-QTYnn`.
- **Fensterverhalten:** Position und Größe bleiben pro Sitzung erhalten, Neuladen stellt den Standard wieder her. Es darf höchstens ein ARCHIV\_2026-Fenster und ein REPLAY-Fenster gleichzeitig offen sein (WebGL-Kontexte, siehe Abschnitt 12), ein zweiter Versuch fokussiert das vorhandene Fenster.

## 10. 3D-Archiv (Aktenschrank)

Das Fenster ARCHIV\_2026.exe (9.8) zeigt eine 3D-Szene mit React Three Fiber: ein abgedunkeltes Büro mit Stahl-Aktenschrank und Schreibtisch. Man zieht Schubladen auf, nimmt Ordner heraus, legt sie auf den Schreibtisch und blättert durch die Seiten. Alles wird prozedural aus Boxen, abgerundeten Boxen und Planes gebaut, es gibt keine Modelldateien. Materialien und Post-Processing je Theme stehen in Abschnitt 12.

**10.1 Szene und Kameras** (1 Einheit = 1 Meter, alle Werte sind Richtwerte, die fein justiert werden dürfen)

| Objekt | Aufbau |
| --- | --- |
| Raum | Boden, Rückwand und linke Wand (5 × 3 m), keine Decke im Bild, bewusst dunkel mit Vignette |
| Aktenschrank | 0.75 breit, 1.50 hoch, 0.62 tief, bei x = -0.55. Vier Schubladen von oben nach unten: 2025, 2026, PERSONEN, LOCKDOWN. Stahlblech mit abgerundeten Kanten (Radius 0.006), Etikettenhalter mit Schild je Schublade, Griffmulde, Schloss |
| Schublade | Front 0.70 × 0.34, Innenraum 0.64 × 0.30 × 0.52 mit Hängeschienen. Auszug: Peek 0.08, offen 0.46 |
| Ordner | 0.235 breit, 0.30 hoch, Rücken 0.012, Reiter 0.07 breit am Oberrand mit Etikett (Aktenzeichen und Kurztitel). Farbe je Schublade: 2025 graubeige, 2026 manila, PERSONEN blau, LOCKDOWN rot |
| Trennkarten | 0.34 hoch mit großem Reiter, nur in Schublade 2026 (ITEM-DNA, LOG & CHAT) |
| Schreibtisch | 1.40 × 0.70, Höhe 0.75, bei x = 0.75, z = 0.35. Darauf eine Schreibunterlage 0.60 × 0.40 (Landefläche der Ordner), Lampe, Stifthalter, Stempel und Stempelkissen als Deko |
| Licht | Neonröhre (RectAreaLight, kühl, im Realistisch-Theme mit seltenem Flackern), Schreibtischlampe (SpotLight, warm), schwaches Füllicht. Schatten werfen nur Schrank, Schreibtisch und Ordner (Schattenkarte 1024) |
| Monitor (P2) | CRT auf dem Schreibtisch mit dem Bildschirmschoner des Themes (9.23) |

Kamera: Perspektive, FOV 38°. Vorgaben (Position → Ziel): Übersicht (0.1, 1.3, 3.0) → (0.1, 0.8, 0). Schublade: 0.9 m vor der Front, 0.45 m über der Schubladenoberkante, 40° nach unten auf die Mitte der Schublade. Schreibtisch (0.75, 1.25, 1.15) → (0.75, 0.78, 0.35). Lesen: 0.45 m senkrecht über der Doppelseite. Übergänge dauern 700 ms (easeInOutCubic). In der Übersicht darf man leicht umschauen (OrbitControls begrenzt auf ±25° seitlich und ±12° vertikal, Zoom 2.2 bis 3.6 m), in den anderen Presets ist die Kamera fest.

**10.2 Schrankfüllung (37 Ordner)**

| Schublade | Ordner | Hauptakten |
| --- | --- | --- |
| 2025 (10) | `2025-ITM-71204`, `-71873`, `-72560`, `-73011`, `-73644`, `-74102`, `2025-LOG-0188`, `-0231`, `-0305`, `-0342` | keine |
| 2026 (14) | Trennkarte ITEM-DNA: `2026-ITM-80512`, `-81644`, `-84930`, `-86217`, `-88492`, `-89105`, `-90337`. Trennkarte LOG & CHAT: `2026-LOG-0388`, `-0401`, `-0412`, `-0419`, `2026-CHT-0077`, `-0081`, `-0090` | `2026-ITM-88492`, `2026-LOG-0412` |
| PERSONEN (8) | `2026-PER-0025` bis `2026-PER-0032`, Zuordnung zu den Spielern wie in 9.15 | `2026-PER-0031` (SpielerX) |
| LOCKDOWN (5) | `2026-LCK-0003` Lockdown FelsFritz (Verdacht auf Griefing), `-0004` Moosmann77 (Ban-Vorbereitung), `-0005` Brotkrume (Fehlalarm), `-0006` PixelPilz (Combat-Log-Test), `-0007` SpielerX (Item-Diebstahl) | `2026-LCK-0007` |

Die Ordner stehen von links nach rechts aufsteigend sortiert, die Hauptakten liegen also mitten in der Schublade. Die vier Hauptakten sind voll ausgearbeitet (10.5), alle anderen entstehen aus Vorlagen: `mock/archive.ts` erzeugt je Akte Titel, Status und 3 bis 6 Seiten aus dem Seed. Jede Akte hat ein Deckblatt, dazu passende Typen (ITM: Item-DNA-Spur und Koordinaten, LOG: Tatort, Radar und Chat, CHT: Chat, PER: Personenakte, LCK: Ablaufprotokoll). Keine zwei Akten haben denselben Titel.

**10.3 Zustandsautomat**

| Zustand | Auslöser | Animation | Ton (Abschnitt 7) |
| --- | --- | --- | --- |
| OVERVIEW | Start, Esc aus der Schublade | Kamera in der Übersicht, alle Schubladen zu | keiner |
| DRAWER\_PEEK | Hover auf eine Schubladenfront | Schublade fährt 0.08 heraus (200 ms), Front hebt sich 0.01, Etikett leuchtet | Schublade rollen (kurz, leise) |
| DRAWER\_OPEN | Klick auf die Front | Auszug auf 0.46 (700 ms, easeOutCubic), Kamera zum Schubladen-Preset, eine andere offene Schublade schließt gleichzeitig | Schublade rollen (voll, mit Klirren am Ende) |
| FOLDER\_HOVER | Maus über Ordner oder Reiter, Pfeiltasten | Ordner kippt 14° nach vorn und hebt sich 0.04 (150 ms), Nachbarn weichen 2 mm aus, Tooltip mit Aktenzeichen, Titel, Datum, Status | Ordner heben und ablegen (leise) |
| FOLDER\_FLY | Klick oder Enter | Ordner fliegt im Bogen (Scheitel +0.25, 900 ms) liegend auf die Schreibunterlage, Kamera zum Schreibtisch-Preset | Ordner heben und ablegen |
| FOLDER\_OPEN | Ende von FOLDER\_FLY | Deckel klappt um die linke Kante auf (600 ms), erste Doppelseite. Beim ersten Öffnen einer Akte pro Sitzung fährt der Stempel VERTRAULICH ein (350 ms) | Stempel (nur beim ersten Mal) |
| PAGE\_FLIP | Ziehen an der Seitenecke, Klick auf die Ecke, Pfeiltasten, Leertaste | Seite rollt um den Rücken (650 ms, beim Ziehen folgt sie der Hand) | Blättern |
| FOLDER\_CLOSE | Esc, Button „Ordner zurücklegen“ | Deckel schließt (450 ms), Ordner fliegt zurück in die Schublade (800 ms), danach DRAWER\_OPEN | Ordner heben und ablegen |
| DRAWER\_CLOSE | Esc in DRAWER\_OPEN, Klick neben den Schrank | Schublade schließt (600 ms), Kamera zur Übersicht | Schublade rollen (kurz) |
| SEARCH\_HIGHLIGHT | Eingabe im Suchfeld (9.8) mit genau einem Treffer | Kamera zur Schublade, Schublade öffnet, der Treffer-Ordner glüht (Kontur, Puls 1.5 s) und hebt sich 0.03. Enter öffnet ihn (FOLDER\_FLY). Ohne Treffer schüttelt das Suchfeld und zeigt „Keine Akte gefunden“ | Schublade rollen |
| PIN\_GATE | vor dem Öffnen von PERSONEN und LOCKDOWN | PIN-Dialog (9.3) als Overlay, die Szene dahinter wird abgedunkelt und leicht unscharf. Nach Erfolg läuft der gewählte Übergang weiter | keiner |

- Hover und Klick laufen über R3F-Pointer-Events. Schubladenfronten und Reiter haben unsichtbare, etwas größere Trefferflächen, der Cursor wird zur Hand.
- Tastatur: Tab durchläuft Schubladen und dann Ordner, Pfeiltasten wählen Ordner, Enter öffnet, Esc geht eine Ebene zurück, Pfeiltasten und Leertaste blättern, `/` fokussiert die Suche. Die Werkzeugleiste (9.8) bietet zusätzlich eine Auswahl 2025, 2026, PERSONEN, LOCKDOWN, die die Schublade direkt öffnet.
- Während einer Animation wird höchstens ein weiterer Klick vorgemerkt, alle anderen werden verworfen. Ein Klick in den Hintergrund wirkt wie Esc.
- Bei `prefers-reduced-motion` und Qualität „Niedrig“ entfallen Flüge und Curl: Alle Übergänge sind 150-ms-Überblendungen, ein Seitenwechsel ist ein Wechsel mit Überblendung.

**10.4 Seiten, Blättern und Lesbarkeit**

- Datenmodell: `CaseFile { id, drawer, group, title, status, openedAt, pages: PageSpec[] }` und `PageSpec { type, data }`. Die acht Typen aus 10.5 sind eine diskriminierte Union.
- Seitenformat A4 (0.21 × 0.297), Textur 1024 × 1448 px (Qualität Hoch 2048 × 2896, Niedrig 512 × 724), anisotrope Filterung 8. Mindestschrift auf der Textur 26 px, damit der Text im Lesen-Preset etwa 13 px groß erscheint.
- Der geöffnete Ordner zeigt eine Doppelseite: links die Rückseite des vorigen Blatts (beim ersten Blatt die Innenseite des Deckels mit Inhaltsverzeichnis), rechts das aktuelle Blatt. Die Seitenstapel links und rechts wachsen oder schrumpfen um 0.0004 je Blatt.
- Blättern, Hauptlösung: Das Blatt ist eine Plane mit 40 × 2 Segmenten, ein Vertex-Shader biegt sie um eine Rolle (Radius 0.02 bis 0.06, folgt der Zugposition t von 0 bis 1) und dreht sie um den Rücken. Vorder- und Rückseite sind getrennte Materialien. Höchstens 4 Blätter werden gleichzeitig animiert, der Abstand von 0.0004 je Blatt verhindert z-Fighting. Ausweichlösung: SkinnedMesh mit 6 Knochen. Mindestlösung: starre Drehung um den Rücken mit leichtem Bogen.
- Ziehen an der unteren Ecke steuert t direkt. Beim Loslassen vollendet die Seite den Wechsel ab t = 0.4, sonst springt sie zurück. Pfeiltasten und Klick auf die Ecke spielen die Animation in 650 ms ab.
- Lesen: Doppelklick auf eine Seite oder der Button „Lupe“ fährt zum Lesen-Preset. Der Button „Lesemodus (Text)“ zeigt dieselbe Seite als HTML mit Überschriften und Tabellen, mit echter Textauswahl und für Screenreader. Beide Ansichten lesen dieselben `PageSpec`-Daten.

**10.5 Die acht Seitentypen**

| Nr. | Typ | Inhalt | Quelle und Besonderheiten |
| --- | --- | --- | --- |
| 1 | Deckblatt | Aktenzeichen groß, Titel, Status (OFFEN oder GESCHLOSSEN), Datum, zuständig ADMIN\_01, Stempel VERTRAULICH (rot, -8°), Strichcode-Muster | Variante „Vermerk“ am Aktenende mit Abschlusstext und Verweisen auf Nebenakten |
| 2 | Item-DNA-Spur | Kopf mit `#DNA-88492`, Eisenschaufel, Effizienz II, Haltbarkeit 241/250, darunter ein senkrechter Zeitstrahl: Herstellung 00:25:00.118, Truhe 00:28:10.502, Entnahme 00:30:12.337, Drop 00:33:40.412, Aufheben 00:33:42.540, Lava 00:38:40.200 | Ereignistabelle in Abschnitt 5, Knoten farbig nach Akteur |
| 3 | Koordinaten und Slot-Verlauf | Tabelle mit Zeit, Ort (X, Y, Z), Slot-Wechsel und Blickrichtung, daneben Kompassrose und Höhenbalken | zum Beispiel Truhen-Slot 12 → Hotbar-Slot 4 (Yaw 135°, Pitch 35°). Das Tabellenlayout dient auch für Sitzungsübersichten |
| 4 | Tatort-Datensatz | Welt, Region, Chunk, Tageszeit, Wetter (Mock), Spieler in der Nähe, Mini-Grundriss und der Button \[3D-TATORT-REPLAY GENERIEREN\] | Grundriss aus den Schlüsselorten in Abschnitt 5 (Truhe, Mine, Kammer X 150 bis 155, Z -14 bis -9) |
| 5 | Zeugen-Radar | Tabelle mit Spieler, Entfernung, Sichtlinie, Status samt den Tags aus Abschnitt 5, daneben ein Radar-Scope mit Ringen bei 32, 64, 96 und 128 Blöcken, einem grünen Ring bei 48 Blöcken (Stimmreichweite) und gedämpften Punkten für Personen außerhalb des Höhenfensters | beide Radar-Tabellen aus Abschnitt 5 |
| 6 | Redstone- und Fallenprotokoll | Zeitstrahl 00:33:11.300 bis 00:33:15.904 (Stolperdraht, Lampe, Hebel, Kolbentür) mit Dauer 4.604 s und Schaltplan-Skizze des Schachts (X 146, Z -15) | dient auch als Layout für Ablaufprotokolle (Lockdown, Anti-Combat-Log) |
| 7 | Chat-Protokoll | Zeilen im Schreibmaschinen- oder Konsolenlook, `[VOICE]`-Zeilen nur mit Metadaten | Chat-Protokoll in Abschnitt 5, Verhör-Chat für den Lockdown |
| 8 | Personenakte | Foto (Skin-Büste, offscreen aus dem prozeduralen Skin gerendert), Name, UUID, Beitritt, Spielzeit, Verwarnungen, Notizen, verknüpfte Akten, Unterschriftszeile | Daten aus 9.15 |

Seitenplan der vier Hauptakten:

| Akte | Seiten |
| --- | --- |
| `2026-ITM-88492` (9) | 1 Deckblatt, 2 Item-DNA-Spur, 3 Koordinaten und Slot-Verlauf, 4 Tatort-Datensatz (Truhe 122, 64, -40), 5 Zeugen-Radar (Entnahme 00:30:12.337), 6 Redstone- und Fallenprotokoll, 7 Chat-Protokoll (00:28:00 bis 00:34:00), 8 Tatort-Datensatz (Kammer und Lava), 9 Vermerk |
| `2026-LOG-0412` (6) | 1 Deckblatt, 2 Tatort-Datensatz (Drop 152.14, 12.00, -11.88), 3 Koordinaten und Slot-Verlauf (Drop und Aufheben), 4 Zeugen-Radar (Drop 00:33:40.412), 5 Chat-Protokoll (00:33:00 bis 00:34:00), 6 Vermerk |
| `2026-LCK-0007` (6) | 1 Deckblatt, 2 Tatort-Datensatz (151.0, 12.0, -10.5), 3 Ablaufprotokoll (PIN 00:36:02, In-Game-Bestätigung 00:36:07, Lockdown 00:36:10.000, Verhörraum 00:36:40.000), 4 Chat-Protokoll (Verhör-Chat), 5 Ablaufprotokoll Anti-Combat-Log (Verlassen 00:41:55.320, Wiedereintritt 00:44:03.118), 6 Vermerk |
| `2026-PER-0031` (4) | 1 Deckblatt, 2 Personenakte SpielerX, 3 Sitzungen und Verwarnungen (Tabellenlayout), 4 Verknüpfte Akten und Notizen |

**10.6 Textur-Generator**

- `pages/render.ts` hat je Seitentyp eine Zeichenfunktion (`drawCover`, `drawDnaTrail` und so weiter). Gemeinsame Helfer in `pages/layout.ts` (Textumbruch, Tabellen, Linien, Stempel, Kopf- und Fußzeile mit Seitenzahl) sorgen dafür, dass alle Typen zusammenpassen. Nur die Tokens aus `theme/pageTokens.ts` wechseln je Theme: Papier, Tinte, Akzent, Schriften (die Theme-Schriften aus Abschnitt 6) und Linienstil.
- Realistisch: cremeweißes Papier (#f3efe4) mit feinem Faserrauschen, leichten Falz- und Lochungsschatten, gedruckter Text in Schreibmaschinen- und Grotesk-Schrift, roter Stempel mit unregelmäßiger Deckkraft. Seed-basierte Deko wie Kaffeering oder Büroklammer, nie über Text.
- Aquarell: Papier mit Aquarellkörnung, Text in Tinte (Dunkelblau oder Sepia) mit leichtem Zittern (0.6 px, schwankende Grundlinie), freihändige Linien (Pfade mit Rauschen versetzt), farbige Waschflächen hinter Überschriften (Verlauf plus Rauschmaske), Stempel als Farbklecks mit weichen Rändern.
- Pixel: Zeichnen in 256 × 362 px mit `NearestFilter`, Palette aus 4 Farben (Papier #c8c8b8, Tinte #101018, Rot #b01818, Blau #2030a0), 8-Bit-Schrift, harte Rahmen von 2 px, Schatten als Dithering.
- Schriften sind vor dem Zeichnen geladen (`document.fonts.ready`). Texturen sind `CanvasTexture` mit `colorSpace = SRGBColorSpace`, Mipmaps an (im Pixel-Theme aus).
- Cache: LRU mit 24 Seiten je Theme. Die sichtbare Doppelseite hat Vorrang, die nächsten zwei Blätter werden vorgezeichnet, ältere Texturen mit `dispose()` freigegeben. Beim Themewechsel werden sichtbare Seiten sofort neu gezeichnet, die übrigen im Leerlauf (höchstens 2 pro Frame), die Überblendung dauert 300 ms.
- Test: Die Route `/styleguide/pages` zeigt alle 8 Seitentypen in allen 3 Themes als Raster (Playwright-Screenshot `docs/screenshots/pages-<theme>.png`).

**10.7 Overlay, Replay-Button und Fallbacks**

- HTML-Overlay über der Szene: Brotkrumen „Archiv › 2026 › ITEM-DNA › 2026-ITM-88492 › Seite 3 von 9“, Buttons „Zurück“ (eine Ebene), „◀ Seite“, „Seite ▶“, „Lupe“ und „Lesemodus (Text)“. Der Ordner-Tooltip zeigt Aktenzeichen, Titel, Datum und Status. Unten eine ausblendbare Tipp-Leiste („Mit / suchen, mit den Pfeiltasten blättern“).
- Der Button \[3D-TATORT-REPLAY GENERIEREN\] steht auf dem Tatort-Datensatz und fest in der Fußleiste, aber nur bei Akten mit Replay (`2026-ITM-88492`, `2026-LOG-0412`, `2026-LCK-0007`). Ein Klick zeigt den Dialog „Replay wird erzeugt …“ mit Fortschrittsbalken über 3 s und den Stationen „Positionen laden“, „Blöcke rekonstruieren“, „Kameras vorbereiten“ und öffnet danach REPLAY.exe (Abschnitt 11) mit dem Zeitfenster der Akte. „Akte exportieren (PDF)“ führt zu `notAvailable`.
- Ohne WebGL oder bei sehr schwacher Hardware zeigt das Fenster „3D ist auf diesem Gerät nicht verfügbar.“ und eine 2D-Listenansicht (Schubladen als Reiter, Ordner als Zeilen, Seiten im Lesemodus). Die Entscheidung trifft die Qualitätsstufe aus Abschnitt 12.
- Lebenszyklus: Die Szene rendert nur, solange das Fenster sichtbar und nicht minimiert ist (`frameloop="demand"`, Abschnitt 12). Beim Schließen werden Geometrien, Materialien und Texturen mit `dispose()` freigegeben.

**10.8 Prüfung**

- Playwright-Screenshots in allen 3 Themes nach `docs/screenshots/archiv-<theme>-<zustand>.png`: Übersicht, Schublade 2026 offen, Ordner im Hover, geöffneter Ordner mit Deckblatt und Stempel, Seite 5 (Radar) im Lesen-Preset, Blättern mitten in der Bewegung, Suche nach `88492`.
- Alle 37 Ordner sind erreichbar, die vier Hauptakten haben alle Seiten aus 10.5, 30 schnelle Öffnen-und-Schließen-Durchläufe lassen weder Fehler in der Konsole noch dauerhaft steigenden Speicher zurück.

## 11. 3D-Tatort-Replay (REPLAY.exe)

REPLAY.exe (1280 × 760, mit Vollbild-Button) spielt den Fall als 3D-Rekonstruktion ab: eine kleine Blockwelt, drei animierte Hauptfiguren, fünf Kameras, eine Zeitleiste mit Ereignismarken und ein Röntgenblick in den Untergrund. Alles kommt aus dem `MockProvider` (`getReplay(caseId)`), nichts wird live berechnet oder gespeichert. Der Code liegt in `web/src/replay3d/` mit den Unterordnern `world/`, `players/`, `choreo/`, `cameras/`, `timeline/`, `hud/`, `panels/`, `fx/` und `fallback2d/`. Orte, Zeiten und Namen sind die aus Abschnitt 5 und gelten verbindlich, die Geometrie der Welt gestaltest du frei, solange diese Orte stimmen. Zeiten erscheinen im Replay als `hh:mm:ss.mmm`. Intern zählt `t` in Millisekunden seit 07.12.2026 00:00:00.000 (00:33:40.412 ist `t = 2020412`).

**11.1 Einstiege und Zeitfenster**

| Einstieg | Wirkung |
| --- | --- |
| Akte (10.7), Button \[3D-TATORT-REPLAY GENERIEREN\] | Nach dem Dialog mit 3 s Fortschritt öffnet sich REPLAY.exe bereits geladen, mit dem Zeitfenster der Akte (Tabelle unten) und eingeschalteter Auto-Regie |
| DNA\_SUCHE (9.9), Ereignis-Fenster, Button „Replay erzeugen“ | Fenster = Ereigniszeit ± 60 s (config `replay.window-before-seconds` und `replay.window-after-seconds`), Playhead auf dem Ereignis, eigene Ladeanzeige (11.9) |
| KARTE (9.16), Detailkarte eines Markers, Button „Replay erzeugen“ | wie DNA\_SUCHE, mit der Zeit des Markers |
| ALARME (9.22), Button „Replay“ bei Item-, Fallen-, Lockdown- und Combat-Log-Alarmen | wie DNA\_SUCHE, mit der Zeit des Alarms. Der Combat-Log-Alarm (00:41:55.320) liegt außerhalb der Mock-Daten und zeigt „Keine Daten“ (11.9) |
| Startmenü, Gruppe Ermittlung | Fall `2026-ITM-88492` im vollen Zeitfenster |

Positionsdaten gibt es nur für 00:30:00.000 bis 00:38:45.000 (525 s, rund 2.100 Samples je Figur). Jedes Replay ist ein Ausschnitt daraus:

| Akte | Zeitfenster | Inhalt |
| --- | --- | --- |
| `2026-ITM-88492` | 00:30:00.000 bis 00:38:45.000 | der ganze Weg der Schaufel von der Truhe bis in die Lava |
| `2026-LOG-0412` | 00:32:40.412 bis 00:34:40.412 | Ereignis 00:33:40.412 ± 60 s: Falle, Kammer, Drop und Aufheben |
| `2026-LCK-0007` | 00:35:10.000 bis 00:37:10.000 | Lockdown 00:36:10.000 ± 60 s: Einfrieren, Serverchat, Versetzen in den Verhörraum |

`openReplay({ caseId, from, to, at, camera, autoDirector })` ist der einzige Einstieg. Ist REPLAY.exe schon offen, wird das Fenster fokussiert, die Titelleiste blinkt einmal und die neuen Parameter ersetzen die alten (nie ein zweites Fenster, siehe 9.24). Ragt ein gewünschtes Fenster über die Daten hinaus, wird es auf 00:30:00 bis 00:38:45 gekürzt. Gibt es keine Überschneidung, zeigt REPLAY.exe den Zustand „Keine Daten“ (11.9).

**11.2 Fensteraufbau (1280 × 760)**

| Bereich | Richtwert | Inhalt |
| --- | --- | --- |
| Titelleiste | 28 px | Symbol, Titel „REPLAY.exe – 2026-ITM-88492 – 00:30:00 bis 00:38:45“, Minimieren, Vollbild, Schließen |
| Werkzeugleiste | 36 px | fünf Kameraknöpfe mit den Ziffern 1 bis 5, Röntgen mit Schieberegler „Schnitt Y“, Auto-Regie, Menüs Ebenen und Qualität, Hilfe |
| Viewport | 950 × 536 | 3D-Szene mit den Overlays der gewählten Kamera, Namensschildern, Chat-Blasen und Meldungen |
| Seitenpanel | 320 px breit | Reiter Ereignisse, Zeugen, Spieler, Marker, Info (11.8) |
| Zeitleiste | 96 px | Lineal, Spuren, Ereignismarken, Playhead (11.7) |
| Transportleiste | 40 px | Transport, Tempo, Schleife, Zeitanzeige (11.7) |
| Statusleiste | 24 px | aktive Kamera, Qualität, Bilder pro Sekunde (nur mit `?debug`), Weltkoordinate unter dem Mauszeiger |

- Vollbild maximiert das Fenster auf die Desktopfläche, Esc oder F stellt es wieder her. Im Vollbild blendet die Taste P das Seitenpanel als Overlay ein und aus.
- Der Viewport passt sich jeder Fenstergröße an (Mindestgröße 900 × 560), Seitenpanel und Leisten behalten ihre Maße. Die Renderauflösung ist Viewportgröße × Pixelverhältnis des Bildschirms, höchstens 2.
- Der Viewport ist eine einzige WebGL-Leinwand. Alles darüber (HUDs, Namensschilder, Chat-Blasen, Meldungen) ist HTML aus den Komponenten in `ui/`, damit die Schrift scharf bleibt und die Themes greifen. Namensschilder und Chat-Blasen werden bei jedem Bild auf Bildschirmkoordinaten projiziert, höchstens 12 gleichzeitig.

**11.3 Dummy-Welt**

Die Welt ist ein Ausschnitt von 68 × 68 × 88 Blöcken (X 104 bis 172, Z -64 bis 4, Y -12 bis 76). `replay3d/world/generate.ts` erzeugt sie beim Öffnen deterministisch aus `seed = 88492`. Sie steht wie ein Diorama im Raum: Von außen sieht man die Erdschichten an den vier Seitenflächen, darüber spannt sich ein Nachthimmel. Alle Orte aus Abschnitt 5 liegen darin. ADMIN\_01 (190, 75, 40) und der Verhörraum (200, 80, 200) liegen außerhalb und kommen nur als Marker vor.

- Gelände: Oberfläche bei Y 63 mit sanften Hügeln (±2 Blöcke, Value-Noise), flach im Umkreis von 6 Blöcken um Hütte und Mineneingang. Schichten von oben: Gras, 3 × Erde, Stein bis Y 0, Tiefenschiefer von Y -1 bis Y -11, unten eine Bodenplatte bei Y -12. Dazu 6 bis 8 Bäume um die Hütte, ein Erdpfad von der Hüttentür zum Mineneingang (über 131.5, -31 und 136, -26), Sterne und ein Halbmond (eigene Pixelgrafik).
- Die Maße der Bauten sind Richtwerte, die Eckpunkte stehen in Abschnitt 5 (Schlüsselorte) und müssen stimmen:

| Ort | Bau und Besonderheiten |
| --- | --- |
| Lagerhütte (X 118 bis 126, Z -44 bis -36) | 9 × 9, Holzwände Y 64 bis 67, Satteldach bis Y 68, Tür in der Südwand (Z -36), zwei Fenster, innen Werkbank (120, 64, -40), Truhe (122, 64, -40) und zwei Fackeln |
| Mineneingang (141, 63, -22) | Treppenschacht mit Holzrahmen, zwei Fackeln und Schild „ALTE MINE“, die erste Stufe liegt einen Block unter der Oberfläche |
| Spiralrampe | Achse X 141, Z -18, Laufradius 4, 3 Blöcke breit um eine Steinsäule, 2,5 Umdrehungen von (141, 63, -22) nach (141, 12, -14), 51 Stufen Gefälle mit flachen Absätzen, Fackel alle 8 Blöcke |
| Tunnel | von (141, 12, -14) nach Osten bis X 149, 3 breit (Z -14 bis -12), 3 hoch (Y 12 bis 14) |
| Kolbentür (144, 12, -14) | zwei Kolben in der Tunnelwand. Offen: eingefahren. Geschlossen: ausgefahren, mit einem Steinblock im Durchgang |
| Stolperdraht (147, 12, -14) | Faden quer durch den Tunnel zwischen zwei Haken in den Wänden |
| Kammer (X 150 bis 155, Z -14 bis -9, Y 12 bis 15) | 6 × 6 × 4 mit Boden bei Y 11, vier Fackeln, Lavabecken 2 × 2 in der Südostecke (X 153 bis 154, Z -10 bis -9, Y 11) |
| Redstone-Schacht (X 146, Z -15, Y -7 bis 12) | 1 × 1 senkrecht, beginnt im hinteren Teil der Nische, oben auf Y 12 nach Westen in der Nordwand des Tunnels (Z -15) bis X 144. Sichtbar nur im Röntgenblick |
| Lauscher-Nische (146, -8, -16) | Hohlraum in Tiefenschiefer (X 145 bis 147, Y -8 bis -6, Z -16 bis -15), Hebel (146, -7, -17) und Redstone-Lampe (146, -6, -17) sitzen in der Nordwand |

- Meshing: Chunks von 16 × 16 × 16 Blöcken, nur sichtbare Flächen, Ambient Occlusion an den Ecken, Blocklicht (0 bis 15) pro Vertex gebacken (Fackel 14, Lava 15, Lampe 12). Je Chunk ein Mesh für opake Blöcke, eines für Glas und Laub und eines für Lava (animierte Kachel). Kleinteile (Fackeln, Hebel, Kolben, Partikel) per Instancing. Budget: höchstens 150.000 Dreiecke für die ganze Welt, Meshing beim Öffnen in unter 400 ms (sonst in einen Web Worker auslagern).
- Textur-Atlas: 16 × 16 Kacheln à 16 px mit 2 px Rand gegen Bluten, rund 28 belegte Kacheln: Gras (oben, Seite), Erde, Stein, Tiefenschiefer, Bodenplatte, Planken, Stamm, Laub, Glas, Truhe (Seite, oben, Front), Werkbank (3), Fackel, Lava (4 Bilder), Lampe aus und an, Hebel, Kolben (Kopf, Seite), Faden, Schild. Jedes Theme zeichnet den Atlas selbst (Abschnitt 12) mit seed-basiertem Rauschen. Keine Mojang-Texturen und keine Nachbauten bekannter Texturen. Für das Replay werden keine Higgsfield-Credits gebraucht: Texturen, Skins, Mond und Sterne entstehen prozedural.
- Licht: Mond als Richtungslicht (kühl, schwach, nur oberirdisch), Hemisphärenlicht als Grundhelligkeit (unter Tage mindestens 25 %, damit nichts schwarz wird), höchstens 8 echte Punktlichter (die jeweils nächsten zur Kamera aus Fackeln, Lava, Lampe und dem Eigenlicht der Figuren), Schatten nur vom Mond (Schattenkarte 2048, nur Qualität Hoch). Nacht, klar, leichter Nebel in der Himmelsfarbe.
- Dach-Fade und Kollision: Das Hüttendach ist ein eigenes Mesh und wird ausgeblendet, sobald eine andere Kamera als POV und Bodycam näher als 10 Blöcke an der Hütte und höher als Y 66 steht. Marker-Kamera und Drohne prallen mit einem Kugeltest (Radius 0.3) an Wänden ab und rücken dann näher ans Ziel, die Freie Kamera fliegt durch alles.

**11.4 Figuren, Item und Effekte**

| Figur | Rolle in der Szene | Skin (prozedural, Abschnitt 5) | Schildfarbe |
| --- | --- | --- | --- |
| SpielerX | Hauptfigur, Verdächtiger | roter Hoodie, schwarze Kapuze | Rot |
| SpielerY | Hauptfigur, Komplize | grünbraune Jacke | Grün |
| SpielerZ | Hauptfigur, Lauscher in der Nische | violette und graue Kleidung | Violett |
| SpielerA | Nebenfigur bei der Hütte mit einfacher Bauschleife | blauer Pullover, weiße Streifen | Blau |
| ADMIN\_01 | nicht in der Szene (Vanish, bei 190, 75, 40 außerhalb des Ausschnitts), nur Radar und Geistermarker | Schwarz mit goldenen Details | Gold |

- Modell: sechs Quader (Kopf 8 × 8 × 8, Körper 8 × 12 × 4, zwei Arme und zwei Beine je 4 × 12 × 4 Einheiten, 1 Einheit = 0.05625 Blöcke, Gesamthöhe 1.8). UV nach dem 64 × 64-Skin-Layout, darüber eine zweite Hüllschicht (Kapuze, Kragen) aus um 6 % größeren Quadern. Augenhöhe 1.62 stehend und 1.27 schleichend. Keine Modelldateien.
- Animation prozedural, ohne Clips. Gangarten: stehen (leichtes Atmen), gehen (4,3 B/s), schleichen (1,3 B/s, Oberkörper 25° nach vorn, Höhe 1.5), sprinten (5,6 B/s, 10° Vorlage, größerer Schwung). Einzelaktionen: Armschwung (0,3 s), Hebel ziehen, Item werfen, Item aufheben (kurzes Bücken), Umschauen (Kopf pendelt ±70° in 3 s), Bauen (Armschwung alle 0,6 s, nur SpielerA), eingefroren (Pose fix, 2 px Zittern mit 6 Hz), versetzt (Auflösen in 0,6 s). Der Beinschwung folgt der tatsächlichen Geschwindigkeit.
- Namensschilder: Name und darunter ein Kürzel der Gangart (STEHT, GEHT, SCHLEICHT, SPRINTET, EINGEFROREN) in der Farbe der Tabelle. Hinter Wänden verschwinden sie, außer die Ebene Namen ist an (11.8).
- Eigenlicht: Jede Figur trägt ein weiches Punktlicht (warm, Reichweite 8 Blöcke), damit der Untergrund lesbar bleibt.
- Item: Die Eisenschaufel ist eine eigene 16 × 16-Pixelgrafik, 1/16 Block dick extrudiert, mit schwachem Cyan-Glanz für Effizienz II. Als Entity dreht sie sich (eine Umdrehung in 3 s), schwebt (±0.05 Blöcke) und trägt das Etikett `#DNA-88492`. In der Hand sitzt sie im rechten Arm der Figur.
- Partikel (kleine Pixel-Quads, höchstens 300 gleichzeitig): Funken am Stolperdraht, Staub an den Kolben, Rauch an der Lava, Auflösewirbel bei der Versetzung, Impulswelle auf der Redstone-Leitung, Schimmer des Lockdown-Käfigs.
- Lockdown-Käfig: 3 × 3 × 3 Blöcke, halbtransparente Wände mit rotem Raster und Scanlinien, Etikett „LOCKDOWN · 2026-LCK-0007“ über dem Kopf, pulsierender Ring am Boden (1 Hz).
- Stimme: Jede Zeile `[VOICE]` erzeugt eine Schallwelle, die sich vom Kopf des Sprechers bis zum Radius `replay.voice-range-blocks` (Standard 48) ausbreitet. Figuren in Hörweite zeigen ein Lautsprecher-Symbol über dem Kopf. Es gibt nie Ton, nur Metadaten: Sprecher, Dauer, Hörer.

**11.5 Choreografie, Ereignisse und Regie**

Bewegungsregeln:

1. `choreo/generate.ts` erzeugt aus den Wegpunkten alle 250 ms ein Sample je Figur (config `replay.sample-interval-ms`): Zeit, X, Y, Z, Yaw, Pitch, Gangart, Einzelaktion. Die Darstellung interpoliert mit 60 Bildern pro Sekunde zwischen den Samples (Positionen linear, Winkel auf dem kürzesten Weg).
2. An jedem Wegpunkt muss die Figur zur angegebenen Zeit bis auf 0.05 Blöcke an der angegebenen Stelle stehen (Test in 11.10).
3. Dazwischen folgt sie einem begehbaren Pfad aus `choreo/paths.ts` (Polylinien): auf dem Gelände geradlinig mit Bogen um die Hütte, in der Mine entlang der Spirale (Bogen um die Achse X 141, Z -18, Radius 4) und des Tunnels. Nie durch Wände.
4. Tempo: Ergibt `v = Weg / Dauer` (Weg ist die horizontale Weglänge, Höhenunterschiede zählen nicht, wie bei den Geschwindigkeiten im Spiel) weniger als 0,8 B/s, steht die Figur zuerst (Idle, Umschauen) und geht so spät los, dass sie in der gewählten Gangart genau zur Zielzeit ankommt. Bei 0,8 bis 1,5 B/s schleicht sie gleichmäßig, bei 1,5 bis 4,3 geht sie gleichmäßig, bei 4,3 bis 5,6 sprintet sie, mehr ist ein Datenfehler. Ein Hinweis in der Spalte Verhalten hat Vorrang: „sprintet“ gilt für die Strecke bis zu seinem Wegpunkt, „läuft zu …“ für die Strecke ab seinem Wegpunkt und „… ab hier“ bis zum nächsten „ab hier“ oder „läuft zu …“ (ein „sprintet“ unterbricht es nur für seine Strecke). Ohne Hinweis entscheidet die Staffelung oben, unter 0,8 B/s geht die Figur.
5. Blick: in Laufrichtung, bei „schaut sich um“ pendelnd, bei Zielen (Truhe, Hebel, Lampe, andere Figur) auf das Ziel.

Die Wegpunkte aus der Tabelle „Bewegungen“ in Abschnitt 5 gelten unverändert. Für das Replay kommen diese hinzu:

| Figur | Zeit | Position | Verhalten |
| --- | --- | --- | --- |
| SpielerX | 00:30:12.337 | 123.5, 64, -38.6 | öffnet die Truhe und nimmt das Item (Blick Nordwest, Yaw 135°, Pitch 35°), danach in der Hand |
| SpielerX | 00:33:55 | 151.0, 12, -10.5 | geht in der Kammer an diese Stelle, bleibt stehen und schaut zu SpielerY |
| SpielerX | 00:36:40.000 | – | wird versetzt und verlässt den Ausschnitt (danach bei 200, 80, 200) |
| SpielerY | 00:33:46 | 153.5, 12, -10.2 | geht neben das Lavabecken zurück und schaut zu SpielerX |
| SpielerY | 00:38:38 | 153.5, 12, -10.2 | dreht sich zur Lava (Yaw -23°, Pitch 40°) |
| SpielerY | 00:38:39.700 | 153.5, 12, -10.2 | wirft das Item (Taste Q), es fällt in das Lavabecken (153, 11, -10) |
| SpielerZ | 00:33:12.100 | 146, -8, -16 | schaut zur Lampe |
| SpielerZ | 00:33:14.200 | 146, -8, -16 | greift zum Hebel (Armschwung) |
| SpielerA | 00:30:00 bis 00:38:45 | 118.0, 64, -52.0 | Bauschleife (Armschwung alle 0,6 s, Blick Nord) |
| ADMIN\_01 | durchgehend | 190, 75, 40 | außerhalb des Ausschnitts, nur Radar und Geistermarker |

Item-Verlauf: bis 00:30:12.337 in der Truhe (Truhen-Slot 12). Bis 00:33:40.412 in der Hand von SpielerX (Hotbar-Slot 4). Bis 00:33:42.540 Entity `#4912` (Wurfbogen 0,6 s, dann liegend und schwebend bei 152.14, 12.00, -11.88). Bis 00:38:39.700 in der Hand von SpielerY (Inventar-Slot 12). Bis 00:38:40.200 im Wurf und Fall. Danach zerstört (Funken, Rauch, Etikett „#DNA-88492 · ZERSTÖRT“ vier Sekunden lang).

Signalweg der Falle: Polylinie vom Hebel (146, -7, -17) über (146, -7, -15) senkrecht hinauf nach (146, 12, -15), dann nach Westen bis (144, 12, -15) und zur Kolbentür (144, 12, -14). Der Stolperdraht (147, 12, -14) speist bei (146, 12, -15) ein, die Lampe sitzt bei (146, -6, -17). Ein Impuls läuft in 0,8 s vom Draht zur Lampe (00:33:11.300 bis 00:33:12.100), der zweite in 1,7 s vom Hebel zur Tür (00:33:14.200 bis 00:33:15.904).

Ereignisse, Szene und Regie. Die Auto-Regie wählt ab jedem Regiepunkt die genannte Kamera (11.6):

| Zeit | Ereignis | Wirkung in der Szene | Regie ab hier |
| --- | --- | --- | --- |
| 00:30:00.000 | Start | SpielerX steht an der Truhe, SpielerA baut hinter der Hütte, SpielerY steht bei 150, 64, -10 und hält Ausschau, SpielerZ lauscht in der Nische | Marker-Kamera auf die Truhe, Abstand 6 Blöcke |
| 00:30:12.337 | Aus Truhe genommen (SpielerX) | Deckel öffnet 0,5 s, das Item fliegt in die Hand von SpielerX, Etikett `#DNA-88492` folgt der Figur | Marker-Kamera näher heran (3 Blöcke) |
| 00:30:34 | Regiepunkt | SpielerX steht noch an der Truhe und sprintet ab etwa 00:30:37 durch die Hüttentür | Drohne auf SpielerX |
| 00:31:20.000 | SpielerX betritt die Mine | Eingang, ab hier schleicht er | Bodycam mit Träger SpielerX |
| 00:32:40 | Regiepunkt | SpielerX steht im Tunnel bei 146, 12, -14 und schaut sich um | POV SpielerX |
| 00:33:11.300 | Stolperdraht ausgelöst (SpielerX) | Funken am Draht, ein Impuls läuft in 0,8 s die Leitung hinab | Freie Kamera mit Röntgen, fester Standpunkt (157, 3, -26) mit Blick auf (146, 2.5, -15.5), FOV 70° |
| 00:33:12.100 | Redstone-Lampe leuchtet | Lampe in der Nische geht an, SpielerZ schaut zur Lampe | bleibt |
| 00:33:14.200 | Hebel umgelegt (SpielerZ) | Armschwung, Hebel kippt, ein roter Impuls läuft in 1,7 s die Leitung hinauf | bleibt |
| 00:33:15.904 | Kolbentür schließt | Kolben fahren in 0,3 s aus, Staub, Stein im Durchgang | bleibt |
| 00:33:19 | Regiepunkt | SpielerX sprintet in die Kammer (bis 00:33:20) | Drohne auf SpielerX |
| 00:33:37 | Regiepunkt | SpielerX schleicht zum Drop-Punkt, SpielerY wartet | POV SpielerY |
| 00:33:40.412 | Item gedroppt (SpielerX) | Wurfbogen 0,6 s, Entity `#4912` landet bei 152.14, 12.00, -11.88 | bleibt |
| 00:33:42.540 | Item aufgehoben (SpielerY) | Item fliegt in 0,25 s zu SpielerY, Pop-Effekt, Etikett „Inhaber: SpielerY“ | bleibt |
| 00:33:46 | Regiepunkt | beide Figuren stehen in der Kammer | Marker-Kamera mit Auto-Orbit um (153, 13, -11), Radius 2.5, Kamerahöhe 14.5, 6° pro Sekunde |
| 00:36:02 | Sicherheits-PIN bestätigt (ADMIN\_01) | Meldung am oberen Rand des Viewports, kein Effekt in der Welt | bleibt |
| 00:36:07 | In-Game-Code bestätigt (ADMIN\_01) | Meldung „Stufe 3 bestätigt“ ohne den Code | Drohne auf SpielerX, Abstand 4 |
| 00:36:10.000 | Lockdown ausgelöst | Käfig baut sich in 0,4 s um SpielerX auf, Banner LOCKDOWN, Ton „Lockdown ausgelöst“, SpielerX friert bei 151.0, 12.0, -10.5 ein | bleibt |
| 00:36:12 | Serverchat: SpielerX wurde von ADMIN\_01 festgesetzt | Banner und Chat-Blase | bleibt |
| 00:36:40.000 | In den Verhörraum versetzt | Käfig fällt in sich zusammen, SpielerX löst sich in 0,6 s auf, Etikett „→ VERHÖRRAUM (200, 80, 200)“ vier Sekunden lang | bleibt |
| 00:36:45 | Regiepunkt | SpielerY steht neben dem Lavabecken | Marker-Kamera auf SpielerY, Abstand 4 |
| 00:38:35 | Regiepunkt | SpielerY dreht sich zur Lava | Bodycam mit Träger SpielerY |
| 00:38:40.200 | Item in Lava zerstört | Item fällt ins Becken, Funken und Rauch, Etikett „#DNA-88492 · ZERSTÖRT“ | bleibt |
| 00:38:45.000 | Ende | Wiedergabe stoppt, Overlay „Ende des Replays“ mit Button „Von vorn“ | – |

- Die Auto-Regie schneidet hart (Überblendung 120 ms). Der Ton „Bodycam an/Kamerawechsel“ erklingt bei einem Schnitt nur, wenn die Wiedergabe läuft.
- Sobald du selbst eingreifst (Taste 1 bis 5, Tab, Maus im Viewport bei Frei- oder Marker-Kamera), schaltet die Auto-Regie ab. D schaltet sie wieder ein, dann gilt ab dem aktuellen Zeitpunkt wieder die Tabelle.
- Beim Springen auf eine beliebige Zeit gilt der letzte Regiepunkt davor. Für die Fenster von `2026-LOG-0412` und `2026-LCK-0007` gilt dieselbe Tabelle, beschnitten auf das Fenster.

**Chat und Stimme im Replay.** Jede Zeile des Chat-Blocks aus Abschnitt 5 erscheint zur angegebenen Zeit als Sprechblase über dem Kopf der Figur (Schrift des Themes, blendet nach 4 s aus, Ebene C). Die Zeile `[VOICE]` von 00:33:05 zeigt keine Blase, sondern die Schallwelle und die Lautsprecher-Symbole aus 11.4 (SpielerX spricht 7 s, in Hörweite sind SpielerY und SpielerZ, Ebene V). Die Zeile `[SERVER]` von 00:36:12 erscheint als Banner am oberen Rand des Viewports. Alle diese Zeilen stehen auch im Reiter Ereignisse (11.8).

**11.6 Kameras**

Es ist immer genau eine Kamera aktiv (Tasten 1 bis 5 oder die Knöpfe der Werkzeugleiste). Kamera 1 bis 3 folgen einem Spieler, Tab wechselt das Ziel. Jede Kamera bringt ihr eigenes Overlay mit, es liegt als HTML über dem Viewport.

| Nr | Kamera | Standpunkt und Bild | Eingaben | Overlay |
| --- | --- | --- | --- | --- |
| 1 | POV | Augenhöhe des Ziels (1,62 stehend, 1,27 schleichend), Blick wie die Figur (Yaw und Pitch aus den Samples), FOV 78°, Kopfwippen beim Gehen (±0,03 Blöcke, beim Sprinten stärker). Die eigene Figur wird nicht gezeichnet, dafür unten rechts der rechte Arm mit dem gehaltenen Item (Armschwung bei Aktionen) | keine, Tab wechselt das Ziel | Fadenkreuz, Hotbar mit 9 Slots (gewählter Slot hervorgehoben, bei SpielerX liegt das Item von 00:30:12.337 bis 00:33:40.412 in Slot 4), oben links „POV · Name · Gangart“ |
| 2 | Bodycam | Kamera „BC-04 // VAULT-CAM“ an der Brust des Ziels (1,15 Blöcke über den Füßen, schleichend 0,95), Blick folgt dem Körper statt dem Kopf (träge, 0,25 s), leichtes Schaukeln beim Gehen, FOV 100° mit Tonnenverzerrung (Stärke 0,35), Vignette, leichte Entsättigung, Körnung | keine, Tab wechselt das Ziel, B schaltet die Nachtsicht (grünlich, Verstärkung ×2, Standard aus) | REC-Punkt blinkt mit 1 Hz, Zeitstempel `07.12.2026 hh:mm:ss.t`, Name des Trägers, Koordinaten live, unten die Bezeichnung „BC-04 // VAULT-CAM“ |
| 3 | Verfolger-Drohne | Versatz (0, +2,4, -5,5) hinter dem Ziel, bezogen auf dessen Laufrichtung (nicht auf den Kopf), Federdämpfung 0,35 s, Kugeltest gegen Wände (Radius 0,3, bei Hindernissen rückt sie näher ans Ziel), FOV 62° | Ziehen: Orbit um das Ziel (Pitch -10° bis 70°), Mausrad: Abstand 2 bis 15 | Kompassband oben (N, O, S, W mit Gradzahl), Infokarte links unten (Name, Gangart, Koordinaten) |
| 4 | Freie Kamera | fliegt ohne Kollision durch die ganze Welt, FOV 70°, startet an der Position der bisherigen Kamera | Capture-Modus: W, A, S, D, E hoch, Q runter, Umschalt ×4, Mausrad ändert das Flugtempo (1 bis 40 B/s, Standard 8) | kleines Fadenkreuz, Koordinaten und Blickwinkel oben links, Tempo, Hinweis zum Capture-Modus |
| 5 | Marker-Kamera | kreist um ein Ziel (Spieler, Item oder Marker) mit festem Fokus, FOV 60° | Ziehen: Orbit, Mausrad: Abstand 2 bis 30, Doppelklick auf einen Marker: Anflug in 700 ms, M: eigener Marker an der Zielposition | Zielname und Abstand, Marker-Pins mit Zeitangabe im Bild |

- Wechsel: Von Hand umgeschaltet wird mit 250 ms Überblendung, Schnitte der Auto-Regie dauern 120 ms. Die Töne dazu stehen in 11.7.
- Capture-Modus (nur Kamera 4): Ein Klick in den Viewport fängt die Maus (Pointer Lock) und die Flugtasten gehören der Kamera. Esc oder ein zweiter Klick löst sie. Außerhalb des Capture-Modus gelten die Tasten aus 11.7. Leertaste, Pfeiltasten, die Ziffern 1 bis 5 und F funktionieren in beiden Modi.
- Röntgenblick (Taste X oder Knopf in der Werkzeugleiste, nur in Kamera 4 und 5): Das Gelände wird zum Geisterbild (etwa 12 % Deckkraft mit Kantenlinien), alle Hohlräume (Rampe, Tunnel, Kammer, Nische, Schacht) leuchten an den Kanten, Spurenobjekte (Item, Truhe, Hebel, Lampe, Redstone-Leitung, Stolperdraht, Kolben) bleiben deckend mit Glanz, Figuren erscheinen als farbige Silhouetten durch alle Wände. Der Regler „Schnitt Y“ (-12 bis 76, Standard 76) schneidet die Welt oberhalb der gewählten Höhe ab. Ein- und Ausblenden dauert 300 ms. Wechselt man auf Kamera 1 bis 3, blendet das Röntgenbild aus (der Knopf bleibt gedrückt) und kommt bei Kamera 4 und 5 wieder. Den Look je Theme legt Abschnitt 12 fest.
- Auto-Regie: Sie führt die Spalte „Regie ab hier“ aus 11.5 aus und ist in allen Einstiegen an, solange `openReplay` nichts anderes verlangt. Jede Eingabe, die eine Kamera bewegt oder wechselt (Ziffern, Tab, Ziehen oder Mausrad im Viewport bei Kamera 3 bis 5, Flugtasten), schaltet sie ab, mit dem Hinweis „Auto-Regie aus (D zum Einschalten)“. D schaltet sie wieder ein und wendet sofort den letzten Regiepunkt vor der aktuellen Zeit an. Auch nach einem Sprung auf eine Zeit gilt der letzte Regiepunkt davor.
- Regiepunkte bringen mehr als Kamera und Ziel mit: einen festen Standpunkt mit Blickziel und Röntgen (00:33:11.300, Freie Kamera), einen Auto-Orbit mit Drehgeschwindigkeit, Mittelpunkt, Radius und Höhe (00:33:46: 6° pro Sekunde um (153, 13, -11), Radius 2,5, Höhe 14,5) oder einen Abstand (Marker-Kamera, Drohne). Ziehen mit der Maus beendet einen Auto-Orbit.
- Ziele: Tab springt in der Reihenfolge SpielerX, SpielerY, SpielerZ, SpielerA und bei Kamera 5 zusätzlich zum Item (solange es in der Szene ist). ADMIN\_01 ist kein Ziel, er hat nur den Geistermarker der Ebene H.
- Verlässt das Ziel die Szene (SpielerX ab 00:36:40.000), zeigen POV und Bodycam Rauschen mit dem Schriftzug „SIGNAL VERLOREN“. Die Drohne bleibt an der letzten Position stehen und zeigt den Hinweis „Ziel nicht in der Szene“.
- Die Tonnenverzerrung der Bodycam ist ein Post-Prozess, der in allen Themes und allen Qualitätsstufen läuft. Das Theme färbt nur Rahmen, Schrift und Rauschen.

**11.7 Zeitleiste und Transport**

Zeitleiste (96 px, volle Fensterbreite, links eine Spalte mit den Spurnamen):

- Lineal: Striche alle 10 s, Beschriftung `hh:mm:ss` alle 60 s (bei Zoom dichter). Strg + Mausrad zoomt von 1× bis 40× um den Mauszeiger, Mausrad allein oder Ziehen mit der mittleren Taste verschiebt den Ausschnitt.
- Spuren zu je 8 px für SpielerX, SpielerY, SpielerZ, SpielerA und ADMIN\_01. Die Farbe zeigt die Gangart (steht grau, schleicht blau, geht grün, sprintet orange, eingefroren rot), schraffiert heißt „nicht in der Szene“ (ADMIN\_01 durchgehend, SpielerX ab 00:36:40.000).
- Darunter zwei gemeinsame Spuren zu je 12 px: Ereignisse (Rauten, der Mauszeiger zeigt Zeit und Text) und Chat (Quadrate für Sprechblasen, Balken in der Länge der Dauer für Stimmaktivität).
- Lockdown: ein rotes, durchscheinendes Band mit der Beschriftung LOCKDOWN über der Spur von SpielerX von 00:36:10.000 bis 00:36:40.000.
- Playhead: senkrechte Linie mit Griff im Lineal. Ein Klick ins Lineal springt, Ziehen scrubbt (die Szene folgt in Echtzeit), ein Klick auf eine Raute springt zum Ereignis.
- Schleife A bis B: Umschalt + Ziehen im Lineal setzt sie, Griffe an beiden Enden verschieben sie, der Knopf Schleife schaltet sie, Esc löscht sie. Bei aktiver Schleife springt die Wiedergabe von B nach A.
- Bei einem Teilfenster (LOG, LCK) zeigt die Zeitleiste nur dieses Fenster. Der Knopf „Gesamten Fall zeigen“ im Reiter Info lädt das volle Fenster.

Transportleiste (40 px):

- Knöpfe von links: Anfang, -10 s, Tick zurück, Wiedergabe oder Pause, Tick vor, +10 s, Ende. Ein Tick sind 50 ms.
- Tempo: 0,25×, 0,5×, 1×, 2×, 4×, 8×. Dazu der Schalter Auto-Zeitlupe (Standard aus): Er bremst 1,5 s vor einem Schlüsselereignis weich auf 0,25× und gibt 1,5 s danach wieder frei (Entnahme, Stolperdraht, Hebel, Tür, Drop, Aufheben, Lockdown, Zerstörung).
- Zeitanzeige groß `00:33:40.412`, daneben klein `/ 00:38:45.000`. Die Wiedergabe läuft über `requestAnimationFrame` mit `t += dt × Tempo`. Am Ende stoppt sie und zeigt das Overlay „Ende des Replays“ mit dem Knopf „Von vorn“ (bei aktiver Schleife läuft sie weiter).
- Töne aus Abschnitt 7: Klick (Knöpfe), „Bodycam an/Kamerawechsel“ (bei jedem Kamerawechsel und jedem Schnitt der Auto-Regie, solange die Wiedergabe läuft), „Röntgen an/aus“, „Spieler markieren“ (beim Setzen eines Markers) und „Lockdown ausgelöst“ (00:36:10.000). Ereignistöne feuern nur, wenn die Wiedergabe die Marke überschreitet, nie beim Springen oder Scrubben.

Tasten im Normalmodus:

| Taste | Wirkung |
| --- | --- |
| Leertaste | Wiedergabe oder Pause |
| Pfeil links und rechts | 1 s zurück oder vor (mit Umschalt 10 s) |
| `,` und `.` | ein Tick (50 ms) zurück oder vor |
| `[` und `]` | zum vorigen oder nächsten Ereignis |
| Pos1 und Ende | zum Anfang oder Ende des Fensters |
| 1 bis 5 | Kamera wählen |
| Tab | nächstes Ziel |
| X | Röntgenblick |
| M | Marker an der Zielposition setzen |
| B | Nachtsicht der Bodycam |
| D | Auto-Regie ein oder aus |
| N, T, C, V, E, I, R, S, G, H | Ebenen (11.8) |
| K | Mini-Karte unten rechts (nur P2) |
| Umschalt + H | HUD aus oder an |
| F | Vollbild |
| P | Seitenpanel im Vollbild |
| F1 | Hilfe, Thema „Replay bedienen“ in HILFE.hlp |
| Esc | Capture lösen, Vollbild verlassen, Schleife löschen, Dialog schließen |

**11.8 Seitenpanel und Ebenen**

Das Seitenpanel (320 px) hat fünf Reiter:

- Ereignisse: Liste aller Ereignisse im Zeitfenster mit Zeit, Symbol und Kurztext (Entnahme, Mine betreten, Stolperdraht, Lampe, Hebel, Tür, Drop, Aufheben, PIN, Code, Lockdown, Serverchat, Versetzung, Zerstörung) und allen Chat-Zeilen. Filterchips: Alle, Item, Falle, Lockdown, Chat. Die Zeile des aktuellen Ereignisses ist hervorgehoben, ein Klick springt dorthin, ein Doppelklick fliegt zusätzlich die Marker-Kamera heran.
- Zeugen: das Zeugenradar (unten).
- Spieler: fünf Karten mit Schildfarbe, Name, Rolle (Besitzer der Schaufel, Verdächtiger, Komplize, Lauscher, Admin), gekürzter UUID mit Kopierknopf, aktueller Position, Gangart und gehaltenem Item, kleiner 2D-Skin-Vorschau (prozedural) und den Knöpfen „POV“, „Drohne“ und „Fokus“ sowie einem Auge zum Ein- und Ausblenden der Figur. ADMIN\_01 hat keine Kamera-Knöpfe, nur den Hinweis „vanished, nicht in der Szene“.
- Marker: Liste aller Pins (Ereignis-Pins automatisch, eigene mit M, höchstens 20) mit Name (bei eigenen editierbar), Zeit, Koordinaten und Farbe, dazu die Knöpfe „Hinfliegen“ und „Löschen“ (nur bei eigenen). Eigene Marker leben nur im Fensterzustand und sind weg, sobald REPLAY.exe schließt.
- Info: Aktennummer, Zeitfenster, Welt `world`, Seed 88492, Sample-Intervall (`replay.sample-interval-ms`), Radar-Parameter, Legende der Gangart-Farben, der Hinweis „Rekonstruktion aus Positionsdaten, kein Videomaterial“ und der Knopf „Gesamten Fall zeigen“.

Zeugenradar (Reiter Zeugen):

- Bezug wählst du im Auswahlfeld: „Entnahme 00:30:12.337“ (Bezugspunkt Truhe, 122, 64, -40), „Drop 00:33:40.412“ (Bezugspunkt 152.14, 12.00, -11.88) oder „Aktuelle Zeit“ (Bezugspunkt ist die Position des gewählten Ziels).
- Oben eine Radarscheibe (Draufsicht, Norden oben, rund 280 px) mit Ringen bei 32, 64, 96 und 128 Blöcken und einem grünen Ring bei 48 Blöcken (Hörweite, `replay.voice-range-blocks`). Jede Person ist ein Punkt in ihrer Schildfarbe, wer mehr als 32 Blöcke höher oder tiefer steht, wird gedämpft gezeichnet. Darunter die Tabelle mit den Spalten Spieler, Entfernung, Sichtlinie und Status wie in Abschnitt 5 und eine Zusammenfassung wie „Im Fenster: 3 (SpielerA, SpielerY, ADMIN\_01) · In Hörweite: 2 (SpielerA, SpielerY)“.
- Regeln: Das Fenster ist `radar.horizontal-chunks` (8, also 128 Blöcke) waagrecht und `radar.vertical-chunks` (2, also 32 Blöcke) nach oben und unten, die Entfernung ist die 3D-Entfernung. Wer außerhalb des Höhenfensters steht, wird gedämpft gelistet und zählt nicht als Zeuge. In Hörweite heißt höchstens 48 Blöcke. ADMIN\_01 erscheint als VANISHED, solange `radar.include-staff` und `radar.mark-vanished` an sind (Standard: beide an, siehe 9.20).
- Die Sichtlinie ist ein Voxelstrahl vom Auge des Bezugs zum Auge der Person: „frei“, „Wand dazwischen“, „Wand dazwischen (Hütte)“ (der Strahl trifft nur Hüttenblöcke) oder „Erde dazwischen“ (Gelände, Stein, Tiefenschiefer).
- Der Status ist die Gangart in Großbuchstaben wie im Plugin-Log (STANDING, WALKING, SNEAKING, SPRINTING, FROZEN). Bei SNEAKING mit höchstens 48 Blöcken Abstand ohne freie Sichtlinie kommt „\[IN HÖRWEITE – POTENZIELLER LAUSCHER\]“ dazu.
- Zu den beiden festen Ereignissen (Entnahme und Drop) zeigt die Tabelle wörtlich die Zeilen aus Abschnitt 5, zu allen anderen Zeitpunkten berechnete Zeilen. Die aus den Samples berechneten Entfernungen stimmen an diesen beiden Zeitpunkten mit Abschnitt 5 überein (Test in 11.10), die Sichtlinien-Texte stammen dort aus Abschnitt 5.

Ebenen (Menü in der Werkzeugleiste und Tasten):

| Taste | Ebene | Standard | Zeigt |
| --- | --- | --- | --- |
| N | Namen | an | Namensschilder mit Gangart-Kürzel, hinter Wänden nur bei eingeschalteter Ebene |
| T | Spuren | an | Pfad der letzten 20 s je Figur als verblassende Linie in der Schildfarbe |
| C | Chat | an | Sprechblasen aus dem Chat-Block |
| V | Stimme | an | Schallwellen, Hörweiten-Ring (48 Blöcke) und Lautsprecher-Symbole |
| E | Ereignisse | an | Ereignis-Pins mit Zeit und Effekt-Etiketten (Item, Lockdown, Versetzung) |
| I | Item-Spur | an | Weg des Items als Linie, Halter und Etikett `#DNA-88492` |
| R | Redstone | aus | Leitung von Hebel, Lampe, Draht und Tür als leuchtende Linie, auch ohne Röntgenblick |
| S | Sichtlinien | aus | Linien vom Bezug des Zeugenradars zu jeder Person, grün bei „frei“, sonst rot |
| G | Chunk-Raster | aus | Chunkgrenzen (16 × 16 × 16) um den Bezug, das Radar-Fenster (8 mal 2 Chunks) als dünne Box |
| H | Vanish-Geist | aus | Geistermarker für ADMIN\_01 bei 190, 75, 40 im leeren Raum außerhalb der Welt |
| Umschalt + H | HUD | an | schaltet alle Overlays der Kamera aus |

Optional (P2): eine Mini-Karte unten rechts im Viewport (160 × 160 px, Draufsicht mit den Figuren als Punkten, die Komponente aus KARTE.exe), Taste K.

**11.9 Zustände, Fallbacks und Leistung**

- Laden (`?state=loading`): Beim Öffnen aus DNA\_SUCHE, KARTE, ALARME oder dem Startmenü zeigt der Viewport die Ladekarte „Replay wird vorbereitet“ mit den drei Stationen „Positionen laden“, „Blöcke rekonstruieren“ und „Kameras vorbereiten“ (zusammen etwa 1,4 s, der Balken läuft durch). Seitenpanel und Zeitleiste sind graue Skelette, der Transport ist gesperrt. Aus der Akte kommend ist der Dialog aus 10.7 schon gelaufen, das Fenster öffnet direkt geladen.
- Keine Daten (`?state=empty`, außerdem bei jedem Fenster außerhalb von 00:30:00 bis 00:38:45, etwa beim Combat-Log-Alarm von 00:41:55.320): Karte mit Symbol und dem Text „Keine Daten“, darunter „Für diesen Zeitraum liegen im Mock keine Positionsdaten vor. Verfügbar: 00:30:00 bis 00:38:45.“ und die Knöpfe „Gesamten Fall öffnen“ und „Schließen“.
- Fehler (`?state=error`): Karte „Replay konnte nicht geladen werden“ mit dem Fehlercode `REPLAY_LOAD_FAILED`, einem ausklappbaren Mock-Fehlertext und den Knöpfen „Erneut versuchen“ und „Schließen“.
- Kein WebGL oder verlorener Kontext: Ohne WebGL 2 zeigt REPLAY.exe den Hinweis „3D nicht verfügbar“ und fällt auf eine 2D-Ansicht zurück (die Komponente aus KARTE.exe, Draufsicht auf den Weltausschnitt mit den Figuren und ihren Spuren zur aktuellen Zeit). Zeitleiste, Transport und Seitenpanel funktionieren weiter, die Kameraknöpfe und der Röntgenblick sind gesperrt. Geht der Kontext während der Arbeit verloren (`webglcontextlost`), erscheint „Grafik wird wiederhergestellt …“ und die Szene wird neu aufgebaut, nach drei Fehlversuchen greift die 2D-Ansicht.
- Reduzierte Bewegung (`prefers-reduced-motion`): Auto-Regie standardmäßig aus, kein Wackeln der Bodycam, keine Blitze (der Lockdown erscheint als stehendes Banner), kein Auto-Orbit, keine Überblendungen (0 ms), höchstens 60 Partikel, Auto-Zeitlupe aus.
- Hintergrund: Ist das Fenster minimiert oder der Tab verborgen, pausiert die Wiedergabe und das Rendern stoppt.
- Qualität (Menü in der Werkzeugleiste: Auto, Hoch, Mittel, Niedrig): Auto misst 2 s lang die mittlere Bildzeit und senkt bei mehr als 22 ms eine Stufe, nie von selbst wieder hoch. Was jede Stufe tut, steht in Abschnitt 12. Zielwerte: 60 Bilder pro Sekunde bei Hoch, 30 bei Niedrig, höchstens 150.000 Dreiecke und 250 Draw Calls.
- Aufräumen: Beim Schließen werden Geometrien, Materialien, Texturen, Render-Ziele und der WebGL-Kontext freigegeben (`dispose()`, `forceContextLoss()`), alle Timer und Listener werden entfernt.

**11.10 Prüfung**

- Screenshots mit Playwright nach `docs/screenshots/replay-<theme>-<kamera>-<zeit>.png` (`<kamera>` ist pov, bodycam, drohne, frei, frei-roentgen oder marker, `<zeit>` hat die Form `hh-mm-ss-mmm`). Pflicht sind: jedes Theme mit allen fünf Kameras bei 00:33:40.412 (15 Bilder), dazu je Theme die Freie Kamera mit Röntgen bei 00:33:13.000, die Marker-Kamera bei 00:36:10.000 (Lockdown) und die Drohne bei 00:38:40.200 (Zerstörung), zusammen 24. Du siehst dir jedes Bild an (Read-Tool auf die PNG) und prüfst: Welt sichtbar, keine schwarzen Flächen, HUD lesbar, Namensschilder überlappen nicht, der Look passt zum Theme.
- Testzugang `window.__replay` (nur mit `?debug`): `seek(ms)`, `setCamera(name, optionen)` und `getState()`. `getState()` liefert Zeit, Wiedergabe, Tempo, Kamera, Ziel, Röntgen, Auto-Regie, Ebenen, Qualität, je Figur Position, Blick, Gangart und `inScene`, das Item (`state`, `holder`, `pos` ohne die Schwebebewegung) sowie Tür (`open` oder `closed`) und Lampe.
- Prüfungen in Playwright:
  - Tür bei 00:33:15.800 offen, bei 00:33:15.904 geschlossen.
  - Item bei 00:33:40.412 im Zustand `entity`, bei 00:33:41.100 an 152.14, 12.00, -11.88 (±0.01).
  - Halter bei 00:33:42.539 niemand, bei 00:33:42.540 SpielerY.
  - SpielerX bei 00:36:10.000 an 151.0, 12.0, -10.5 (±0.1) mit Gangart `frozen`, bei 00:36:39.900 in der Szene, bei 00:36:40.000 nicht mehr.
  - Item bei 00:38:40.200 im Zustand `destroyed`.
  - Zeugen: die Zeilen zu 00:30:12.337 und 00:33:40.412 sind gleich den Tabellen aus Abschnitt 5 (Textvergleich).
  - Die Zeitleiste zeigt für den vollen Fall die Länge 08:45.
  - Ein Fenster außerhalb der Daten (Start 00:41:55.320) zeigt „Keine Daten“.
  - Nach 100 zufälligen Sprüngen (mit Wechseln aller Kameras und des Röntgenblicks) gibt es keine Konsolenfehler.
  - Nach 20 Mal Öffnen und Schließen bleiben die Zahlen für Geometrien, Texturen und Render-Ziele (`renderer.info.memory`) gleich, und es existiert höchstens ein WebGL-Kontext.
  - Bei Qualität Hoch höchstens 150.000 Dreiecke und 250 Draw Calls (`renderer.info.render`).
- Unit-Tests (Vitest) für `choreo/`: Jeder Wegpunkt aus Abschnitt 5 und 11.5 wird zur angegebenen Zeit auf 0.05 Blöcke genau getroffen, die horizontale Geschwindigkeit überschreitet nie 5.7 B/s, kein Sample liegt in einem festen Block, und die berechneten Radar-Entfernungen zu 00:30:12.337 und 00:33:40.412 stimmen auf eine Nachkommastelle gerundet mit Abschnitt 5 überein.
- Abschnitt 11 gilt als erfüllt, wenn alle Tests grün sind und alle 24 Screenshots gesichtet wurden.

## 12. 3D-Themes, Shader und Performance

Dieser Abschnitt legt fest, wie das 3D-Archiv (Abschnitt 10) und das Replay (Abschnitt 11) in den drei Themes aussehen, wie die Shader aufgebaut sind und wie du die Leistung im Griff behältst. Alles Gemeinsame liegt in `web/src/theme/gfx/`, die Szenen in `archive3d/` und `replay3d/` kennen nur deren Schnittstelle:

```
web/src/theme/gfx/
├─ capabilities.ts    WebGL-Prüfung, Software-Renderer erkennen, Startstufe
├─ quality.ts         Stufen Aus, Niedrig, Mittel, Hoch, Auto, Messung, Store
├─ registry.ts        Zähler der WebGL-Kontexte (höchstens 2)
├─ materials.ts       MaterialLibrary: Slot × Theme → Material
├─ atlas/             Atlas, Skins, Himmel und Item-Textur je Theme
├─ post/              chains.tsx und effects/ (eigene Effect-Klassen)
└─ shaders/           *.glsl.ts (GLSL als Zeichenketten, kein Loader nötig)
```

**12.1 Gemeinsame Schicht**

- Szenen fragen Materialien über Slots an (`useMaterial('steel')`, `useMaterial('atlas')`), nie über konkrete Klassen. Die `MaterialLibrary` liefert den Slot im aktiven Theme und baut jedes Material höchstens einmal je Theme.
- Das aktive Theme kommt aus dem Theme-Store (Abschnitt 6). Beim Wechsel wird die Leinwand nicht neu erzeugt: Der Szenengraph bleibt, nur Materialien, Post-Kette, Hintergrund, Nebel, Lichtvorgaben und `dpr` werden getauscht.
- Jedes Theme hat ein `GfxProfile` mit Pixelfaktor, Tonemapping, Hintergrund, Nebel, Lichtvorgaben, Post-Kette sowie den Zeichnern für Atlas, Skins und Himmel. Ein neues Szenenobjekt braucht nur einen Slot und einen Eintrag je Profil.
- Alles Zufällige ist geseedet (`seed = 88492` plus Kachel- oder Objektnummer), damit Screenshots reproduzierbar bleiben. Animiertes Rauschen nutzt `floor(t × 12)` als Seed.
- Eigene Effekte erben von `Effect` aus `postprocessing` und werden als Komponenten für `@react-three/postprocessing` verpackt. Der GLSL-Code liegt als TypeScript-Zeichenkette in `shaders/`.
- Für diesen Abschnitt brauchst du keine Higgsfield-Credits: Alle Texturen, Skins, Himmel und Muster entstehen im Code.

**12.2 Die drei Looks**

| Merkmal | Realistisch | Aquarell | Pixel |
| --- | --- | --- | --- |
| Grundidee | physikalisch beleuchtete Blockwelt und dunkles Büro, nüchtern und leicht filmisch | handgemalter Comic-Look mit Tintenlinien, Farbwäschen, Halbtonpunkten und Druckversatz | PS1- und DOS-Look: grobe Pixel, 16 Farben, wackelnde Kanten |
| Materialien | `MeshStandardMaterial` (PBR) | `MeshToonMaterial` mit 4-stufiger Verlaufstextur | `MeshLambertMaterial` mit Vertex-Snapping |
| Licht und Schatten | Mond, Neon und Lampen als echte Lichter, weiche Schatten (PCF) | dieselben Lichter, Schatten färben sich Lila, Licht Gelb, Schattenränder als Bänder | höchstens 4 Punktlichter, keine Schattenkarten, Blob-Schatten unter den Figuren |
| Himmel und Nebel | Nachtverlauf, Sterne, Mond, exponentieller Nebel (Replay) | Papierwäsche, Sterne als Tintenfunken, Nebel in Papierfarbe `#F6F0E4` | Schwarz, Pixelsterne, harter linearer Nebel (40 bis 80 Blöcke) |
| Kanten | keine | Tintenlinien aus Tiefen- und Normalenkanten, 1,5 px, `#2B2540` | keine, harte Pixelkanten |
| Farbe | volle Farbtiefe, ACES-Tonemapping | Palette aus Abschnitt 6, in 6 Stufen gerundet | EGA-16-Palette aus Abschnitt 6 mit 4 × 4-Bayer-Dither |
| Auflösung | volle Leinwand | volle Leinwand | Viewport ÷ 3 (Niedrig ÷ 4), vergrößert mit Nearest |
| Bewegung | flüssig | Figurenposen und Linienwackeln auf Zwei (12 Hz), Kamera flüssig | flüssig, dazu Wackeln der Kanten durch Vertex-Snapping |
| Texturfilter | Nearest beim Vergrößern, Mipmaps beim Verkleinern | Linear mit Mipmaps (weiche Farbflächen) | Nearest, keine Mipmaps |

- Pixel-Details: Vertex-Snapping per `onBeforeCompile` (die Clip-Space-Position wird auf das Raster der kleinen Auflösung gerundet). Affine Texturabbildung (`uv × w` im Vertex-Shader, Division im Fragment-Shader) nur bei Figuren, Item und Archiv-Möbeln, nie bei Chunk-Meshes, sonst verzieht sich die Welt.
- Gebackene Ambient Occlusion und Blocklicht der Chunk-Meshes (Vertexfarben, 11.3) gelten in allen Themes, im Aquarell-Theme werden sie auf 4 Stufen gerundet.
- Der Neon des Archivs flackert im Realistisch-Theme selten (alle 20 bis 60 s für 150 ms, geseedet), in den anderen Themes nicht.

**12.3 Post-Processing-Ketten**

| Theme | Reihenfolge der Effekte und Parameter |
| --- | --- |
| Realistisch | 1 Bloom (Schwelle 0,9, Stärke 0,35, nur Leuchtendes), 2 Tonemapping ACES (Belichtung 1,0), 3 Vignette (Offset 0,3, Dunkelheit 0,5, im Archiv 0,7), 4 Rauschen (3 %), 5 Bodycam-Block |
| Aquarell | 1 Kanten (Sobel auf Tiefe und Normalen, Schwelle 0,35, 1,5 px, `#2B2540`), 2 Wackeln (UV-Versatz aus einer 256-px-Rauschtextur, ±1,2 px, 12 Hz), 3 Posterize (6 Stufen, Übergang 0,15), 4 Pigment (Kantenabdunklung 0,25, Körnung 0,06), 5 Halbton (6-px-Raster, 45°, nur bei Luminanz unter 0,35, Farbe `#9D8CF0`), 6 Druckversatz (Rosa `#F4A6C0` um +2,5 und +1 px, Türkis `#7FD6D0` um -2,5 und -1 px, nur die Linienebene, Deckkraft 0,5), 7 Papier (Multiplikation mit Papierkörnung, Stärke 0,08), 8 Bodycam-Block |
| Pixel | 1 Rendern mit `dpr = 1 / Pixelfaktor` (die Leinwand wird per CSS mit `image-rendering: pixelated` vergrößert), 2 Bayer-Dither (4 × 4, Stärke 0,5 Palettenschritt), 3 Palette (nächste Farbe der EGA-16, Abstand im RGB-Raum), 4 Bodycam-Block (noch im kleinen Bild, damit die Pixel grob bleiben) |

- Bodycam-Block: Tonnenverzerrung (`uv' = c + (uv - c) × (1 + 0,35 × r²)`, außerhalb des Bildes schwarz), Vignette 35 %, Entsättigung 25 %, Körnung 6 % und die Nachtsicht (Taste B: Grünton, Verstärkung ×2). Er hängt als letzter Block in jeder Kette, nur bei Kamera 2 aktiv, in jedem Theme und jeder Stufe. Das Theme färbt nur Rahmen, Schrift und Rauschen.
- Die Aquarell-Kanten brauchen Tiefe und Normalen (`NormalPass` aus `postprocessing`). Der Druckversatz wirkt nur auf die Linienebene, nicht auf das ganze Bild, damit das 3D-Bild nicht unscharf wird.
- Alle Parameter stehen als Uniforms in `post/config.ts`. Die Route `/styleguide/gfx` hat im Entwicklungsmodus Regler dafür.

**12.4 Materialien je Objekt**

| Objekt | Realistisch | Aquarell | Pixel |
| --- | --- | --- | --- |
| Stahlschrank | Standard, Stahlgrau `#6B7480`, Metall 0,8, Rauheit 0,45, Umgebungsreflexion aus `RoomEnvironment` (PMREM, Stärke 0,3) | Toon, Türkisgrau, 4 Bänder, Papierstruktur | Lambert in `#AAAAAA` und `#555555`, harte Kante |
| Ordner und Trennkarten | Standard, Rauheit 0,9, Farben aus 10.2 | Toon, Farben auf die Aquarell-Palette gelegt (Manila zu Gelb, Graubeige zu Papier, Blau zu Lila, Rot zu `#E5604D`) | Lambert, nächste EGA-Farbe |
| Schreibtisch und Boden | Standard, prozedurale Holzmaserung, Rauheit 0,7 | Toon, Braunwäsche mit Schraffur | Lambert, EGA-Braun `#AA5500` mit Dither |
| Wände und Raum | Standard, dunkel, Vignette | Toon, getönte Papierfläche | Lambert in 2 Tönen |
| Seiten und Papier | `CanvasTexture` aus 10.6 | dieselben Texturen, Tokens je Theme | dieselben Texturen, Tokens je Theme |
| Lampen (Neon, Schreibtischlampe, Fackeln, Redstone-Lampe) | Emissive plus Bloom | Emissive plus weicher gelber Schein (Stärke 0,25) | helle Fläche mit 1-px-Kontur, kein Schein |
| Blockwelt (Atlas) | Standard mit Atlas, AO und Blocklicht als Vertexfarben | Toon mit Aquarell-Atlas, AO und Licht auf 4 Stufen gerundet | Lambert mit Pixel-Atlas, Vertex-Snapping |
| Glas (Käfig, Fenster) | Standard, Deckkraft 0,25, kein Transmission-Pass | Toon, Deckkraft 0,3, Tintenkante | Screen-Door-Transparenz (Bayer 50 %) |
| Lava | animierte Leuchtkachel plus Bloom | orange-rosa Wäsche, langsames Wabern | 4 Bilder in EGA-Rot und Gelb, Schritte statt Übergänge |
| Figuren | Standard mit Skin | Toon mit gewaschenem Skin, Tintenkante, Posen auf Zwei | Lambert mit EGA-Skin, affine Textur |
| Item (Schaufel) | Standard, cyan Schimmer | Toon, cyan Farbfleck als Glanz | Lambert, 16 × 16 in EGA |

**12.5 Atlas, Skins und Himmel je Theme**

- Atlas: `drawAtlas(theme, seed)` malt ein Bild von 320 × 320 px (16 × 16 Kacheln zu 16 px, ringsum 2 px Rand, der die Kantenpixel wiederholt). Realistisch: mehrstufiges Wertrauschen mit Farbrampen (Gras in 3 Grüntönen, Erde in Braun, Stein mit Rissen). Aquarell: weiche Farbflecken mit `multiply`, Kantenabdunklung, Papierkorn, Schraffur auf Stein. Pixel: dieselben Kacheln, auf die EGA-Palette quantisiert und mit Bayer gedithert. Jedes Theme zeichnet den Atlas einmal (rund 50 ms) und cacht ihn als `CanvasTexture`.
- Skins: `drawSkin(theme, spec)` malt die 64 × 64-Skins nach Abschnitt 5 (Farben, Streifen, Kapuze). Aquarell legt sie auf die Palette und glättet leicht, Pixel quantisiert auf EGA.
- Himmel: Realistisch ein senkrechter Verlauf (`#0B1020` oben, `#1B2A55` am Horizont) mit 300 Sternen als Punkten und einem Halbmond als Sprite. Aquarell eine Papierwäsche mit Tintenfunken als Sterne und einem Mond als Farbfleck. Pixel Schwarz mit Sternen von 1 px und einem Mond von 8 × 8 px. Der Himmel liegt hinter der Welt, die Seitenwände des Dioramas bleiben sichtbar.
- Item-Textur (16 × 16) und Schildfarben bekommen dieselbe Behandlung je Theme.

**12.6 Röntgenblick je Theme**

Der `XrayPass` (Bedienung in 11.6) arbeitet in fünf Schritten: 1 die Welt normal zeichnen, 2 den Geister-Pass der Welt mit `depthWrite = false` und der Deckkraft `uXray` (0 bis 1, in 300 ms animiert), 3 die Hohlraumkanten als vorberechnete `LineSegments` (aus den Luftvoxeln neben festen Blöcken, beim Weltaufbau erzeugt), 4 die Silhouetten der Figuren mit `depthFunc = GreaterDepth` (nur dort sichtbar, wo etwas davor liegt) in der Schildfarbe, 5 die Spurenobjekte zuletzt mit normalem Tiefentest. Der Regler „Schnitt Y“ ist eine Clipping-Ebene (`material.clippingPlanes`) nur an den Gelände-Materialien.

- Realistisch: Gelände mit 12 % Deckkraft und hellen Kantenlinien (`#9FE8FF`), Hohlräume mit Fresnel-Glanz (`#4FD8FF`), Silhouetten halbtransparent mit Rim-Licht.
- Aquarell: Gelände als blasse Papierwäsche (12 %) mit Tintenkonturen, Hohlräume mit türkisem Wasserfleck, Spurenobjekte in kräftigem Rosa und Gelb mit Tintenkante, Silhouetten als nasse Farbflecken mit weichem Rand.
- Pixel: Gelände nur dort gezeichnet, wo der Bayer-Wert unter 0,12 liegt (Screen-Door), Hohlraumkanten in `#55FFFF` mit 1 px, Silhouetten vollflächig in EGA-Farben.

**12.7 Themewechsel im laufenden 3D**

- Der Übergangseffekt aus Abschnitt 6 (120, 400 oder 300 ms) ist ein HTML-Overlay über der ganzen Oberfläche, auch über der Leinwand. Beim Start des Effekts kompiliert `renderer.compile` die Shader des neuen Themes, in der Mitte des Effekts tauscht die `MaterialLibrary` Materialien, Post-Kette, `dpr`, Hintergrund, Nebel und Lichtvorgaben im selben Bild.
- Atlas und Skins des neuen Themes kommen aus dem Cache, beim ersten Mal werden sie in höchstens 60 ms gezeichnet. Seitentexturen folgen den Regeln aus 10.6 (sichtbare Seiten sofort, die übrigen im Leerlauf).
- Kamera, Playhead, Schubladen, Ordnerauswahl und Auswahlziele bleiben unberührt, denn sie liegen im Store und nicht in der GPU.
- Nach dem Wechsel setzt die Auto-Regelung der Qualität 3 s aus, damit die Shader-Kompilierung sie nicht fälschlich herunterstuft.

**12.8 Qualitätsstufen und Leistung**

| Stufe | Pixelverhältnis | Schatten | Post-Processing | Replay-Welt | Partikel und Punktlichter |
| --- | --- | --- | --- | --- | --- |
| Hoch | bis 2 | Archiv 1024, Replay Mond 2048 | volle Kette | alle Chunks | 300 und 8 |
| Mittel | bis 1,5 | Archiv 1024, Replay keine | ohne Halbton, Bloom und Pigment auf halber Auflösung | alle Chunks | 150 und 6 |
| Niedrig | 1 | keine | nur Pflichtteile (Realistisch keine, Aquarell Kanten und Posterize, Pixel Dither und Palette mit Faktor 4) | Chunks bis 48 Blöcke um die Kamera plus die Spurorte (Rampe, Tunnel, Kammer, Nische), der Nebel verdeckt den Rand | 60 und 4, ohne Eigenlicht der Figuren |
| Aus | – | – | – | – | 2D-Fallback (10.7 und 11.9) |

- Pixel-Theme: Statt der Spalte Pixelverhältnis gilt der Pixelfaktor des Profils aus 12.2. Die Renderauflösung ist dort die Viewportgröße geteilt durch den Faktor (auf Niedrig durch 4), unabhängig von der Bildschirmdichte.
- Wahl beim Öffnen: `capabilities.ts` legt auf einer Wegwerf-Leinwand `webgl2` an und liest Renderer-Namen und `MAX_TEXTURE_SIZE`. Kein WebGL 2 oder eine Texturgröße unter 4096 ergibt Aus. Ein Software-Renderer (SwiftShader, llvmpipe, Microsoft Basic Render Driver) startet auf Niedrig. Danach misst die Ladephase 30 Bilder, liegt der Mittelwert über 60 ms, wird 3D abgeschaltet.
- Auto: Start auf Hoch, nach 1 s Aufwärmzeit misst sie 2 s lang die mittlere Bildzeit (nicht in den 3 s nach Themewechsel oder Kameraschnitt) und senkt bei mehr als 22 ms eine Stufe, nie von selbst wieder hoch. Eine feste Stufe schaltet Auto ab. Die Stufe gilt je Fenster für die ganze Sitzung. Aus ist keine Menüwahl, sondern das Ergebnis der Prüfung.
- Entwicklung: `?quality=hoch`, `mittel`, `niedrig` oder `aus` erzwingt eine Stufe und schaltet Auto ab. Playwright nutzt immer `?quality=hoch`.
- `frameloop`: im Archiv `demand`, im Replay `always` nur während Wiedergabe, Scrubben, Kamerafahrt oder Röntgenübergang, sonst `demand`. Jede Zustandsänderung ruft `invalidate()` auf. Minimierte oder verdeckte Fenster rendern nicht.
- Budgets bei Hoch: Replay höchstens 150.000 Dreiecke und 250 Draw Calls, Archiv höchstens 120 Draw Calls. Dafür Chunk-Meshes je Material zusammenfassen, leere und vollständig verdeckte Chunks überspringen, jede Figur als ein zusammengeführtes Mesh bauen, Partikel und Fackeln per Instancing zeichnen.
- Beim Laden ruft `renderer.compile(scene, camera)` alle Shader-Varianten vorab auf (Röntgen, Bodycam, die Kette des aktiven Themes). Texturen: Anisotropie 4, Atlas-Mipmaps nur im Realistisch- und im Aquarell-Theme.

**12.9 WebGL-Kontexte, Fallbacks und reduzierte Bewegung**

- Es gibt höchstens zwei Kontexte gleichzeitig: ein ARCHIV\_2026-Fenster und ein REPLAY-Fenster (9.24). `registry.ts` zählt die Leinwände, ein zweiter Öffnungsversuch fokussiert das vorhandene Fenster. Der CRT-Monitor des Archivs (P2) gehört zur Archiv-Leinwand, die Bildschirmschoner (9.23) laufen in 2D.
- Beim Schließen: `dispose()` für Geometrien, Materialien, Texturen, Render-Ziele und Effekte, danach `forceContextLoss()`. `MaterialLibrary` und Atlanten gehören zum Fenster, nicht zum Modul, damit nichts zurückbleibt.
- Kontextverlust (`webglcontextlost`): `preventDefault()`, Overlay „Grafik wird wiederhergestellt …“. Nach `webglcontextrestored` baut die `MaterialLibrary` alles neu, Kamera, Playhead und Schubladenzustand bleiben erhalten.
- Fallbacks bei Stufe Aus: im Archiv die 2D-Liste (10.7), im Replay die 2D-Karte (11.9). Beide Fenster prüfen `capabilities.ts` beim Öffnen.
- `prefers-reduced-motion`: kein Linienwackeln, keine Posen auf Zwei, kein Neon-Flackern, keine animierte Lava, kein Sternflimmern (`uTime` bleibt 0), das Röntgen blendet in 0 ms ein und aus.

**12.10 Prüfung**

- Die Route `/styleguide/gfx` (nur Entwicklungsmodus) zeigt je Theme eine Reihe mit Stahlkasten, Atlas-Würfel, Figur und Glasscheibe auf einer kleinen Leinwand, dazu die Regler für die Post-Parameter. Screenshots nach `docs/screenshots/gfx-<theme>.png`.
- Die Screenshots aus 10.8 und 11.10 siehst du in allen Themes an. Pflichtmerkmale. Realistisch: weiche Schatten, Bloom an Fackeln und Lava. Aquarell: sichtbare Tintenlinien mit leichtem Rosa- und Türkisversatz, Halbtonpunkte in den Schatten, Papierkorn, Pastellpalette. Pixel: sichtbares Pixelraster, nur Palettenfarben.
- Pixel-Test: Mit `?debug` liest Playwright das Leinwandbild (`toDataURL`, der Debug-Modus setzt `preserveDrawingBuffer`) und prüft, dass mindestens 98 % der Pixel genau eine der 16 Palettenfarben haben.
- Themewechsel-Test: Bei offenem ARCHIV und REPLAY zehnmal zwischen den drei Themes wechseln. Danach keine Konsolenfehler, Kamera, Playhead, Schubladenzustand und Ordnerauswahl unverändert, `renderer.info.memory` ab dem zweiten Durchlauf konstant.
- `window.__gfx` (nur mit `?debug`): `info()` liefert `renderer.info` beider Leinwände, `theme()` und `quality()` die aktiven Werte. Damit prüft Playwright die Budgets aus 12.8.
- Playwright startet Chromium mit Software-GL (`--use-angle=swiftshader`, `--enable-unsafe-swiftshader`), weil ohne GPU sonst kein WebGL 2 bereitsteht. Bildzeiten lassen sich dort nicht messen, die Budgets prüfst du über Dreiecke und Draw Calls.

## 13. Plugin-Ordner (Skelett) und Doku mit Architektur-Entscheidungen

Das Plugin bekommt in dieser Runde keine Funktion. Du legst den Ordner `plugin/` so an, dass später jemand ohne Umbau loslegen kann, und schreibst zwei Dokumente, die festhalten, was bei der Planung entschieden wurde und warum. Alles hier ist Struktur und Text, es darf kein Verhalten entstehen (Prüfung in 13.7). Wann du das erledigst, legt Abschnitt 14 fest (Etappe 8).

**13.1 Ordnerstruktur**

```
plugin/
├─ settings.gradle.kts         rootProject.name = VaultLog
├─ build.gradle.kts            Java, Paper-API (nur zum Kompilieren), Jar
├─ gradle.properties           paperVersion, javaVersion (Werte laut Paper-Doku)
├─ README.md                   bauen, auf einen Testserver kopieren, Paketübersicht
└─ src/main/
   ├─ java/net/eichenhain/vaultlog/
   │  ├─ VaultLogPlugin.java           einzige Klasse mit Verhalten (13.3)
   │  ├─ config/     PluginSettings.java
   │  ├─ dna/        ItemDna.java, DnaTagger.java, BatchLedger.java
   │  ├─ log/        EventLog.java, LogEntry.java, LogWriter.java
   │  ├─ radar/      WitnessRadar.java, RadarQuery.java
   │  ├─ replay/     MovementSampler.java, ReplayExporter.java
   │  ├─ voice/      VoiceMetadataLogger.java
   │  ├─ security/   TwoFactorService.java, SessionGuard.java, AuditLog.java
   │  ├─ lockdown/   LockdownManager.java, InterrogationRoom.java
   │  ├─ vanish/     VanishRegistry.java
   │  ├─ cases/      CaseFileService.java
   │  ├─ storage/    Database.java, Migrations.java, RetentionJob.java
   │  ├─ api/        ApiServer.java
   │  └─ commands/   VaultLogCommand.java
   └─ resources/
      ├─ plugin.yml
      ├─ config.yml                     Inhalt siehe 13.4
      └─ db/V001__init.sql              Schema aus DB-SCHEMA.md, wird nicht ausgeführt
```

Der Paketname `net.eichenhain.vaultlog` ist nur eine Konvention, dahinter muss keine echte Domain stehen. Die Klassennamen sind Vorschläge. Willst du anders schneiden, halte das im BUILD-LOG fest, behalte aber die Paketgrenzen, weil `ARCHITEKTUR.md` sich darauf bezieht.

**13.2 Gradle und plugin.yml**

- Repositories: `mavenCentral()` und das Paper-Repository `https://repo.papermc.io/repository/maven-public/`. Abhängigkeit: `compileOnly` auf `io.papermc.paper:paper-api`, denn der Server bringt die API selbst mit.
- Die Versionsnummer der Paper-API und die verlangte Java-Version rätst du nicht, du nimmst sie von der Seite Project setup der Paper-Dokumentation (docs.papermc.io). Beide Werte kommen in `gradle.properties` (`paperVersion`, `javaVersion`) und ins BUILD-LOG, die Java-Toolchain im Build liest `javaVersion`.
- Den Gradle-Wrapper (`gradlew`) legst du an, wenn Gradle installiert ist (`gradle wrapper`). Sonst vermerkst du im BUILD-LOG, dass er fehlt.
- Keine weiteren Abhängigkeiten: kein Datenbanktreiber, kein HTTP-Server, keine Hilfsbibliotheken. Die kommen mit der Logik.
- Optional und nur, wenn es ohne Aufwand klappt: das Gradle-Plugin `xyz.jpenilla.run-paper` für `./gradlew runServer`. Sonst weglassen.
- Die `plugin.yml` sieht so aus. Die `api-version` setzt du so, wie es die Paper-Dokumentation für die gewählte Version vorgibt.

```yaml
name: VaultLog
version: 0.1.0
main: net.eichenhain.vaultlog.VaultLogPlugin
api-version: '<laut Paper-Doku für die gewählte Version>'
description: Protokolliert Items, Zeugen und Fälle auf dem Server EICHENHAIN (Skelett).
author: EICHENHAIN
commands:
  vaultlog:
    description: VaultLog-Hauptbefehl
    usage: /vaultlog
    aliases: [vl]
    permission: vaultlog.use
permissions:
  vaultlog.use:      {description: Grundbefehl, default: op}
  vaultlog.radar:    {description: Zeugenradar ansehen, default: op}
  vaultlog.replay:   {description: Replays ansehen, default: op}
  vaultlog.lockdown: {description: Lockdown auslösen, default: op}
  vaultlog.vanish:   {description: Unsichtbar schalten, default: op}
  vaultlog.admin:    {description: Alles inklusive Einstellungen, default: op}
```

**13.3 Klassen ohne Logik**

- Jede Klasse beginnt mit einem Javadoc-Kommentar auf Deutsch (ein bis drei Sätze: wofür sie da ist, welche Config-Schlüssel und Tabellen zu ihr gehören). Die wichtigsten öffentlichen Methoden stehen als Signaturen mit Javadoc da, der Rumpf wirft eine `UnsupportedOperationException` mit dem Text Skelett, noch nicht umgesetzt. Auch in den Signaturen kommen keine Typen aus `java.sql` oder aus einem HTTP-Server vor.
- Datenklassen (`LogEntry`, `ItemDna`, `RadarQuery`) sind Java-`record`s mit den Feldern aus `DB-SCHEMA.md`.
- `VaultLogPlugin` ist die einzige Klasse mit Verhalten. `onEnable` ruft `saveDefaultConfig()` auf und schreibt eine Zeile ins Log (VaultLog 0.1.0, Skelett geladen, keine Funktion aktiv), `onDisable` ist leer. Es werden keine Listener registriert, keine Aufgaben geplant, keine Datenbank geöffnet und kein Port belegt.
- `/vaultlog` antwortet mit einer einzigen Zeile: Skelett, noch keine Funktion. Das ist das gesamte Verhalten des Befehls.
- Die Pakete folgen den Programmen der Oberfläche, damit sich später jedes Fenster seinem Gegenstück zuordnen lässt (zum Beispiel Online-Tracker zu `log/` und `radar/`, Lockdown zu `lockdown/`, Konsole zu `commands/`). Die vollständige Zuordnung steht in `ARCHITEKTUR.md` (13.6).

**13.4 config.yml, eine Quelle**

- Der YAML-Block in 9.20 ist die einzige Quelle. Lege ihn Zeichen für Zeichen mit allen Kommentaren als `plugin/src/main/resources/config.yml` ab, ohne Änderung an Schlüsseln, Standardwerten oder Kommentaren.
- Die Web-App zeigt dieselbe Datei im Reiter config.yml (9.20). Damit beide nie auseinanderlaufen, liest das Skript `web/scripts/sync-config.mjs` die Plugin-Datei und schreibt sie als Zeichenkette nach `web/src/data/mock/configYml.generated.ts`. Es läuft über die npm-Skripte `predev` und `prebuild`, die erzeugte Datei steht in der `.gitignore`.
- Geht das nicht sauber (zum Beispiel wegen der Next.js-Konfiguration), legst du stattdessen zwei Kopien an und schreibst einen Test, der sie vergleicht und bei Abweichung fehlschlägt. Die Entscheidung kommt ins BUILD-LOG.
- Mit „gesperrt“ markierte Schalter bleiben in der Datei stehen, die Oberfläche zeigt sie nur an (9.20).

**13.5 docs/DB-SCHEMA.md**

Das Schema entsteht als Text, nicht als laufende Datenbank. Es ist die Brücke zwischen den Typen in `web/src/data/types.ts` und dem späteren Plugin: Jede Entität aus `types.ts` hat hier eine Tabelle oder eine klar benannte Ableitung.

- Zeiten als `BIGINT` in Epoch-Millisekunden (UTC), die Spaltennamen enden auf `_at`. Angezeigt wird später in Europe/Vienna.
- UUIDs als `CHAR(36)`, Namen in snake\_case. Neben jeder Tabelle steht das passende Interface aus `types.ts` (camelCase) oder der Vermerk nur Plugin.
- Fremdschlüssel sind deklariert. Jede Protokolltabelle hat einen Index auf der Zeitspalte und einen auf `player_uuid` zusammen mit der Zeitspalte.
- Startsystem ist SQLite (eine Datei, kein eigener Datenbankserver). Das Schema bleibt neutral, damit ein Wechsel auf MariaDB oder PostgreSQL nur Typnamen und Indexsyntax berührt.
- `db/V001__init.sql` im Plugin enthält dasselbe Schema als `CREATE TABLE`-Anweisungen. Es ist nur Text und wird nicht ausgeführt.
- Am Anfang der Datei steht ein Mermaid-`erDiagram` mit den Beziehungen zwischen `players`, `cases`, `items`, `item_events`, `position_blocks` und `lockdowns`.
- Mindestens diese Tabellen (die Spalten sind das Gerüst, ergänze Typen, Schlüssel und Vorgaben):

| Tabelle | Inhalt | Wichtige Spalten | Aufbewahrung |
| --- | --- | --- | --- |
| `players` | Spieler und Personal | `uuid`, `name`, `role`, `first_seen_at`, `last_seen_at` | dauerhaft |
| `sessions` | Beitritt und Verlassen | `id`, `player_uuid`, `joined_at`, `left_at`, `ip_hash`, `client_brand` | dauerhaft |
| `position_blocks` | Bewegungsspur, ein Block je Spieler und Minute | `player_uuid`, `minute_at`, `world`, `interval_ms`, `payload` (Delta-kodiert) | `retention.movement-days` |
| `vanish_events` | Unsichtbar-Wechsel des Personals | `id`, `player_uuid`, `at`, `state` | `retention.movement-days` |
| `chat_messages` | Chat | `id`, `at`, `player_uuid`, `channel`, `text` | `retention.chat-days` |
| `commands` | eingegebene Befehle | `id`, `at`, `player_uuid`, `command_line` | `retention.chat-days` |
| `voice_events` | Sprechen (nur Metadaten) | `id`, `started_at`, `duration_ms`, `speaker_uuid`, `world`, `x`, `y`, `z` | `retention.chat-days` |
| `voice_listeners` | wer in Hörweite war | `voice_event_id`, `listener_uuid`, `distance` | wie `voice_events` |
| `items` | markierte Einzel-Items (DNA) | `dna_id`, `material`, `display_name`, `enchantments`, `created_at`, `tagged_at`, `state` (zum Beispiel held, container, entity, destroyed) | dauerhaft |
| `item_batches` | Chargen stapelbarer Items | `batch_id`, `material`, `quantity`, `created_at` | `retention.block-log-days` |
| `item_events` | Lebenslauf von Items und Chargen | `id`, `at`, `dna_id`, `batch_id`, `kind`, `actor_uuid`, `world`, `x`, `y`, `z`, `quantity`, `container_ref` | markierte Items dauerhaft, Chargen `retention.block-log-days` |
| `block_changes` | Block-Protokoll | `id`, `at`, `player_uuid`, `world`, `x`, `y`, `z`, `action`, `material_before`, `material_after` | `retention.block-log-days` |
| `container_access` | Zugriffe auf Truhen und andere Behälter | `id`, `at`, `player_uuid`, `world`, `x`, `y`, `z`, `container_type`, `action`, `diff` | `retention.block-log-days` |
| `inventory_snapshots` | Inventar-Momentaufnahmen | `id`, `at`, `player_uuid`, `contents` | `retention.inventory-snapshot-days` |
| `cases` | Akten | `case_id` (zum Beispiel `2026-ITM-88492`), `kind` (ITM, LOG, LCK, PER), `title`, `status`, `opened_at`, `opened_by`, `subject_uuid`, `dna_id` | dauerhaft |
| `case_entries` | Einträge einer Akte | `id`, `case_id`, `at`, `kind`, `body`, `author_uuid` | dauerhaft |
| `case_witness_snapshots` | eingefrorene Zeugenliste einer Akte | `case_id`, `at`, `player_uuid`, `distance`, `line_of_sight`, `in_voice_range`, `status` | dauerhaft |
| `lockdowns` | Lockdown-Vorgänge | `id`, `started_at`, `ended_at`, `target_uuid`, `mode`, `started_by`, `reason`, `case_id` | dauerhaft |
| `staff_accounts` | Zugänge des Personals | `uuid`, `role`, `totp_secret_encrypted`, `pin_hash`, `created_at`, `last_login_at` | dauerhaft |
| `audit_log` | wer hat was im Werkzeug getan | `id`, `at`, `actor_uuid`, `action`, `target`, `ok`, `ip_hash` | dauerhaft, nur anhängen |

**13.6 docs/ARCHITEKTUR.md**

Hier stehen die Entscheidungen aus der Planung, jede mit Grund und Folge. Schreibe sie in eigenen Worten aus, kurz und so, dass jemand ohne Server-Erfahrung sie versteht. Jede Entscheidung nennt die betroffenen Config-Schlüssel aus 9.20 und die Tabellen aus 13.5. Die Einträge 9, 10, 12 und 13 sind Empfehlungen, die du begründet ändern darfst, die übrigen gelten.

| Nr. | Entscheidung | Warum | Folge für Config und Schema |
| --- | --- | --- | --- |
| 1 | Lazy Tagging: Ein Item bekommt seine DNA erst bei der ersten Interaktion (aufheben, ablegen, Behälter, Handel) | Millionen Items liegen unberührt herum, interessant sind die bewegten. Das spart Last und Datenmüll | `dna.lazy-tagging`. `items.tagged_at` kann nach der Herkunft liegen, Herkunft vor der Markierung unbekannt ist ein gültiger Zustand |
| 2 | Stapelbare Items bekommen keine Einzel-IDs, sondern Chargen mit Mengen (`#BATCH-NNNN-QTYnn`) | Stapel verschmelzen und teilen sich ständig, eine ID je Stück ließe sich nicht halten | `dna.batch-stackables`. Tabellen `item_batches` und `item_events.quantity`. Der Nachweis ist mengenbasiert, nicht stückgenau |
| 3 | Block-Protokoll plus Backups statt eines Schnappschusses je Ereignis | Ein Schnappschuss je Blockänderung wäre riesig, Änderungsliste plus regelmäßige Backups reichen zum Zurückrollen | `block_changes` mit Vorher und Nachher. `retention.block-log-days`, `backups-keep`, `backups-max-age-days` |
| 4 | Zeugen werden bei der Abfrage aus dem Positionsprotokoll berechnet, nicht gespeichert | Die Positionen sind die Wahrheit, eine gespeicherte Liste wäre nach geänderten Radar-Werten veraltet | `radar.*` wirkt rückwirkend. Beim Anlegen einer Akte friert `case_witness_snapshots` das Ergebnis ein |
| 5 | Radar-Geometrie: horizontal höchstens `radar.horizontal-chunks` × 16 Blöcke (Standard 128), senkrechtes Fenster `radar.vertical-chunks` × 16 Blöcke nach oben und unten (Standard 32), Entfernung als 3D-Abstand | Ein Zeuge muss nah genug sein und nicht in einem ganz anderen Stockwerk stehen. Chunks sind für Admins eine leicht einstellbare Einheit | Wer außerhalb des Höhenfensters steht, wird gedämpft gelistet und zählt nicht als Zeuge. Die Hörweite `replay.voice-range-blocks` (48) dient nur der Anzeige |
| 6 | Stimme nur als Metadaten (wer, wann, wie lange, wer in Hörweite), keine Tonaufnahmen | Rechtslage in AT und EU, Datensparsamkeit | `voice.log-metadata`. `voice.record-audio` ist gesperrt. Tabellen `voice_events` und `voice_listeners`, kein Ton im Schema |
| 7 | Hopper-Verkehr wird zusammengefasst: ein Ereignis je Zeitfenster mit Menge | Sonst fluten Item-Farmen das Protokoll | `dna.hopper-aggregate-seconds` (Standard 5). Ereignisart `hopper_batch` in `item_events` |
| 8 | Aufbewahrung: Ein nächtlicher Löschauftrag (`RetentionJob`) räumt nach den Fristen auf, Akten bleiben für immer | So wenig und so kurz wie nötig, dazu Speicherplatz | `retention.*`, `case-files` ist gesperrt. Alle Zeitspalten sind indexiert |
| 9 | Empfehlung: Bewegungen als komprimierte Blöcke je Spieler und Minute statt einer Zeile je Messung | Bei 250 ms und im Mittel 10 Spielern online sind das 40 Messungen je Sekunde, rund 3,5 Millionen Zeilen am Tag und gut 100 Millionen in 30 Tagen | `position_blocks` mit Delta-Kodierung. Messungen ohne Änderung von Position und Blick entfallen. Radar und Replay entpacken im Speicher. `replay.sample-interval-ms` |
| 10 | Empfehlung: Nie im Haupt-Thread auf die Datenbank zugreifen. Ereignisse gehen in eine Warteschlange, ein eigener Schreib-Thread speichert sie gebündelt | Ein blockierter Haupt-Thread lässt den ganzen Server ruckeln | `LogWriter` und `Database`. Beim Ausschalten wird die Warteschlange noch geleert |
| 11 | Sicherheit: Zwei-Faktor und Audit-Log sind fest an, kritische Aktionen brauchen zusätzlich die Bestätigung im Spiel. Geheimnisse nur gehasht oder verschlüsselt, IP-Adressen nur als Hash | Das Werkzeug zeigt sensible Daten, wer es kapert, kann zusehen oder manipulieren | `security.*` (`two-factor` und `audit-log` gesperrt). `staff_accounts`, `audit_log` (nur anhängen, nie ändern) |
| 12 | Empfehlung: Das Dashboard spricht nur mit der API des Plugins, nie mit der Datenbank | Eine einzige Stelle für Rechte, Prüfung und Audit-Log | `ApiServer` im Plugin, später ein `ApiProvider` in `web/src/data/`, der den `MockProvider` ersetzt. Die API ist nur lokal oder hinter TLS erreichbar |
| 13 | Empfehlung: Zeiten in UTC als Epoch-Millisekunden speichern, in Europe/Vienna anzeigen | Das vermeidet Fehler beim Wechsel zwischen Sommer- und Winterzeit | `BIGINT`-Spalten (13.5). Replay-Zeitcodes im Format `hh:mm:ss.mmm` wie in Abschnitt 11 |

Zusätzlich enthält `ARCHITEKTUR.md`:

- einen Abschnitt Datenfluss mit einer kleinen Skizze: Ereignisse im Server, Warteschlange, Schreib-Thread, Datenbank, API des Plugins, Dashboard.
- eine Tabelle Fenster, Paket, Tabellen mit einer Zeile je Eintrag in `apps/registry.ts`.
- einen Abschnitt Datenschutz vor dem Echtbetrieb: Spieler vorher informieren (zum Beispiel in den Serverregeln und beim Beitritt), die Fristen aus `retention.*` einhalten, IP-Adressen nur gehasht speichern, Auskunft und Löschung auf Wunsch einer Person ermöglichen. Das Dokument ist keine Rechtsberatung und sagt das auch so.
- eine Liste Empfohlene Reihenfolge der späteren Umsetzung: Datenbank und Schreib-Thread, Protokollierung, Item-DNA, Radar und Replay, Sicherheit, Lockdown, API und Anbindung des Dashboards.
- einen Abschnitt Offen für alles, was du nicht entscheidest, etwa welche Voice-Chat-Lösung der Server nutzt (für die Metadaten), welches Datenbanksystem im Echtbetrieb läuft und wo die API gehostet wird.

**13.7 Prüfung**

- `plugin/` entspricht dem Baum aus 13.1. `./gradlew build` läuft durch. Das braucht Netz zum Paper-Repository, ist es gesperrt, vermerkst du das im BUILD-LOG und lässt den Build aus. Das erzeugte Jar kommt nicht ins Repository.
- `config.yml` stimmt Zeichen für Zeichen mit dem Block in 9.20 überein, und das Sync-Skript (oder der Vergleichstest) läuft.
- Es gibt kein Verhalten: Eine Suche in `plugin/src` findet keinen Treffer für `registerEvents`, `runTask`, `java.sql`, `HttpServer`, `ServerSocket` und `new Thread`.
- `docs/DB-SCHEMA.md` enthält alle 20 Tabellen aus 13.5 mit Spalten und Typen sowie das Mermaid-Diagramm. Jede Entität aus `types.ts` ist einer Tabelle zugeordnet.
- `docs/ARCHITEKTUR.md` enthält alle 13 Entscheidungen aus 13.6 und die fünf Zusatzteile.
- `plugin/README.md` erklärt in zehn Zeilen, was das Skelett ist, was fehlt und wo es weitergeht.

## 14. Arbeitsplan in Etappen mit Fertig-Kriterien

Die Etappen sind verbindlich (Abschnitt 1): Du darfst sie verfeinern und Unterschritte ergänzen, aber keine Etappe streichen oder überspringen. Die Reihenfolge folgt den Abhängigkeiten: erst die Werkzeuge, dann die Hülle, dann die Fenster, dann 3D, dann die Politur. Nimm dir für jede Etappe so viel Zeit, wie sie braucht. Eine Etappe, die fertig und gut ist, zählt mehr als drei, die halb stehen.

**14.1 Überblick**

| Etappe | Titel | Inhalt | Umfang |
| --- | --- | --- | --- |
| 0 | Fundament | Repo, Next.js, Playwright, Vitest, BUILD-LOG, CREDITS, Marke, Schriften | klein |
| 1 | Design-System, Themes, Sound | Abschnitte 6 und 7, `/styleguide` | groß |
| 2 | OS-Hülle | Boot, Login, Sicherheitsdialoge, Desktop, Taskleiste, Fenster-Manager, Registry (9.1 bis 9.7) | groß |
| 3 | Daten und P0-Fenster in 2D | Abschnitt 5, MockProvider, 9.9 bis 9.12 | groß |
| 4 | P1-Fenster | 9.14 bis 9.22, config.yml mit Sync | sehr groß |
| 5 | 3D-Archiv | 9.8, Abschnitt 10, Grafikschicht, Texturen | sehr groß |
| 6 | 3D-Replay | 9.13, Abschnitt 11, Welt, Choreografie, Kameras | sehr groß |
| 7 | 3D-Themes, Sound, Leistung | Rest von Abschnitt 12, Sound-Durchgang, Budgets | groß |
| 8 | Plugin-Skelett und Doku | Abschnitt 13 | klein |
| 9 | P2, Querschnitt, Abnahme | 9.23, 9.24, Abschnitt 15, README | mittel |

**14.2 Rhythmus jeder Etappe**

1. Lies die genannten Abschnitte noch einmal und trage im BUILD-LOG einen Plan von drei bis acht Zeilen ein.
2. Baue die Etappe. Zwischencommits sind erlaubt.
3. Prüfe: `npm run typecheck`, `npm run lint` und `npm run build`, dann Dev-Server und Playwright-Screenshots aller neuen Screens in allen drei Themes. Die Konsole bleibt ohne Fehler und Warnungen.
4. Sieh dir die Bilder wirklich an und vergleiche sie mit der Beschreibung im Doc. Was abweicht, behebst du, bis es stimmt.
5. Aktualisiere das BUILD-LOG (Vorlage unten) und `docs/screenshots/INDEX.md`, dann committe als `Etappe N: Titel`.
6. Erst dann beginnt die nächste Etappe. Lässt sich ein Teil nicht in vertretbarer Zeit lösen, nimmst du die einfachere Variante aus diesem Doc oder vereinfachst das Feature, vermerkst es im BUILD-LOG unter Offen und machst weiter. Eine blockierte Etappe gibt es nicht.

```
## Etappe N: Titel
Status:          offen, läuft oder fertig        Datum: 2026-12-..
Fertig:          …
Offen:           …
Entscheidungen:  …
Credits:         verbraucht 0, Rest 50
Screenshots:     siehe docs/screenshots/INDEX.md
Commit:          Hash
```

**14.3 Screenshots**

- Ablage in `docs/screenshots/`, Dateiname `<name>-<theme>.png` mit den Themes `realistic`, `watercolor` und `pixel`. Für 3D gelten die Namen aus 10.8, 11.10 und 12.10.
- Viewport 1440×900, falls nicht anders angegeben, reduzierte Bewegung aus. Das Skript `shoot.mjs` (Etappe 0) erledigt das, du fotografierst nie von Hand.
- `docs/screenshots/INDEX.md` ist eine Tabelle Screen × Theme mit Dateiname und Haken. Sie wächst mit jeder Etappe, in Etappe 7 ist sie vollständig, in Etappe 9 wird sie geprüft.

**Etappe 0: Fundament** (Quellen: Abschnitte 3, 4 und 8)

- Liefern:
  - Das Repo nach dem Baum in Abschnitt 4: `web/`, `docs/`, `README.md` und ein leerer Ordner `plugin/` mit `.gitkeep`. `git init` mit Hauptzweig `main` und eine `.gitignore` (zum Beispiel `node_modules`, `.next`, `*.generated.ts`, Gradle-Ausgaben).
  - Next.js mit App Router und strengem TypeScript, dazu ESLint und Prettier. npm-Skripte `dev`, `build`, `lint`, `typecheck`, `test` und `shoot`.
  - Playwright mit Chromium und das Skript `web/scripts/shoot.mjs`. Es öffnet eine Route (`--route`, `--name`, `--themes`, Standard alle drei), setzt `data-theme` auf `<html>`, wartet auf `document.fonts.ready`, speichert `docs/screenshots/<name>-<theme>.png` und listet Konsolenfehler, Warnungen und jede Anfrage, die nicht an localhost geht. Bei einem Fund endet es mit Exitcode 1. Chromium startet mit Software-GL (12.10).
  - Vitest, vorerst nur für `choreo/` (11.10) und die Config-Prüfung (13.4).
  - `docs/BUILD-LOG.md` mit dem Etappenplan und `docs/CREDITS.md` mit dem Startstand. Das Higgsfield-Guthaben fragst du nur ab und trägst es ein, erzeugt wird noch nichts.
  - `config/brand.ts` mit OS-Name, Servername, Kamera-Marke und den Aktenzeichen aus Abschnitt 5, dazu die Schriften aus Abschnitt 6 lokal per `@fontsource`.
  - `i18n/de.ts` als Anfang der zentralen Textdatei für alle sichtbaren Oberflächentexte (9.24). Jede spätere Etappe ergänzt sie.
- Fertig, wenn:
  - `npm run typecheck`, `lint` und `build` laufen ohne Fehler.
  - `npm run shoot -- --route / --name start` schreibt drei Bilder und meldet nichts.
  - Lässt sich Chromium nicht installieren (zum Beispiel wegen gesperrtem Netz), vermerkst du das im BUILD-LOG und arbeitest weiter. Die Pflicht zur Sichtprüfung entfällt dann nur aus diesem Grund.

**Etappe 1: Design-System, Themes und Sound** (Quellen: Abschnitte 6 und 7)

- Liefern:
  - Den Theme-Motor nach Abschnitt 6: Tokens als CSS-Variablen je `data-theme`, `ThemeProvider`, Live-Umschaltung mit den drei Übergangseffekten, `prefers-reduced-motion`. Im `localStorage` liegen nur Theme und Lautstärke (mit try/catch).
  - Alle Komponenten in `ui/` in allen drei Themes, dazu die Icons.
  - Die Sound-Engine `audio/engine.ts` nach Abschnitt 7 mit Lautstärke, Stumm und allen Sounds der Liste, synthetisiert, je Theme.
  - Die Route `/styleguide` mit allen Komponenten, Icons, Farbfeldern, Schriftproben, Sound-Testknöpfen und dem Theme-Umschalter (auch per `?theme=`).
- Fertig, wenn:
  - Das Umschalten wirkt sofort und ohne Neuladen, Eingaben und Scrollposition bleiben erhalten.
  - `styleguide-<theme>.png` und `styleguide-icons-<theme>.png` sind angesehen und stimmen mit Abschnitt 6 überein (Farben, Schriften, Effekte).
  - Der Textkontrast liegt bei mindestens 4,5:1 (zum Beispiel mit `@axe-core/playwright` geprüft), die Schrift bei mindestens 12 px, im Pixel-Theme 14 px.
  - Alle Testknöpfe lösen ihren Sound ohne Konsolenfehler aus, und kein Sound übersteuert (Spitzenwert unter 1,0, zum Beispiel mit einem `OfflineAudioContext` gemessen).

**Etappe 2: OS-Hülle** (Quellen: 9.1 bis 9.7 und die Fenster-Registry in Abschnitt 9)

- Liefern:
  - Boot (9.1), Login (9.2), die Sicherheitsstufen als Dialoge (9.3 und 9.4), Desktop mit Icons (9.5), Taskleiste und Startmenü (9.6), den Fenster-Manager (9.7) und das Dialogsystem samt `notAvailable`.
  - `apps/registry.ts` mit allen 15 Programmen der Fenster-Registry (9.8 bis 9.22) und den P2-Einträgen (9.23). Jedes öffnet vorerst ein Platzhalterfenster mit Titel, Icon, Startgröße und Menügruppe.
  - Im Fensterrahmen die Zustände loading, empty und error, erzwingbar per `?state=` (nur Entwicklungsmodus), und den Hinweisdialog unter 1280×720.
- Fertig, wenn:
  - Boot, Login, Sicherheitsstufe und Desktop lassen sich in allen drei Themes durchklicken, der Boot ist per Taste überspringbar.
  - Fenster lassen sich öffnen, ziehen, in der Größe ändern, minimieren, maximieren, schließen und fokussieren, die Taskleiste folgt. Zehn offene Fenster laufen ohne Ruckeln.
  - Screenshots `boot`, `login`, `desktop`, `startmenue` und `fenster`, jeweils mit `<theme>`, sind angesehen und stimmen mit der Beschreibung überein.

**Etappe 3: Daten und P0-Fenster in 2D** (Quellen: Abschnitt 5 und 9.9 bis 9.12)

- Liefern:
  - `data/types.ts`, `provider.ts` und den `MockProvider` mit allen Drehbuch-Daten aus Abschnitt 5 (die Replay-Choreografie entsteht erst in Etappe 6), Füllmaterial aus dem geseedeten Zufallsgenerator und künstliche Latenz von 150 bis 600 ms.
  - DNA\_SUCHE (9.9), ONLINE\_TRACKER (9.10), LOCKDOWN (9.11) und CHAT\_INTERCEPT (9.12) mit allen Zuständen, PIN- und `/auth`-Dialogen und Interaktionen. Die Schaltflächen, die ARCHIV oder REPLAY öffnen, rufen schon die Einstiegsfunktionen auf (`openReplay` aus 11.1 und die Archiv-Einstiege aus Abschnitt 10), die bis Etappe 5 und 6 nur einen Platzhalter öffnen.
- Fertig, wenn:
  - Alle Werte kommen aus dem Provider, nichts Fachliches steht fest im JSX.
  - Die Fixwerte aus Abschnitt 5 erscheinen exakt, geprüft mit Playwright-Assertions (Aktenzeichen, Zeiten, Entfernungen, Zeugenzeilen).
  - Alle Zustände sind per `?state=` erreichbar und fotografiert, je Fenster mindestens die Hauptansicht und ein Dialog in allen Themes.

**Etappe 4: P1-Fenster** (Quellen: 9.14 bis 9.22)

- Liefern:
  - SERVER\_PANEL (9.14), SPIELER (9.15), KARTE (9.16, mit eigenem Gelände-Generator, Zoom, Verschieben, Ebenen und Zeitleiste), INVENTAR (9.17), ROLLBACK (9.18), FORUM (9.19), EINSTELLUNGEN (9.20), ADMIN\_TOOLS (9.21) und ALARME (9.22).
  - Für EINSTELLUNGEN legst du schon jetzt `plugin/src/main/resources/config.yml` (Block aus 9.20) und das Sync-Skript an (13.4). Den Rest von `plugin/` baust du in Etappe 8.
- Fertig, wenn:
  - Jede Aktion verhält sich wie in 9.14 bis 9.22 beschrieben, nicht verfügbare Aktionen führen zu `notAvailable`.
  - Der Reiter config.yml zeigt die Datei aus dem Plugin-Ordner (der Sync läuft), gesperrte Schalter sind nicht änderbar.
  - Die Karte lässt sich flüssig zoomen und verschieben (Canvas, Gelände einmal vorberechnet).
  - Screenshots aller neun Fenster liegen in allen Themes vor und sind angesehen.

**Etappe 5: 3D-Archiv** (Quellen: 9.8, Abschnitt 10, 12.1 bis 12.4 und Abschnitt 8)

- Liefern:
  - Die Grafikschicht `web/src/theme/gfx/` aus 12.1 (Fähigkeitsprüfung, Kontext-Register, Qualität, `MaterialLibrary`, Post-Ketten).
  - ARCHIV\_2026.exe nach 9.8 und Abschnitt 10: Szene, Schrank, Schubladen, Ordner, Blättern, Seitentexturen, Overlay, 2D-Listenfallback und `mock/archive.ts`.
  - Materialien und Post-Processing des Archivs in allen drei Themes (12.2 bis 12.4).
  - Texturen: erst die prozeduralen Varianten. Danach darfst du die Texturen 1 bis 4 aus der Prioritätenliste in Abschnitt 8 erzeugen, wenn sie sichtbar besser sind und die Regeln dort eingehalten werden. Alles steht in `docs/CREDITS.md`.
- Fertig, wenn:
  - Die Prüfliste 10.8 ist erfüllt, einschließlich 30 Öffnen-Schließen-Zyklen ohne Fehler und ohne wachsenden Speicher.
  - Das Archiv zeigt in allen drei Themes die Pflichtmerkmale aus 12.10.
  - `?quality=aus` zeigt die 2D-Liste, `?quality=niedrig` läuft flüssig, und bei Hoch bleiben es höchstens 120 Draw Calls (gemessen mit `window.__gfx.info()`, das du hier schon anlegst).
  - Die Screenshots aus 10.8 liegen vor und stimmen mit der Beschreibung überein.

**Etappe 6: 3D-Replay** (Quellen: 9.13, Abschnitt 11, 12.5 und 12.6)

- Liefern:
  - REPLAY.exe vollständig nach Abschnitt 11. Baue in dieser Reihenfolge: Weltgenerator, Figuren und Item, Choreografie samt Vitest-Tests, Kameras, Zeitleiste und Transport, Seitenpanel, Effekte, Zustände und 2D-Fallback.
  - Atlas, Skins, Himmel und Röntgenblick je Theme (12.5 und 12.6).
- Fertig, wenn:
  - Die Prüfung 11.10 ist vollständig erfüllt (24 Screenshots, alle Assertions, Vitest-Tests).
  - Das Replay läuft in allen drei Themes und auf den Stufen Hoch, Mittel und Niedrig.
  - 100 zufällige Seeks und 20 Öffnen-Schließen-Zyklen laufen ohne Konsolenfehler und ohne wachsenden Speicher. Bei Hoch sind es höchstens 150.000 Dreiecke und 250 Draw Calls.
  - Die Minikarte (Taste K) ist P2 und kommt erst in Etappe 9.

**Etappe 7: 3D-Themes, Sound und Leistung** (Quellen: 12.7 bis 12.10, Abschnitt 7 und Abschnitt 3)

- Liefern:
  - Den Themewechsel im laufenden 3D (12.7), die Qualitätsstufen mit Auto-Messung (12.8), Kontextverlust und reduzierte Bewegung (12.9), `/styleguide/gfx` mit Reglern und `window.__gfx`.
  - Den Sound-Durchgang: Jeder Sound aus Abschnitt 7 hängt an seiner Aktion, in den Fenstern und im 3D (Schublade, Blättern, Stempel, Replay-Marken), je Theme mit der richtigen Klangfarbe und stimmigen Lautstärken.
  - Den Leistungsdurchgang nach Abschnitt 3: 3D-Szenen per dynamischem Import, die Größen aus der `next build`-Ausgabe im BUILD-LOG, jede neue Abhängigkeit über 5 MB begründet.
- Fertig, wenn:
  - 12.10 ist erfüllt: Themewechsel-Test mit offenem ARCHIV und REPLAY, Pixel-Palettentest (mindestens 98 %) und die Budgets.
  - `docs/screenshots/INDEX.md` listet jeden Screen in allen drei Themes mit Haken, nichts fehlt.
  - Alle Fenster sind in allen drei Themes einmal durchgesehen, Auffälligkeiten sind behoben oder stehen im BUILD-LOG.

**Etappe 8: Plugin-Skelett und Doku** (Quelle: Abschnitt 13)

- Liefern: den Ordner `plugin/`, `docs/DB-SCHEMA.md`, `docs/ARCHITEKTUR.md` und `plugin/README.md` nach Abschnitt 13. Die `config.yml` und das Sync-Skript stehen seit Etappe 4.
- Fertig, wenn: die Prüfung 13.7 erfüllt ist.

**Etappe 9: P2, Querschnitt und Abnahme** (Quellen: 9.23, 9.24 und Abschnitt 15)

- Liefern:
  - Die P2-Programme und -Elemente aus 9.23 (Papierkorb, Eigenschaften, Über VAULT-OS, Hilfe, Notizblock, Task-Manager, Bildschirmschoner und was dort sonst steht), den CRT-Monitor im Archiv (Abschnitt 10) und die Minikarte im Replay (11.7), soweit dort als P2 markiert.
  - Den Querschnitt 9.24 noch einmal über alle Fenster.
  - Das Skript `web/scripts/tour.mjs` (npm-Skript `tour`, Parameter `--theme`) für den Rundgang aus 15.2. Dieselben Schritte stehen als nummerierte Liste im README.
  - `README.md` im Repo-Stamm: Start, Struktur, Themes, bekannte Lücken.
- Fertig, wenn:
  - Die Abnahme-Checkliste (Abschnitt 15) ist komplett durchgegangen. Jeder Punkt hat im BUILD-LOG ein Ergebnis: erfüllt oder abweichend mit Begründung.
  - Der Dev-Server startet frisch aus dem Repo (`npm install`, `npm run dev`), und alle Screens funktionieren.

## 15. Abnahme-Checkliste

Diese Liste gehst du in Etappe 9 Punkt für Punkt durch. Im BUILD-LOG trägst du für jeden Punkt ein Ergebnis ein: erfüllt, oder abweichend mit Begründung und Plan. Wo eine Methode genannt ist, ist sie Pflicht (Playwright, Messung, Suche), alles andere prüfst du an den Screenshots mit eigenen Augen. Eine Abweichung ist erlaubt, ein ungeprüfter Punkt nicht.

**15.1 Prüfpunkte**

**A. Hülle und Bedienung**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| A1 | Boot (etwa 6 s, jede Taste überspringt), Login, Sicherheitsstufe und Desktop lassen sich in allen drei Themes durchklicken | Rundgang (15.2) |
| A2 | Login: ein leeres Feld oder das Passwort `falsch` zeigt den Fehlerdialog, alles andere lässt durch | Playwright |
| A3 | Alle 15 Programme der Fenster-Registry öffnen mit Startgröße, Titelleiste und Icon. Ziehen, Größe ändern, minimieren, maximieren, schließen und fokussieren funktionieren, Position und Größe bleiben pro Sitzung erhalten | Playwright |
| A4 | Höchstens ein ARCHIV\_2026-Fenster und ein REPLAY-Fenster gleichzeitig, ein zweiter Versuch fokussiert das vorhandene | Playwright |
| A5 | Jede Schaltfläche reagiert sichtbar, Nicht-Angeschlossenes öffnet über `notAvailable` das Hinweisfenster, nie ein leeres Nichts | Suche nach leeren Klick-Handlern (kein Treffer) und Stichprobe von 20 Schaltflächen |
| A6 | Unter 1280×720 erscheint der Hinweisdialog im Theme-Stil | Playwright mit Viewport 1024×600 |
| A7 | Tastatur: Alt+W, Alt+Q, Alt+M, F1 und Esc wirken wie in 9.24, die Tab-Reihenfolge ist logisch, der Fokus ist in jedem Theme sichtbar | Playwright |

**B. Inhalte der Fenster**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| B1 | Die Fixwerte aus Abschnitt 5 erscheinen exakt (Aktenzeichen, Item-IDs, Zeiten, Entfernungen, Zeugenzeilen) | Playwright-Assertions |
| B2 | Alle datengetriebenen Fenster zeigen Laden, Normal, Leer und Fehler. `?state=` erzwingt jeden Zustand im Entwicklungsmodus und ist im Produktionsbuild ohne Wirkung | Playwright, dazu `npm run build` und `npm run start` |
| B3 | PIN- und `/auth`-Dialoge erscheinen genau an den Stellen der Spalte Absicherung in der Fenster-Registry | Zeile für Zeile gegen die Tabelle |
| B4 | KARTE enthält alle Orte aus Abschnitt 5, EINSTELLUNGEN zeigt die `config.yml` aus dem Plugin-Ordner, gesperrte Schalter sind nicht änderbar | Screenshot, Playwright (Schalter deaktiviert) |
| B5 | Alle sichtbaren Texte stehen in `i18n/de.ts`. Zahlen und Zeitstempel folgen 9.24 (Komma in Texten, Punkt bei Koordinaten und Zeitstempeln) | Suche nach deutschem Klartext in JSX (kein Treffer), Stichprobe |

**C. 3D-Archiv**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| C1 | Prüfliste 10.8 komplett: sieben Zustände in allen drei Themes fotografiert, alle 37 Ordner erreichbar, die vier Hauptakten mit allen Seiten, 30 Öffnen-Schließen-Durchläufe ohne Fehler und ohne steigenden Speicher | Playwright |
| C2 | Die Suche nach `88492` öffnet die Schublade 2026 und hebt die Akte hervor | Playwright |
| C3 | Die Seiten sind in allen drei Themes lesbar und blenden beim Themewechsel in 300 ms über | Screenshots |
| C4 | \[3D-TATORT-REPLAY GENERIEREN\] zeigt den 3-Sekunden-Dialog und öffnet REPLAY.exe mit dem Fall | Playwright |
| C5 | Mit `?quality=aus` erscheint die 2D-Liste, alle Ordner bleiben erreichbar | Playwright |

**D. 3D-Replay**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| D1 | Prüfung 11.10 komplett (24 Screenshots, alle Assertions, Vitest-Tests) | siehe 11.10 |
| D2 | Alle fünf Kameras zeigen ein Bild, Röntgen, Auto-Regie, Zeitleiste, Marker, Chat- und Stimmblasen funktionieren | Playwright, Screenshots |
| D3 | Die drei Zeitfenster aus 11.1 öffnen mit den angegebenen Zeiten, ein Fenster außerhalb der Daten zeigt Keine Daten | Playwright |
| D4 | Die Zeugenzeilen stimmen an den beiden Fixzeitpunkten mit Abschnitt 5 überein | Assertion |
| D5 | Ohne WebGL zeigt das Replay die 2D-Karte mit Hinweis | Playwright mit `?quality=aus` |

**E. Themes und Sound**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| E1 | Jeder Screen aus `docs/screenshots/INDEX.md` existiert in allen drei Themes und wurde angesehen | INDEX-Datei |
| E2 | Das Umschalten wirkt live in 2D und 3D ohne Zustandsverlust (Fenster, Scrollpositionen, 3D-Kameras). Zehnmal wechseln bei offenem ARCHIV und REPLAY, danach keine Fehler und stabiler Speicher | 12.10 |
| E3 | Die Themes unterscheiden sich unverkennbar: Realistisch als Windows-95-Behörden-OS, Aquarell als Skizzenbuch mit Tintenlinien und Druckversatz, Pixel mit EGA-16-Palette und sichtbarem Raster. Im Pixel-Theme liegen mindestens 98 % der Pixel in der Palette | Screenshots, Palettentest aus 12.10 |
| E4 | Jeder Sound der Liste in Abschnitt 7 hängt an seiner Aktion, Lautstärke und Stumm wirken | Suche nach jedem Sound-Namen im Code (mindestens ein Aufruf außerhalb der Engine) |
| E5 | Vor der ersten Eingabe startet kein Ton, in der Konsole steht keine AudioContext-Warnung, und kein Sound übersteuert | Playwright, Messung wie in Etappe 1 |

**F. Leistung und Qualität**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| F1 | Budgets bei Hoch: Replay höchstens 150.000 Dreiecke und 250 Draw Calls, Archiv höchstens 120 Draw Calls | `window.__gfx.info()` |
| F2 | Die Stufen Hoch, Mittel, Niedrig und Aus funktionieren in beiden 3D-Fenstern | `?quality=` |
| F3 | Keine Konsolenfehler und keine Warnungen auf allen Screens in allen Themes | `shoot.mjs` und Rundgang |
| F4 | Keine Anfragen nach außen, alles geht an localhost | `shoot.mjs` |
| F5 | Die Startseite lädt weder three.js noch die 3D-Szenen, sie kommen erst beim Öffnen der Fenster | Netzwerkliste im Playwright-Lauf |
| F6 | `prefers-reduced-motion` ersetzt Fensteranimationen, Boot, Blättern, Kamerafahrten und bewegte Shader durch Einblenden oder Standbilder | Playwright mit reduzierter Bewegung |
| F7 | Textkontrast mindestens 4,5:1, Schrift mindestens 12 px (Pixel 14 px), Icon-Buttons mit `aria-label`, Fenster mit `role=dialog` und `aria-labelledby` | `@axe-core/playwright` und Stichprobe |

**G. Recht und Hygiene**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| G1 | Keine Mojang- oder Microsoft-Assets, keine echten Marken, keine 1:1-Nachbauten von Referenzen. Die Kamera-Marke heißt BC-04 // VAULT-CAM | Suche nach Markennamen, Durchsicht von Texturen und Skins |
| G2 | Jede generierte oder importierte Datei steht in `docs/CREDITS.md` mit Herkunft und Lizenz. Der Higgsfield-Verbrauch liegt bei höchstens 30 von 50 Credits und ist mit Datum, Zweck, Prompt, Dateiname, Credits und Restguthaben belegt | Durchsicht der Datei |
| G3 | Das Projekt läuft ohne generierte Assets: Benenne `web/public/assets/generated/` testweise um, dann starten Build und alle Screens mit den prozeduralen Varianten | Playwright |
| G4 | Keine Secrets im Repo, alle Schriften lokal und unter freier Lizenz (OFL) | Suche nach Schlüsseln und Tokens, Durchsicht von `package.json` |

**H. Plugin, Doku und Repo**

| Nr. | Prüfpunkt | Methode |
| --- | --- | --- |
| H1 | Prüfung 13.7 ist erfüllt | siehe 13.7 |
| H2 | `docs/BUILD-LOG.md` ist aktuell: jede Etappe mit Status, Entscheidungen und Credits | Durchsicht |
| H3 | `README.md` erklärt Start, Struktur, Themes und bekannte Lücken und enthält den Rundgang aus 15.2 | Durchsicht |
| H4 | Ein frischer Klon startet mit `npm install` und `npm run dev` ohne weitere Schritte, `npm run build` läuft fehlerfrei | frischer Klon in einem Temp-Ordner |
| H5 | Pro Etappe gibt es mindestens einen Commit `Etappe N: Titel` | `git log` |

**15.2 Rundgang**

Das Skript `web/scripts/tour.mjs` (npm-Skript `tour`, Parameter `--theme`) führt den Rundgang aus, fotografiert jeden Schritt als `tour-NN-<schritt>-<theme>.png` und endet mit Exitcode 1 bei jedem Konsolenfehler. Dieselben Schritte stehen als nummerierte Liste im README, damit der Auftraggeber (der Mensch, der dir dieses Doc gegeben hat) sie in zehn Minuten von Hand nachgehen kann.

1. Boot mit einer Taste überspringen, Login mit beliebigen Eingaben, Sicherheitsstufe bestätigen, Desktop.
2. ARCHIV\_2026.exe öffnen und `88492` suchen: Die Schublade 2026 öffnet sich, die Akte ist hervorgehoben.
3. Die Akte öffnen und bis zur Seite 5 (Radar) blättern.
4. &#91;3D-TATORT-REPLAY GENERIEREN\] drücken: erst der Dialog, dann öffnet REPLAY.exe mit dem Fall.
5. Alle fünf Kameras durchschalten, Röntgen an und aus, die Zeitleiste auf 00:33:40.412 setzen.
6. Das Theme auf Aquarell und dann auf Pixel umschalten, bei offenem ARCHIV und REPLAY, jeweils mit Screenshot.
7. ONLINE\_TRACKER öffnen, dann LOCKDOWN öffnen, einen Lockdown auslösen wollen (der PIN-Dialog erscheint) und abbrechen.
8. KARTE öffnen, auf den Mineneingang zentrieren und die Ebene Y 12 wählen.
9. EINSTELLUNGEN öffnen und den Reiter config.yml zeigen.
10. Alles schließen, den Task-Manager (P2) öffnen und beenden.

## 16. Annahmen und offene Punkte

Diese Annahmen hat der Auftraggeber noch nicht ausdrücklich bestätigt. Du baust nach ihnen. Sagt er später etwas anderes, gilt das.

**16.1 Annahmen**

| Nr. | Annahme | Steht in |
| --- | --- | --- |
| 1 | Du arbeitest in Claude Code mit Dateizugriff und Terminal im Projektordner, der Web-Stack ist Next.js mit npm | Abschnitt 4 |
| 2 | Nur Desktop-Browser (aktuelles Chrome oder Edge), Mindestgröße 1280×720, kein Handy-Layout | Abschnitt 2 |
| 3 | Die Oberfläche ist deutsch, alle Texte stehen in `i18n/de.ts` | 9.24 |
| 4 | Alles ist erfunden und fiktiv: `VAULT-OS 95`, Server `EICHENHAIN`, Plugin `VaultLog`, Kamera `BC-04 // VAULT-CAM`, die Figuren SpielerA, SpielerX, SpielerY, SpielerZ und ADMIN\_01. Echte Namen lassen sich später in `config/brand.ts` und `data/mock/` einsetzen | Abschnitte 4 und 5 |
| 5 | Das Drehbuch ist in sich stimmig: Der Fall spielt am Montag, 07.12.2026, Mock-Jetzt ist 19:20:00, die Replay-Daten reichen von 00:30:00 bis 00:38:45 | Abschnitt 5 |
| 6 | Higgsfield: höchstens 30 von 50 Credits, nur für die Texturen 1 bis 4 aus Abschnitt 8. Sounds werden standardmäßig synthetisiert | Abschnitte 7 und 8 |
| 7 | Datenbank im Schema-Entwurf: SQLite für den Start, später MariaDB oder PostgreSQL möglich | 13.5 |
| 8 | Plugin: Paketname `net.eichenhain.vaultlog`, Paper-API und Java-Version laut Paper-Doku zum Zeitpunkt des Baus | 13.2 |
| 9 | Dieses Doc ist keine Rechtsberatung. Die Datenschutzhinweise in `ARCHITEKTUR.md` sind ein Anfang und ersetzen keine Prüfung vor dem Echtbetrieb mit echten Spielern | 13.6 |

Was nicht zum Auftrag gehört (echte Funktion, Handy-Layout, Video-Export, Voice-Aufnahme, echte Anmeldung, echte Minecraft-Daten), steht in Abschnitt 2.

**16.2 Offene Fragen an den Auftraggeber**

Du stellst diese Fragen nicht. Du baust mit der Standardantwort und vermerkst im BUILD-LOG, dass die Frage offen ist.

- Heißt der echte Server anders als EICHENHAIN, und soll das Betriebssystem einen anderen Namen tragen? Standard: Die erfundenen Namen bleiben.
- Soll das Replay später echte Skins oder eigene bekommen? Standard: erfundene Skins.
- Wie soll das Dashboard später erreichbar sein: nur lokal, per VPN oder öffentlich? Standard: nur lokal, die Entscheidung fällt vor dem Echtbetrieb.
- Welche Voice-Chat-Lösung nutzt der Server? Standard: offen, vermerkt in `ARCHITEKTUR.md`.
- Welches Datenbanksystem läuft im Echtbetrieb? Standard: SQLite für den Start.
- Sollen mehr als 30 der 50 Credits freigegeben werden? Standard: nein.

**16.3 Vorrang bei Widersprüchen**

- Konkrete Zahlen und Werte gehen vor allgemeinen Beschreibungen.
- Für Daten gilt Abschnitt 5, für das Aussehen gelten die Abschnitte 6 und 12, für das Verhalten die Abschnitte 9 bis 11.
- Findest du einen echten Widerspruch, den du nicht auflösen kannst, nimmst du die einfachere Lesart, baust sie und trägst Fund und Entscheidung ins BUILD-LOG ein.
