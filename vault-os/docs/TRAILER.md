# Trailer: Lautheit (Opus 5.5)

## Ziele

Gemessen an der fertigen MP4 nach der AAC-Kodierung:

- integrierte Lautheit -14,0 ± 0,5 LUFS (also -14,5 bis -13,5),
- True Peak höchstens -1,0 dBTP,
- der Lautheitsumfang (LRA) ist gewollt hoch und darf sich durch die Endstufe um höchstens
  1 LU ändern.

## Messen

```bash
python3 web/scripts/trailer/edit.py measure <datei.mp4> …
```

Der Messlauf nutzt den ffmpeg-Filter `loudnorm` nur im Analysemodus (EBU R128) und ändert
die Dateien nicht. Die Spalte „Prüfung“ zeigt PASS oder FAIL nach den Zielen oben, die LRA
ist nur Anzeige. Fällt eine Datei durch, endet der Lauf mit Exit-Code 1.

## Endstufe in `edit.py`

Jeder Schnitt mit `edit.py` läuft am Ende durch eine Endstufe, ein Nachschritt außerhalb
des Skripts ist nicht mehr nötig:

1. `mix_audio` sättigt den Mix wie bisher mit `tanh` und gibt das Float-Signal zurück. Hart
   abgeschnitten wird dort nichts mehr.
2. Die Endstufe misst die Lautheit und rechnet einen festen Gain auf -14,0 LUFS. Ein fester
   Gain lässt die Dynamik stehen, `loudnorm` im dynamischen Modus wird nicht benutzt.
3. Danach kommt der Limiter `alimiter` mit 4-facher Abtastrate, damit er auch Spitzen
   zwischen den Samples erfasst. Er zielt auf -1,5 dBFS, weil AAC Spitzen noch anheben kann.
4. Das Bild wird einmal kodiert. Die Tonspur geht als AAC 192 kbit/s dazu (Bild per
   `-c:v copy`), dann wird die fertige MP4 gemessen.
5. Verfehlt sie ein Ziel, senkt die Endstufe die Grenze des Limiters um den Überschuss plus
   0,2 dB, gleicht die Lautheit mit dem Gain aus und kodiert neu. Nach 6 Durchläufen ohne
   Erfolg bricht sie mit einer Fehlermeldung ab. Ebenso bricht sie ab, wenn sich die LRA um
   mehr als 1 LU verschiebt.

`python3 edit.py remaster <video.mp4> <audio.wav> <out.mp4>` schickt eine fertige Tonspur
durch dieselbe Endstufe und übernimmt das Bild unverändert. `python3 edit.py selftest`
prüft die Endstufe an einem Testsignal (unten).

## Werte der ausgelieferten Dateien

Gemessen am 12.12.2026 an den Dateien in den Projektdateien (`game-server/vault-os/trailer/`).
Die Videos selbst liegen nicht im Repository.

| Datei | Länge | Integrierte Lautheit | True Peak | LRA | Prüfung |
|---|---|---|---|---|---|
| `trailer-1-realistisch-v2.mp4` | 48,0 s | -14,4 LUFS | -1,4 dBTP | 22,2 LU | PASS |
| `trailer-2-aquarell.mp4` | 48,0 s | -14,0 LUFS | -1,7 dBTP | 4,9 LU | PASS |
| `trailer-3-pixel.mp4` | 48,0 s | -14,2 LUFS | -2,3 dBTP | 4,7 LU | PASS |
| `trailer-4-alle-themes.mp4` | 62,3 s | -14,1 LUFS | -1,9 dBTP | 20,2 LU | PASS |
| `trailer-1-realistisch.mp4` (ersetzt durch v2) | 48,0 s | -14,1 LUFS | +0,1 dBTP | 22,7 LU | FAIL |

So ist Trailer 1 v2 entstanden: Die Quelle war `work/vault-os-trailer-realistic/audio.wav`
aus dem Arbeitsordner, also die Tonspur vor der AAC-Kodierung. Es gab dadurch keine
doppelte AAC-Kodierung. Das Bild wurde mit `-c:v copy` übernommen, der MD5-Wert des
Videostroms ist in alter und neuer Datei gleich. Die Endstufe brauchte zwei Durchläufe:

- Durchlauf 1 kam bei Grenze -1,5 dBFS auf -0,5 dBTP.
- Durchlauf 2 kam bei Grenze -2,2 dBFS auf -1,4 dBTP.

Die LRA der Tonspur ging von 23,0 auf 22,2 LU zurück. Die neue Datei ist 19 ms kürzer, weil
das AAC-Polster am Ende fehlt. Die alte Datei bleibt unverändert liegen.

Die Trailer 2 bis 4 erfüllen die Ziele und wurden nicht neu erzeugt. Ihre Pegel stammen
noch aus dem festen Nachschritt vor der Endstufe: Die Tonspur wurde um 0, -0,8, -3,2 und
-1,8 dB für die Trailer 1 bis 4 abgesenkt.

## Neuschnitt ohne Nachschritt

Zur Kontrolle habe ich alle vier Trailer mit `edit.py` aus den Aufnahmen neu geschnitten.
Es gab dabei keinen Nachschritt. Die Endstufe hat die Ziele allein erreicht:

| Neuschnitt | Integrierte Lautheit | True Peak | LRA | Durchläufe | Prüfung |
|---|---|---|---|---|---|
| Realistisch | -14,4 LUFS | -1,3 dBTP | 22,0 LU | 2 | PASS |
| Aquarell | -14,0 LUFS | -1,5 dBTP | 4,9 LU | 1 | PASS |
| Pixel | -14,1 LUFS | -2,4 dBTP | 4,7 LU | 1 | PASS |
| Alle Themes | -14,1 LUFS | -2,1 dBTP | 20,3 LU | 1 | PASS |

Diese Neuschnitte sind nicht ausgeliefert. Sie liegen nur im Arbeitsordner der Sitzung.

## Testsignal

`python3 edit.py selftest` erzeugt mit ffmpeg (`aevalsrc`) ein 20 s langes Signal:

- 10 s leiser und 10 s lauter Sinus (220 Hz, 16 dB Unterschied),
- alle zwei Sekunden ein 2 ms langer Ausschlag (2,5 kHz), der 15 dB über dem Sinus liegt.

Das Signal geht durch dieselbe `tanh`-Sättigung wie der Mix. Verglichen werden zwei Wege,
beide als AAC 192 kbit/s in einer `.m4a`:

- „vorher“ ist der alte Weg: ein fester Gain auf -14 LUFS und die harte Begrenzung der
  16-Bit-Wandlung;
- „nachher“ ist die Endstufe.

| Fassung | Integrierte Lautheit | True Peak | LRA | Prüfung |
|---|---|---|---|---|
| Testsignal ohne Gain | -19,9 LUFS | -3,3 dBTP | 16,6 LU | (Ausgang) |
| vorher (fester Gain, harte Begrenzung) | -14,1 LUFS | +0,2 dBTP | 16,6 LU | FAIL |
| nachher (Endstufe, 1 Durchlauf) | -14,2 LUFS | -1,5 dBTP | 16,3 LU | PASS |

Den Wiederholungsweg habe ich mit einem absichtlich zu hohen Startwert von 0 dBFS für den
Limiter geprüft. Durchlauf 1 kam auf -0,0 dBTP und fiel durch. Durchlauf 2 lag bei Grenze
-1,2 dBFS und bestand mit -14,0 LUFS und -1,2 dBTP.
