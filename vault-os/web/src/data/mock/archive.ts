// The 37 folders of the filing cabinet (PLAN 10.2). The four main files of the case are
// written out page by page (PLAN 10.5); all other files come from templates and the seed.
import { CASE_IDS, DROP_ENTITY_ID, ITEM_DNA, PLAYERS, VOICE_RANGE, WORLD_NAME } from '@/config/brand';
import { fmtCoords, fmtCoordsAuto, fmtDecimal } from '../format';
import { CASE_DAY_START, clock, DAY_MS, fmtClock, fmtDate, fmtDateTime, fmtDuration } from '../time';
import type {
  ActorTone,
  ArchiveChatLine,
  ArchiveFile,
  ArchiveGroup,
  CaseKind,
  CaseLink,
  CaseStatus,
  DrawerId,
  PageSpec,
  PlanMark,
  RadarRow,
  TimelineNode,
  Vec3,
  Witness,
} from '../types';
import { CASES, ITEM_EVENTS, MAIN_ITEM, PLACES, placeById, SIDE_EVENTS, WITNESSES } from './case';
import { CHAT_LINES } from './chat';
import { dossierFor, PERSON_CASES } from './dossier';
import { LOCKDOWN_RECORD } from './lockdown';
import { PLAYER_LIST, playerByName } from './players';
import { createRng, type Rng } from './rng';

const { owner: A, suspect: X, accomplice: Y, listener: Z, admin: ADMIN } = PLAYERS;

const toneOf = (name: string | null): ActorTone => {
  if (name === A) return 'owner';
  if (name === X) return 'suspect';
  if (name === Y) return 'accomplice';
  if (name === Z) return 'listener';
  if (name === ADMIN) return 'admin';
  return name ? 'other' : 'system';
};

const caseOf = (id: string) => {
  const file = CASES.find((entry) => entry.caseId === id);
  if (!file) throw new Error(`unknown case ${id}`);
  return file;
};

function cover(caseId: string, title: string, status: CaseStatus, openedAt: number): PageSpec {
  return {
    type: 'cover',
    data: { variant: 'cover', caseId, title, status, openedAt, officer: ADMIN, paragraphs: [], links: [] },
  };
}

function memo(
  caseId: string,
  title: string,
  status: CaseStatus,
  openedAt: number,
  paragraphs: string[],
  links: CaseLink[],
): PageSpec {
  return {
    type: 'cover',
    data: { variant: 'memo', caseId, title, status, openedAt, officer: ADMIN, paragraphs, links },
  };
}

