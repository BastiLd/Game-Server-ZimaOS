// (Opus 5.5) Texts of stage 9: the small windows and extras of PLAN 9.23, the CRT monitor of
// the archive (10.1) and the replay mini map (11.7).
import { OS_NAME, PLUGIN_VERSION, SERVER_NAME } from '@/config/brand';

export const trash = {
  columns: { name: 'Name', size: 'Größe', deleted: 'Gelöscht am', from: 'Ursprungsort' },
  restore: 'Wiederherstellen',
  purge: 'Endgültig löschen',
  empty: 'Papierkorb leeren',
  emptyAsk: 'Sollen alle Elemente im Papierkorb endgültig gelöscht werden?',
  emptyTitle: 'Papierkorb leeren',
  emptyState: 'Der Papierkorb ist leer.',
  restored: (name: string, place: string) => `„${name}“ liegt wieder in ${place}.`,
  restoredTitle: 'Wiederhergestellt',
  purgeAsk: (name: string) => `Soll „${name}“ endgültig gelöscht werden?`,
  purgeTitle: 'Endgültig löschen',
  count: (n: number) => (n === 1 ? '1 Element' : `${n} Elemente`),
  listAria: 'Gelöschte Dateien',
  file: 'Datei',
  select: 'Keine Auswahl',
};

export const properties = {
  general: 'Allgemein',
  details: 'Details',
  type: 'Typ',
  location: 'Ort',
  size: 'Größe',
  version: 'Version',
  created: 'Erstellt',
  modified: 'Geändert',
  program: 'Programm',
  shortcut: 'Verknüpfung auf dem Desktop',
  desktopName: 'Desktop',
  desktopType: 'Systemordner',
  security: 'Absicherung',
  section: 'Beschrieben in',
  priority: 'Stufe',
  startSize: 'Startgröße',
  group: 'Gruppe',
  sectionValue: (section: string) => `PLAN ${section}`,
  sizeValue: (w: number, h: number) => `${w} × ${h} Pixel`,
  titleOf: (name: string) => `Eigenschaften von ${name}`,
  items: (n: number) => (n === 1 ? '1 Objekt' : `${n} Objekte`),
};

export const about = {
  version: `Version ${PLUGIN_VERSION} (Vorschau)`,
  server: `Server: ${SERVER_NAME}`,
  fiction: 'Alle Daten in dieser Vorschau sind erfunden.',
  licenses: 'Lizenzen',
  licensesTitle: 'Verwendete Pakete und Schriften',
  licensesIntro: 'Aus package.json und den Schrift-Paketen erzeugt.',
  columns: { name: 'Paket', version: 'Version', license: 'Lizenz', kind: 'Art' },
  kindFont: 'Schrift',
  kindCode: 'Bibliothek',
  logoAria: `${OS_NAME}-Logo`,
};

export const help = {
  treeAria: 'Hilfethemen',
  open: (name: string) => `${name} öffnen`,
  topics: {
    start: 'Erste Schritte',
    files: 'Akten lesen',
    dna: 'Item-DNA verstehen',
    replay: 'Replay bedienen',
    textures: 'Ressourcenpakete',
    themes: 'Themes und Töne',
    keys: 'Tastenkürzel',
    trouble: 'Fehlerbehebung',
  },
  bodies: {
    start: [
      `${OS_NAME} ist die Oberfläche für die Ermittlungen auf ${SERVER_NAME}. Programme starten per Doppelklick auf dem Desktop oder über das Startmenü unten links.`,
      'Diese Vorschau zeigt nur erfundene Daten. Was du änderst (Dateien, Sanktionen, Zeitpläne …), gilt nur in deinem Browser und bis zum Neuladen; kein echter Server wird berührt.',
    ],
    files: [
      'ARCHIV_2026.exe zeigt den Aktenschrank. Ziehen Sie eine Schublade auf, nehmen Sie einen Ordner heraus und blättern Sie mit den Pfeiltasten oder einem Klick auf die Seitenränder.',
      'Die Suche oben findet Aktenzeichen und Item-IDs, zum Beispiel 88492.',
    ],
    dna: [
      'Jedes nicht stapelbare Item bekommt bei der ersten Bewegung eine DNA wie #DNA-88492. DNA_SUCHE.exe zeigt seinen Lebenslauf: wer es wann wo bewegt hat und wer es sehen konnte.',
      'Stapelbare Items laufen als Charge mit Menge, zum Beispiel #BATCH-4410-QTY64.',
    ],
    replay: [
      'REPLAY.exe spielt einen Fall in 3D nach. Leertaste startet und hält an, die Pfeiltasten springen, die Tasten 1 bis 5 wählen die Kamera, X schaltet das Röntgenbild.',
      'Die Taste K blendet die Minikarte unten rechts ein.',
      'Der Reiter WELT zeigt die Tatort-Datei: Gespeichert ist nur Text mit Blocknamen. „3D-Welt erstellen“ baut daraus die Welt, wahlweise nur die wichtigen Chunks oder einen Radius um den Tatort.',
    ],
    textures: [
      'TEXTUREN.exe (Startmenü, Gruppe System) lädt Ressourcenpakete der Java Edition ab 1.13 als ZIP-Datei, per Dateidialog oder per Ziehen auf das Fenster. Die Dateien bleiben in diesem Browser.',
      'Paket 1 hat Vorrang. Aus jedem weiteren Paket kommen nur Texturen, die vorher noch fehlten; die Pfeile ändern die Reihenfolge. DNA-Suche, Inventar und Replay zeigen das Ergebnis sofort.',
      'Verwenden Sie nur Pakete, die Sie nutzen dürfen. Modelle, Blockstates und Entity-Texturen werden nicht ausgewertet.',
    ],
    themes: [
      'Unten rechts in der Taskleiste wechseln Sie zwischen Realistisch, Aquarell und Pixel. Der Wechsel wirkt sofort, auch in den 3D-Fenstern.',
      'Der Lautsprecher daneben regelt die Lautstärke. Töne starten erst nach der ersten Eingabe.',
    ],
    keys: [
      'Alt+W wechselt zum nächsten Fenster, Alt+Q schließt das aktive, Alt+M minimiert es, F1 öffnet diese Hilfe zum aktiven Fenster. Esc schließt das oberste Menü oder den obersten Dialog.',
      'Ein Rechtsklick auf die Taskleiste öffnet den Task-Manager.',
    ],
    trouble: [
      'Bleibt ein 3D-Fenster leer, schaltet die Qualität „Aus“ in den Einstellungen auf die 2D-Ansicht um. Bei einem verlorenen Grafikkontext baut sich das Bild von selbst wieder auf.',
      'Unter 1280 × 720 Pixeln erscheint ein Hinweis, weil die Fenster dann nicht mehr nebeneinander passen.',
    ],
  } as Record<string, readonly string[]>,
};

