# Trailer: Lautheit (Opus 5.5)

Gemessen am 12.12.2026 mit `python3 web/scripts/trailer/edit.py measure <datei.mp4> …`.
Der Messlauf nutzt den ffmpeg-Filter `loudnorm` im Analysemodus (EBU R128) und ändert die
Dateien nicht. Gemessen wurden die ausgelieferten Fassungen aus den Projektdateien
(`game-server/vault-os/trailer/`), die Videos selbst liegen nicht im Repository.

| Datei | Länge | Integrierte Lautheit | True Peak | Lautheitsumfang (LRA) |
|---|---|---|---|---|
| `trailer-1-realistisch.mp4` | 48,0 s | -14,1 LUFS | +0,1 dBTP | 22,7 LU |
| `trailer-2-aquarell.mp4` | 48,0 s | -14,0 LUFS | -1,7 dBTP | 4,9 LU |
| `trailer-3-pixel.mp4` | 48,0 s | -14,2 LUFS | -2,3 dBTP | 4,7 LU |
| `trailer-4-alle-themes.mp4` | 62,3 s | -14,1 LUFS | -1,9 dBTP | 20,2 LU |

Ziel war -14 LUFS integriert, das treffen alle vier Fassungen auf 0,2 LU genau.

Offene Punkte:

1. Trailer 1 liegt mit +0,1 dBTP über 0 dBTP, kann also nach der Wandlung beim Abspielen
   ganz leicht übersteuern. Für -1 dBTP müsste die Tonspur mit einem Limiter neu kodiert
   werden; das ist in dieser Korrekturrunde nicht geschehen.
2. Die Pegel der ausgelieferten Fassungen stammen aus einem Nachschritt außerhalb von
   `edit.py`: Die Tonspur aus `edit.py` wurde je Video um einen festen Wert abgesenkt
   (0, -0,8, -3,2 und -1,8 dB für Trailer 1 bis 4). Ein neuer Lauf von `edit.py` ergibt also
   etwas lautere Dateien als die Tabelle; erst `measure` zeigt den tatsächlichen Wert.
3. Der hohe Lautheitsumfang von Trailer 1 und 4 kommt vom leisen Kaltstart und dem
   ruhigen Schluss der Musik, er ist gewollt.