/** Stable direction for the radar scope: the table has no bearing, so it follows from the name. */
function bearingOf(name: string, salt: number): number {
  let hash = salt;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

function radarRows(list: readonly Witness[], salt: number): RadarRow[] {
  return list.map((w) => {
    const tags: string[] = [];
    if (w.sneaking) tags.push('SNEAKING');
    if (w.vanished) tags.push('VANISHED');
    if (w.inVoiceRange && !w.muted) tags.push('IN HÖRWEITE');
    return {
      name: w.playerName,
      distance: w.distance,
      lineOfSight: w.lineOfSightLabel,
      status: w.status,
      tags,
      muted: w.muted,
      inVoiceRange: w.inVoiceRange,
      bearing: bearingOf(w.playerName, salt),
    };
  });
}

function chatBetween(from: string, to: string): ArchiveChatLine[] {
  const start = clock(from);
  const end = clock(to);
  return CHAT_LINES.filter((line) => line.at >= start && line.at <= end).map((line) => ({
    at: line.at,
    kind: line.channel === 'voice' ? 'voice' : line.channel === 'system' ? 'system' : 'chat',
    name: line.playerName,
    text: line.text,
    voice: line.voice ? { durationMs: line.voice.durationMs, listeners: line.voice.listeners } : undefined,
    system: line.system,
  }));
}

const xz = (pos: Vec3): [number, number] => [pos[0], pos[2]];
const regionOf = (pos: Vec3): string => `r.${Math.floor(pos[0] / 512)}.${Math.floor(pos[2] / 512)}`;
const chunkOf = (pos: Vec3): string => `${Math.floor(pos[0] / 16)}, ${Math.floor(pos[2] / 16)}`;

function placeMark(id: string, label?: string): PlanMark {
  const place = placeById(id);
  return { x: place.position[0], z: place.position[2], label: label ?? place.name, kind: 'place' };
}

// ---- the four main files --------------------------------------------------------------------

function itemFile(): PageSpec[] {
  const file = caseOf(CASE_IDS.item);
  const hut = placeById('hut');
  const chamber = placeById('chamber');
  const lava = placeById('lava');
  const taken = ITEM_EVENTS.find((e) => e.kind === 'taken');
  const trapStart = clock('00:33:11.300');
  const trapEnd = clock('00:33:15.904');
  const trap = SIDE_EVENTS.filter((e) => e.at >= trapStart && e.at <= trapEnd);
  return [
    cover(file.caseId, file.title, file.status, file.openedAt),
    {
      type: 'dnaTrail',
      data: {
        dnaId: MAIN_ITEM.dnaId,
        item: MAIN_ITEM.displayName,
        enchantments: MAIN_ITEM.enchantments,
        durability: MAIN_ITEM.durability,
        nodes: ITEM_EVENTS.map((e) => ({
          time: fmtClock(e.at, true),
          title: e.place,
          text: e.details,
          actor: e.actorName,
          tone: toneOf(e.actorName),
        })),
      },
    },
    {
      type: 'coords',
      data: {
        heading: 'Koordinaten und Slot-Verlauf',
        columns: ['Zeit', 'Ort (X, Y, Z)', 'Slot-Wechsel', 'Blick'],
        rows: ITEM_EVENTS.map((e) => [
          fmtClock(e.at, true),
          fmtCoordsAuto(e.position),
          e.slots ?? '–',
          e.look ? `Yaw ${e.look.yaw}°, Pitch ${e.look.pitch}°` : '–',
        ]),
        look: taken?.look ?? null,
        heights: [
          { label: 'Lagerhütte', y: 64 },
          { label: 'Kammer', y: 12 },
          { label: 'Lava', y: 11 },
        ],
        note: taken?.slots ? `Entnahme: ${taken.slots}` : null,
      },
    },
    {
      type: 'scene',
      data: {
        heading: 'Tatort 1: Truhe in der Lagerhütte',
        world: WORLD_NAME,
        region: regionOf(hut.position),
        chunk: chunkOf(hut.position),
        position: placeById('chest').position,
        daytime: 'Nacht (Tick 18250)',
        weather: 'klar (Mock)',
        nearby: [A, X],
        plan: {
          min: [114, -48],
          max: [146, -18],
          boxes: hut.box ? [{ min: xz(hut.box.min), max: xz(hut.box.max), label: hut.name }] : [],
          marks: [placeMark('chest'), placeMark('mine')],
        },
        hasReplay: true,
      },
    },
    {
      type: 'radar',
      data: {
        heading: 'Zeugen-Radar zur Entnahme',
        at: clock('00:30:12.337'),
        center: placeById('chest').position,
        rows: radarRows(WITNESSES[CASE_IDS.item] ?? [], 3),
      },
    },
    {
      type: 'protocol',
      data: {
        heading: 'Redstone- und Fallenprotokoll',
        nodes: trap.map((e) => ({
          time: fmtClock(e.at, true),
          title: e.text,
          text: e.position ? `${e.details} (${fmtCoords(e.position)})` : e.details,
          actor: e.actorName,
          tone: toneOf(e.actorName),
        })),
        duration: `${fmtDecimal((trapEnd - trapStart) / 1000, 3)} s`,
        sketch: 'shaft',
        notes: ['Schacht bei X 146, Z -15: Signal läuft vom Stolperdraht (Y 12) hinunter zur Lampe (Y -6).'],
      },
    },
    {
      type: 'chat',
      data: {
        heading: 'Chat-Protokoll',
        from: clock('00:28:00'),
        to: clock('00:34:00'),
        lines: chatBetween('00:28:00', '00:34:00'),
      },
    },
    {
      type: 'scene',
      data: {
        heading: 'Tatort 2: Kammer und Lava',
        world: WORLD_NAME,
        region: regionOf(chamber.position),
        chunk: chunkOf(chamber.position),
        position: lava.position,
        daytime: 'Nacht (Tick 18420), unter Tage',
        weather: 'klar (Mock)',
        nearby: [X, Y, `${Z} (20 Blöcke tiefer)`],
        plan: {
          min: [139, -20],
          max: [157, -6],
          boxes: [
            ...(chamber.box
              ? [{ min: xz(chamber.box.min), max: xz(chamber.box.max), label: chamber.name }]
              : []),
            ...(lava.box
              ? [
                  {
                    min: xz(lava.box.min),
                    max: [lava.box.max[0] + 1, lava.box.max[2] + 1] as [number, number],
                    label: 'Lava',
                  },
                ]
              : []),
          ],
          marks: [
            placeMark('tunnel', 'Tunnel'),
            placeMark('piston'),
            placeMark('tripwire'),
            { ...placeMark('drop', 'Drop'), kind: 'event' },
          ],
        },
        hasReplay: true,
      },
    },
    memo(
      file.caseId,
      file.title,
      file.status,
      file.openedAt,
      [
        `Die Eisenschaufel ${ITEM_DNA} wurde um 00:30:12.337 von ${X} aus der Truhe von ${A} entnommen und um 00:38:40.200 von ${Y} in der Lava zerstört.`,
        `${X} wurde um 00:36:10 festgesetzt und verwarnt. Gegen ${Y} und ${Z} wird weiter ermittelt, die Akte bleibt offen.`,
        'Das Item ist nicht wiederherstellbar. Ein Ersatz aus dem Serverlager wurde angeboten.',
      ],
      [
        { caseId: CASE_IDS.incident, title: caseOf(CASE_IDS.incident).title },
        { caseId: CASE_IDS.lockdown, title: caseOf(CASE_IDS.lockdown).title },
        { caseId: CASE_IDS.person, title: caseOf(CASE_IDS.person).title },
      ],
    ),
  ];
}

function incidentFile(): PageSpec[] {
  const file = caseOf(CASE_IDS.incident);
  const chamber = placeById('chamber');
  const drop = placeById('drop');
  const moves = ITEM_EVENTS.filter((e) => e.kind === 'dropped' || e.kind === 'picked_up');
  return [
    cover(file.caseId, file.title, file.status, file.openedAt),
    {
      type: 'scene',
      data: {
        heading: 'Tatort: Drop in der Kammer',
        world: WORLD_NAME,
        region: regionOf(drop.position),
        chunk: chunkOf(drop.position),
        position: drop.position,
        daytime: 'Nacht (Tick 18400), unter Tage',
        weather: 'klar (Mock)',
        nearby: [X, Y, `${Z} (20 Blöcke tiefer)`],
        plan: {
          min: [139, -20],
          max: [157, -6],
          boxes: chamber.box
            ? [{ min: xz(chamber.box.min), max: xz(chamber.box.max), label: chamber.name }]
            : [],
          marks: [
            placeMark('piston'),
            placeMark('tripwire'),
            { ...placeMark('drop', `Item-Entity #${DROP_ENTITY_ID}`), kind: 'event' },
          ],
        },
        hasReplay: true,
      },
    },
    {
      type: 'coords',
      data: {
        heading: 'Drop und Aufheben',
        columns: ['Zeit', 'Ort (X, Y, Z)', 'Slot-Wechsel', 'Blick'],
        rows: moves.map((e) => [
          fmtClock(e.at, true),
          fmtCoordsAuto(e.position),
          e.slots ?? '–',
          e.look ? `Yaw ${e.look.yaw}°, Pitch ${e.look.pitch}°` : '–',
        ]),
        look: moves[0]?.look ?? null,
        heights: [
          { label: 'Mineneingang', y: 63 },
          { label: 'Kammer', y: 12 },
          { label: 'Nische', y: -8 },
        ],
        note: `Zwischen Drop und Aufheben liegen ${fmtDecimal(((moves[1]?.at ?? 0) - (moves[0]?.at ?? 0)) / 1000, 3)} s.`,
      },
    },
    {
      type: 'radar',
      data: {
        heading: 'Zeugen-Radar zum Drop',
        at: clock('00:33:40.412'),
        center: drop.position,
        rows: radarRows(WITNESSES[CASE_IDS.incident] ?? [], 7),
      },
    },
    {
      type: 'chat',
      data: {
        heading: 'Chat-Protokoll',
        from: clock('00:33:00'),
        to: clock('00:34:00'),
        lines: chatBetween('00:33:00', '00:34:00'),
      },
    },
    memo(
      file.caseId,
      file.title,
      file.status,
      file.openedAt,
      [
        `${X} lässt die Schaufel um 00:33:40.412 in der Kammer fallen, ${Y} hebt sie 2,128 s später auf.`,
        `Die Sprachübertragung von 00:33:05 lag in Hörweite (${VOICE_RANGE} Blöcke) von ${Y} und ${Z}. Der Inhalt wird nicht aufgezeichnet.`,
      ],
      [{ caseId: CASE_IDS.item, title: caseOf(CASE_IDS.item).title }],
    ),
  ];
}

function lockdownFile(): PageSpec[] {
  const file = caseOf(CASE_IDS.lockdown);
  const record = LOCKDOWN_RECORD;
  const chamber = placeById('chamber');
  const step = (time: string): TimelineNode => {
    const event = SIDE_EVENTS.find((e) => e.at === clock(time));
    if (!event) throw new Error(`no side event at ${time}`);
    return {
      time: time.includes('.') ? time : fmtClock(event.at),
      title: event.text,
      text: event.details,
      actor: event.actorName,
      tone: toneOf(event.actorName),
    };
  };
  return [
    cover(file.caseId, file.title, file.status, file.openedAt),
    {
      type: 'scene',
      data: {
        heading: 'Ort der Festsetzung',
        world: WORLD_NAME,
        region: regionOf(record.position),
        chunk: chunkOf(record.position),
        position: record.position,
        daytime: 'Nacht (Tick 18560), unter Tage',
        weather: 'klar (Mock)',
        nearby: [X],
        plan: {
          min: [139, -20],
          max: [157, -6],
          boxes: chamber.box
            ? [{ min: xz(chamber.box.min), max: xz(chamber.box.max), label: chamber.name }]
            : [],
          marks: [
            placeMark('piston'),
            { x: record.position[0], z: record.position[2], label: X, kind: 'player' },
          ],
        },
        hasReplay: true,
      },
    },
    {
      type: 'protocol',
      data: {
        heading: 'Ablaufprotokoll',
        nodes: [step('00:36:02'), step('00:36:07'), step('00:36:10.000'), step('00:36:40.000')],
        duration: null,
        sketch: null,
        notes: [`Grund: ${record.reason}`, `Verhörraum bei ${fmtCoords(record.interrogationRoom)}.`],
      },
    },
    {
      type: 'chat',
      data: {
        heading: 'Verhör-Chat',
        from: record.interrogation[0]?.at ?? record.movedAt,
        to: record.interrogation[record.interrogation.length - 1]?.at ?? record.movedAt,
        lines: record.interrogation.map((line) => ({
          at: line.at,
          kind: line.staff ? 'staff' : 'chat',
          name: line.author,
          text: line.text,
        })),
      },
    },
    {
      type: 'protocol',
      data: {
        heading: 'Ablaufprotokoll Anti-Combat-Log',
        nodes: [step('00:41:55.320'), step('00:44:03.118')],
        duration: fmtDuration(record.combatLog.rejoinedAt - record.combatLog.leftAt),
        sketch: null,
        notes: [
          'Inventar gesperrt, ein NPC-Klon hält die Position.',
          `Nach dem Wiedereintritt: ${record.combatLog.note}.`,
        ],
      },
    },
    memo(
      file.caseId,
      file.title,
      file.status,
      file.openedAt,
      [
        `Lockdown von 00:36:10 bis 00:57:45. ${X} hat im Verhör keine Auftraggeber genannt.`,
        'Maßnahme: Verwarnung, Eintrag in die Personenakte, Watchlist.',
      ],
      [
        { caseId: CASE_IDS.item, title: caseOf(CASE_IDS.item).title },
        { caseId: CASE_IDS.person, title: caseOf(CASE_IDS.person).title },
      ],
    ),
  ];
}

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrator',
  moderator: 'Moderator',
  player: 'Spieler',
};