export const notepad = {
  file: 'Datei',
  edit: 'Bearbeiten',
  format: 'Format',
  newDoc: 'Neu',
  save: 'Speichern',
  saveFile: 'Als Datei herunterladen …',
  openFile: 'Textdatei öffnen …',
  openAria: 'Textdatei für den Notizblock auswählen',
  fileName: 'Notizen.txt',
  saved: 'Gespeichert',
  unsaved: 'Nicht gespeichert',
  discardAsk: 'Der Text ist nicht gespeichert. Trotzdem ersetzen?',
  discardTitle: 'Notizblock',
  close: 'Schließen',
  selectAll: 'Alles markieren',
  insertTime: 'Uhrzeit/Datum',
  wrap: 'Zeilenumbruch',
  font: 'Schriftart',
  fonts: { system: 'Systemschrift', mono: 'Feste Breite', serif: 'Serifen' },
  size: 'Schriftgröße',
  sizes: { 12: 'Klein', 14: 'Normal', 18: 'Groß', 24: 'Sehr groß' },
  textAria: 'Text des Notizblocks',
  chars: (n: number) => (n === 1 ? '1 Zeichen' : `${n} Zeichen`),
  title: (name: string, app: string) => `${name} – ${app}`,
  untitled: 'Unbenannt',
  start: 'Notizen der Schicht\n- Akte 2026-ITM-88492 an Team Nord übergeben\n- ',
};

export const taskmgr = {
  apps: 'Anwendungen',
  performance: 'Leistung',
  columns: { task: 'Task', status: 'Status', memory: 'Speicher' },
  running: 'läuft',
  minimized: 'minimiert',
  end: 'Task beenden',
  switchTo: 'Wechseln zu',
  none: 'Keine Programme geöffnet.',
  listAria: 'Offene Programme',
  memory: (mb: number) => `${Math.round(mb)} MB`,
  count: (n: number) => (n === 1 ? '1 Prozess' : `${n} Prozesse`),
  cpu: 'CPU',
  ram: 'Speicher',
  fps: 'Bilder pro Sekunde der Oberfläche',
  gpu: '3D-Auslastung',
  percent: (value: number) => `${Math.round(value)} %`,
  mb: (value: number) => `${Math.round(value)} MB`,
  fpsValue: (value: number) => `${Math.round(value)} FPS`,
  mock: 'CPU, Speicher und 3D-Auslastung sind Vorschauwerte; die Bilder pro Sekunde sind gemessen.',
};

export const screensaver = {
  setting: 'Bildschirmschoner',
  help: 'Startet nach 120 Sekunden ohne Eingabe. Jede Eingabe beendet ihn.',
  aria: 'Bildschirmschoner, eine Eingabe beendet ihn',
};

export const bluescreen = {
  title: `${OS_NAME} – Ein schwerwiegender Fehler ist aufgetreten`,
  code: 'Code 0xE1C4E488',
  lines: [
    'Ein Programm hat einen unerwarteten Zustand gemeldet und wurde angehalten.',
    'Alle offenen Fenster werden beim Neustart geschlossen.',
    'Dies ist ein erfundener Fehler der Vorschau. Es ist nichts kaputt.',
  ],
  restart: 'Drücken Sie eine beliebige Taste, um neu zu starten.',
  consoleHint: 'Absturz angefordert. Das System wird angehalten …',
};

export const widget = {
  title: 'Server-Status',
  online: 'Online',
  offline: 'Offline',
  players: (n: number, max: number) => `Spieler ${n}/${max}`,
  tps: (value: string) => `TPS ${value}`,
  alarms: (n: number) => (n === 1 ? '1 Alarm' : `${n} Alarme`),
  show: 'Server-Status anzeigen',
  aria: 'Server-Status',
};

export const crt = {
  aria: 'Monitor auf dem Schreibtisch',
};

export const minimap = {
  aria: 'Minikarte, Draufsicht mit allen Figuren',
  label: 'Minikarte',
};