function personPages(name: string, caseId: string, status: CaseStatus, openedAt: number): PageSpec[] {
  const player = playerByName(name);
  const dossier = dossierFor(player.uuid);
  if (!dossier) throw new Error(`no dossier for ${name}`);
  const title = `Personenakte ${name}`;
  const warnings = dossier.notes.filter((note) => note.kind !== 'note');
  const notes = dossier.notes.filter((note) => note.kind === 'note');
  const pages: PageSpec[] = [
    cover(caseId, title, status, openedAt),
    {
      type: 'person',
      data: {
        name,
        uuid: player.uuid,
        skin: player.skin,
        role: ROLE_LABEL[player.role] ?? 'Spieler',
        firstJoinAt: dossier.firstJoinAt,
        playtimeMinutes: dossier.playtimeMinutes,
        sessionCount: dossier.sessionCount,
        warnings: warnings.map((note) => `${fmtDateTime(note.at)}: ${note.text}`),
        notes: notes.map((note) => note.text),
        links: dossier.cases,
      },
    },
    {
      type: 'coords',
      data: {
        heading: 'Sitzungen und Verwarnungen',
        columns: ['Beitritt', 'Verlassen', 'Dauer', 'Grund'],
        rows: dossier.sessions
          .slice(0, 8)
          .map((s) => [
            fmtDateTime(s.joinedAt),
            s.leftAt === null ? 'noch online' : fmtDateTime(s.leftAt),
            s.leftAt === null ? '–' : fmtDuration(s.leftAt - s.joinedAt),
            s.reason === 'online'
              ? 'online'
              : s.reason === 'timeout'
                ? 'Timed out'
                : s.reason === 'lockdown'
                  ? 'Lockdown-Verlassen'
                  : 'Quit',
          ]),
        look: null,
        heights: [],
        note:
          warnings.length > 0
            ? `${warnings.length === 1 ? 'Eine Verwarnung' : `${warnings.length} Verwarnungen`}, zuletzt am ${fmtDate(warnings[warnings.length - 1]?.at ?? openedAt)}.`
            : 'Keine Verwarnungen.',
      },
    },
  ];
  if (caseId === CASE_IDS.person) {
    pages.push(
      memo(
        caseId,
        'Verknüpfte Akten und Notizen',
        status,
        openedAt,
        dossier.notes.map((note) => `${fmtDateTime(note.at)}, ${note.author}: ${note.text}`),
        dossier.cases,
      ),
    );
  }
  return pages;
}

// ---- files from templates -------------------------------------------------------------------

const EXTRAS = PLAYER_LIST.filter((p) => ![A, X, Y, Z, ADMIN].includes(p.name as never)).map((p) => p.name);
const SPOTS = [
  'Marktplatz',
  'Hafen',
  'Baumhaus-Dorf',
  'Lager Nord',
  'Eisenfarm',
  'Nether-Portalraum',
  'Brücke am Fluss',
  'Hühnerfarm',
] as const;

interface Template {
  id: string;
  title: string;
  /** Item name for ITM, place for LOG and CHT. */
  subject: string;
}

const T2025_ITM: Template[] = [
  { id: '2025-ITM-71204', title: 'Verschwundene Diamantspitzhacke', subject: 'Diamantspitzhacke' },
  { id: '2025-ITM-71873', title: 'Elytra aus dem Gemeinschaftslager', subject: 'Elytra' },
  { id: '2025-ITM-72560', title: 'Doppelter Netherit-Barren', subject: 'Netherit-Barren' },
  { id: '2025-ITM-73011', title: 'Verzauberter Goldapfel im Trichter', subject: 'Verzauberter Goldapfel' },
  { id: '2025-ITM-73644', title: 'Shulker-Kiste am Hafen', subject: 'Shulker-Kiste' },
  {
    id: '2025-ITM-74102',
    title: 'Totem der Unsterblichkeit, Fundsache',
    subject: 'Totem der Unsterblichkeit',
  },
];
const T2025_LOG: Template[] = [
  { id: '2025-LOG-0188', title: 'Vorfall am Marktplatz, Lavaeimer', subject: 'Marktplatz' },
  { id: '2025-LOG-0231', title: 'Vorfall im Nether-Portalraum', subject: 'Nether-Portalraum' },
  { id: '2025-LOG-0305', title: 'Vorfall auf der Hühnerfarm', subject: 'Hühnerfarm' },
  { id: '2025-LOG-0342', title: 'Vorfall an der Eisenfarm', subject: 'Eisenfarm' },
];
const T2026_ITM: Template[] = [
  { id: '2026-ITM-80512', title: 'Vermisstes Elytra, Turm am Hafen', subject: 'Elytra' },
  { id: '2026-ITM-81644', title: 'Netherit-Barren im falschen Lager', subject: 'Netherit-Barren' },
  { id: '2026-ITM-84930', title: 'Getauschte Shulker-Kiste', subject: 'Shulker-Kiste' },
  { id: '2026-ITM-86217', title: 'Goldapfel aus der Schatzkammer', subject: 'Verzauberter Goldapfel' },
  { id: '2026-ITM-89105', title: 'Diamantspitzhacke, Besitzerwechsel', subject: 'Diamantspitzhacke' },
  { id: '2026-ITM-90337', title: 'Totem, Verdacht auf Duplikat', subject: 'Totem der Unsterblichkeit' },
];
const T2026_LOG: Template[] = [
  { id: '2026-LOG-0388', title: 'Vorfall im Baumhaus-Dorf, TNT-Fund', subject: 'Baumhaus-Dorf' },
  { id: '2026-LOG-0401', title: 'Vorfall an der Brücke, Wasserschaden', subject: 'Brücke am Fluss' },
  { id: '2026-LOG-0419', title: 'Vorfall im Lager Nord, offene Truhen', subject: 'Lager Nord' },
];
const T2026_CHT: Template[] = [
  { id: '2026-CHT-0077', title: 'Chat-Auszug: Streit um Bauplatz', subject: 'Baumhaus-Dorf' },
  { id: '2026-CHT-0081', title: 'Chat-Auszug: Handel mit Diamanten', subject: 'Marktplatz' },
  { id: '2026-CHT-0090', title: 'Chat-Auszug: Ton im Marktchat', subject: 'Marktplatz' },
];
const T_LCK: Array<Template & { target: string }> = [
  {
    id: '2026-LCK-0003',
    title: 'Lockdown FelsFritz (Verdacht auf Griefing)',
    subject: 'Verdacht auf Griefing',
    target: 'FelsFritz',
  },
  {
    id: '2026-LCK-0004',
    title: 'Lockdown Moosmann77 (Ban-Vorbereitung)',
    subject: 'Ban-Vorbereitung',
    target: 'Moosmann77',
  },
  { id: '2026-LCK-0005', title: 'Lockdown Brotkrume (Fehlalarm)', subject: 'Fehlalarm', target: 'Brotkrume' },
  {
    id: '2026-LCK-0006',
    title: 'Lockdown PixelPilz (Combat-Log-Test)',
    subject: 'Combat-Log-Test',
    target: 'PixelPilz',
  },
];

const CHAT_SNIPPETS: Array<[string, string]> = [
  ['das war mein platz', 'stand da ein schild? nein'],
  ['tausche 12 diamanten gegen ein elytra', 'bei 16 bin ich dabei'],
  ['wer hat die truhe am hafen offen gelassen', 'ich nicht, war gar nicht online'],
  ['kann mal jemand die farm reparieren', 'mach ich morgen'],
  ['das ist doch nicht fair', 'steht so in den regeln, lies nach'],
  ['hat jemand meine spitzhacke gesehen', 'lag eben noch am lager nord'],
];

const pad = (value: number, width = 2): string => String(value).padStart(width, '0');

/** A day of the given year, before the case day in 2026. */
function dayIn(year: number, rng: Rng): number {
  const first = Date.UTC(year, 0, 1) - 60 * 60 * 1000;
  const days = year === 2026 ? 330 : 360;
  return first + rng.int(5, days) * DAY_MS + rng.int(8, 22) * 3600_000 + rng.int(0, 59) * 60_000;
}

const stamp = (base: number, offsetSeconds: number, ms: number): string => {
  const at = base + offsetSeconds * 1000 + ms;
  return `${fmtDate(at)} ${fmtClock(at, true)}`;
};

function spotPosition(rng: Rng): Vec3 {
  return [rng.int(-320, 320), rng.int(58, 78), rng.int(-320, 320)];
}

function genericScene(heading: string, position: Vec3, nearby: string[], label: string, rng: Rng): PageSpec {
  const [x, , z] = position;
  return {
    type: 'scene',
    data: {
      heading,
      world: WORLD_NAME,
      region: regionOf(position),
      chunk: chunkOf(position),
      position,
      daytime: rng.pick(['Tag (Tick 6000)', 'Abend (Tick 12800)', 'Nacht (Tick 17200)', 'Morgen (Tick 900)']),
      weather: rng.pick(['klar (Mock)', 'Regen (Mock)', 'klar (Mock)']),
      nearby,
      plan: {
        min: [x - 12, z - 10],
        max: [x + 12, z + 10],
        boxes: [{ min: [x - 4, z - 3], max: [x + 4, z + 3], label }],
        marks: [{ x, z, label: 'Fundort', kind: 'event' }],
      },
      hasReplay: false,
    },
  };
}

function genericChat(
  heading: string,
  base: number,
  a: string,
  b: string,
  rng: Rng,
  rounds: number,
): PageSpec {
  const lines: ArchiveChatLine[] = [];
  let at = base;
  for (let i = 0; i < rounds; i += 1) {
    const [first, second] = rng.pick(CHAT_SNIPPETS);
    lines.push({ at, kind: 'chat', name: a, text: first });
    at += rng.int(6, 25) * 1000;
    lines.push({ at, kind: 'chat', name: b, text: second });
    at += rng.int(8, 40) * 1000;
  }
  return { type: 'chat', data: { heading, from: base, to: at, lines } };
}

function itemTemplate(t: Template, drawer: DrawerId, group: ArchiveGroup | null, index: number): ArchiveFile {
  const rng = createRng(500 + index);
  const year = Number(t.id.slice(0, 4));
  const openedAt = dayIn(year, rng);
  const status: CaseStatus = year === 2025 || rng.chance(0.6) ? 'closed' : 'open';
  const owner = rng.pick(EXTRAS);
  const other = rng.pick(EXTRAS.filter((name) => name !== owner));
  const place = rng.pick(SPOTS);
  const position = spotPosition(rng);
  const dnaId = `#DNA-${t.id.slice(-5)}`;
  const base = openedAt - rng.int(20, 90) * 60_000;
  const nodes: TimelineNode[] = [
    {
      time: stamp(base, 0, rng.int(0, 999)),
      title: 'Erstmals gesehen',
      text: `DNA vergeben (${dnaId})`,
      actor: owner,
      tone: 'other',
    },
    {
      time: stamp(base, rng.int(120, 600), rng.int(0, 999)),
      title: `Truhe, ${place}`,
      text: `in Truhe gelegt bei ${fmtCoords(position)}`,
      actor: owner,
      tone: 'other',
    },
    {
      time: stamp(base, rng.int(700, 1500), rng.int(0, 999)),
      title: 'Entnahme',
      text: `aus der Truhe genommen, Truhen-Slot ${rng.int(0, 26)} → Hotbar-Slot ${rng.int(1, 9)}`,
      actor: other,
      tone: 'other',
    },
  ];
  if (rng.chance(0.6))
    nodes.push({
      time: stamp(base, rng.int(1600, 2600), rng.int(0, 999)),
      title: status === 'closed' ? 'Rückgabe' : 'Zuletzt gesehen',
      text: status === 'closed' ? `zurück an ${owner}` : `im Inventar von ${other}`,
      actor: status === 'closed' ? other : null,
      tone: status === 'closed' ? 'other' : 'system',
    });
  const pages: PageSpec[] = [
    cover(t.id, t.title, status, openedAt),
    {
      type: 'dnaTrail',
      data: { dnaId, item: t.subject, enchantments: [], durability: null, nodes },
    },
    {
      type: 'coords',
      data: {
        heading: 'Koordinaten und Slot-Verlauf',
        columns: ['Zeit', 'Ort (X, Y, Z)', 'Slot-Wechsel', 'Blick'],
        rows: nodes.map((node, i) => [
          node.time.slice(11),
          fmtCoords([position[0] + i * 2, position[1], position[2] - i]),
          i === 2 ? (node.text.split(', ')[1] ?? '–') : '–',
          `Yaw ${rng.int(0, 359)}°, Pitch ${rng.int(-20, 60)}°`,
        ]),
        look: { yaw: rng.int(0, 359), pitch: rng.int(0, 45), label: 'Blick bei der Entnahme' },
        heights: [{ label: place, y: position[1] }],
        note: null,
      },
    },
  ];
  if (rng.chance(0.5)) pages.push(genericScene(`Fundort: ${place}`, position, [owner, other], place, rng));
  pages.push(
    memo(
      t.id,
      t.title,
      status,
      openedAt,
      [
        status === 'closed'
          ? `${t.subject} wurde ${owner} zurückgegeben. ${other} hat den Irrtum eingeräumt, keine Maßnahme.`
          : `${t.subject} liegt weiter bei ${other}. ${owner} wurde um eine Stellungnahme gebeten.`,
      ],
      [],
    ),
  );
  return {
    id: t.id,
    kind: 'ITM',
    drawer,
    group,
    title: t.title,
    status,
    openedAt,
    main: false,
    hasReplay: false,
    pages,
  };
}

function logTemplate(t: Template, drawer: DrawerId, group: ArchiveGroup | null, index: number): ArchiveFile {
  const rng = createRng(600 + index);
  const year = Number(t.id.slice(0, 4));
  const openedAt = dayIn(year, rng);
  const status: CaseStatus = year === 2025 || rng.chance(0.5) ? 'closed' : 'open';
  const a = rng.pick(EXTRAS);
  const b = rng.pick(EXTRAS.filter((name) => name !== a));
  const c = rng.pick(EXTRAS.filter((name) => name !== a && name !== b));
  const position = spotPosition(rng);
  const rows: RadarRow[] = [b, c].map((name, i) => {
    const distance = Math.round((6 + rng.next() * 70) * 10) / 10;
    const inVoice = distance <= VOICE_RANGE;
    return {
      name,
      distance,
      lineOfSight: rng.pick(['frei', 'Wand', 'frei']),
      status: i === 0 ? 'in der Nähe, steht still' : 'läuft vorbei',
      tags: inVoice ? ['IN HÖRWEITE'] : [],
      muted: false,
      inVoiceRange: inVoice,
      bearing: bearingOf(name, index),
    };
  });
  const pages: PageSpec[] = [
    cover(t.id, t.title, status, openedAt),
    genericScene(`Tatort: ${t.subject}`, position, [a, b, c], t.subject, rng),
    { type: 'radar', data: { heading: 'Zeugen-Radar', at: openedAt, center: position, rows } },
    genericChat('Chat-Protokoll', openedAt - 120_000, a, b, rng, 2),
  ];
  if (rng.chance(0.4))
    pages.push({
      type: 'coords',
      data: {
        heading: 'Koordinaten',
        columns: ['Zeit', 'Ort (X, Y, Z)', 'Slot-Wechsel', 'Blick'],
        rows: [a, b].map((name, i) => [
          fmtClock(openedAt - (90 - i * 40) * 1000, true),
          fmtCoords([position[0] + i * 3, position[1], position[2] + i]),
          '–',
          `Yaw ${rng.int(0, 359)}°, Pitch ${rng.int(-10, 40)}° (${name})`,
        ]),
        look: null,
        heights: [{ label: t.subject, y: position[1] }],
        note: null,
      },
    });
  pages.push(
    memo(
      t.id,
      t.title,
      status,
      openedAt,
      [
        status === 'closed'
          ? `Schaden behoben, ${a} hat mitgeholfen. Kein Vorsatz erkennbar.`
          : `Ursache noch offen. ${a} und ${b} wurden befragt.`,
      ],
      [],
    ),
  );
  return {
    id: t.id,
    kind: 'LOG',
    drawer,
    group,
    title: t.title,
    status,
    openedAt,
    main: false,
    hasReplay: false,
    pages,
  };
}

function chatTemplate(t: Template, index: number): ArchiveFile {
  const rng = createRng(700 + index);
  const openedAt = dayIn(2026, rng);
  const status: CaseStatus = rng.chance(0.7) ? 'closed' : 'open';
  const a = rng.pick(EXTRAS);
  const b = rng.pick(EXTRAS.filter((name) => name !== a));
  const pages: PageSpec[] = [
    cover(t.id, t.title, status, openedAt),
    genericChat(`Chat-Auszug, ${t.subject}`, openedAt - 300_000, a, b, rng, 3),
  ];
  if (rng.chance(0.5)) pages.push(genericChat('Chat-Auszug, Fortsetzung', openedAt - 100_000, b, a, rng, 2));
  pages.push(
    memo(
      t.id,
      t.title,
      status,
      openedAt,
      [`Gespräch mit ${a} und ${b} geführt, Hinweis auf die Serverregeln.`],
      [],
    ),
  );
  return {
    id: t.id,
    // The table `cases` knows no own kind for chat extracts; they are filed as incidents.
    kind: 'LOG',
    drawer: '2026',
    group: 'LOG & CHAT',
    title: t.title,
    status,
    openedAt,
    main: false,
    hasReplay: false,
    pages,
  };
}

function lockdownTemplate(t: Template & { target: string }, index: number): ArchiveFile {
  const rng = createRng(800 + index);
  const openedAt = dayIn(2026, rng);
  const base = openedAt;
  const position = spotPosition(rng);
  const minutes = rng.int(6, 25);
  const nodes: TimelineNode[] = [
    {
      time: fmtClock(base - 8000),
      title: 'Sicherheits-PIN bestätigt (Stufe 2)',
      text: 'Web-Panel',
      actor: ADMIN,
      tone: 'admin',
    },
    {
      time: fmtClock(base - 3000),
      title: 'In-Game-Code bestätigt (Stufe 3)',
      text: '/auth',
      actor: ADMIN,
      tone: 'admin',
    },
    {
      time: fmtClock(base, true),
      title: 'Lockdown ausgelöst',
      text: `Modus Einfrieren bei ${fmtCoords(position)}`,
      actor: ADMIN,
      tone: 'admin',
    },
    {
      time: fmtClock(base + minutes * 60_000, true),
      title: 'Lockdown aufgehoben',
      text: `nach ${minutes} Minuten`,
      actor: ADMIN,
      tone: 'admin',
    },
  ];
  const pages: PageSpec[] = [
    cover(t.id, t.title, 'closed', openedAt),
    {
      type: 'protocol',
      data: {
        heading: 'Ablaufprotokoll',
        nodes,
        duration: `${minutes} min`,
        sketch: null,
        notes: [`Grund: ${t.subject}`],
      },
    },
    {
      type: 'chat',
      data: {
        heading: 'Verhör-Chat',
        from: base + 30_000,
        to: base + 150_000,
        lines: [
          {
            at: base + 30_000,
            kind: 'staff',
            name: ADMIN,
            text: 'Du bist festgesetzt. Bitte bleib ruhig, wir klären das.',
          },
          { at: base + 62_000, kind: 'chat', name: t.target, text: 'ok, was ist los' },
          { at: base + 95_000, kind: 'staff', name: ADMIN, text: `Es geht um: ${t.subject}.` },
          { at: base + 150_000, kind: 'chat', name: t.target, text: 'verstehe' },
        ],
      },
    },
    memo(
      t.id,
      t.title,
      'closed',
      openedAt,
      [`Lockdown gegen ${t.target} nach ${minutes} Minuten beendet. Ergebnis: ${t.subject}.`],
      PERSON_CASES[t.target]
        ? [{ caseId: PERSON_CASES[t.target] as string, title: `Personenakte ${t.target}` }]
        : [],
    ),
  ];
  return {
    id: t.id,
    kind: 'LCK',
    drawer: 'lockdown',
    group: null,
    title: t.title,
    status: 'closed',
    openedAt,
    main: false,
    hasReplay: false,
    pages,
  };
}

function mainFile(
  caseId: string,
  drawer: DrawerId,
  group: ArchiveGroup | null,
  pages: PageSpec[],
): ArchiveFile {
  const file = caseOf(caseId);
  return {
    id: caseId,
    kind: file.kind as CaseKind,
    drawer,
    group,
    title: file.title,
    status: file.status,
    openedAt: file.openedAt,
    main: true,
    hasReplay: file.hasReplay,
    pages,
  };
}

function build(): ArchiveFile[] {
  const files: ArchiveFile[] = [
    ...T2025_ITM.map((t, i) => itemTemplate(t, '2025', null, i)),
    ...T2025_LOG.map((t, i) => logTemplate(t, '2025', null, i)),
    ...T2026_ITM.map((t, i) => itemTemplate(t, '2026', 'ITEM-DNA', 20 + i)),
    mainFile(CASE_IDS.item, '2026', 'ITEM-DNA', itemFile()),
    ...T2026_LOG.map((t, i) => logTemplate(t, '2026', 'LOG & CHAT', 20 + i)),
    mainFile(CASE_IDS.incident, '2026', 'LOG & CHAT', incidentFile()),
    ...T2026_CHT.map((t, i) => chatTemplate(t, i)),
    ...T_LCK.map((t, i) => lockdownTemplate(t, i)),
    mainFile(CASE_IDS.lockdown, 'lockdown', null, lockdownFile()),
  ];
  Object.entries(PERSON_CASES).forEach(([name, caseId], i) => {
    if (caseId === CASE_IDS.person) {
      const file = caseOf(caseId);
      files.push(mainFile(caseId, 'personen', null, personPages(name, caseId, file.status, file.openedAt)));
      return;
    }
    const rng = createRng(900 + i);
    const openedAt = CASE_DAY_START - rng.int(20, 300) * DAY_MS + rng.int(9, 21) * 3600_000;
    files.push({
      id: caseId,
      kind: 'PER',
      drawer: 'personen',
      group: null,
      title: `Personenakte ${name}`,
      status: 'open',
      openedAt,
      main: false,
      hasReplay: false,
      pages: personPages(name, caseId, 'open', openedAt),
    });
  });
  return files;
}

export const DRAWER_IDS: readonly DrawerId[] = ['2025', '2026', 'personen', 'lockdown'];

/** Sort key inside a drawer: dividers first by group, then ascending by file number. */
const groupRank = (file: ArchiveFile): number => (file.group === 'LOG & CHAT' ? 1 : 0);
const kindRank = (id: string): number => (id.includes('-CHT-') ? 1 : 0);

/** All folders, drawer by drawer, in the order they stand from left to right. */
export const ARCHIVE_FILES: readonly ArchiveFile[] = build().sort(
  (a, b) =>
    DRAWER_IDS.indexOf(a.drawer) - DRAWER_IDS.indexOf(b.drawer) ||
    groupRank(a) - groupRank(b) ||
    kindRank(a.id) - kindRank(b.id) ||
    a.id.localeCompare(b.id),
);

export const archiveFile = (id: string): ArchiveFile | undefined =>
  ARCHIVE_FILES.find((file) => file.id === id);

/** Search of the toolbar (PLAN 9.8): a file number, a part of it, or the number of an item DNA. */
export function searchArchive(query: string): ArchiveFile[] {
  const needle = query
    .trim()
    .replace(/^#?(DNA-)?/i, '')
    .toLowerCase();
  if (!needle) return [];
  return ARCHIVE_FILES.filter(
    (file) => file.id.toLowerCase().includes(needle) || file.title.toLowerCase().includes(needle),
  );
}

export { pad as padNumber, PLACES as ARCHIVE_PLACES };
