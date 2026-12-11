// The script of REPLAY.exe (PLAN 11.1 and 11.5). (Opus 5.5) Waypoints, events and the
// director table are data; the choreography (samples every 250 ms) is built from them in
// `replay3d/choreo`. Times are replay times: milliseconds since 00:00 of the case day.
import {
  CASE_IDS,
  DROP_ENTITY_ID,
  ITEM_DNA,
  MOCK_SEED,
  PLAYERS,
  RADAR_HEIGHT_WINDOW,
  RADAR_RADIUS,
} from '@/config/brand';
import { DEFAULT_VALUES } from '../settings/schema';
import { clock, dayMs } from '../time';
import type {
  DirectorCue,
  ReplayData,
  ReplayEvent,
  ReplayEventKind,
  ReplayFigure,
  ReplayFilter,
  ReplayRole,
  ReplayWaypoint,
  Vec3,
} from '../types';
import { MOVEMENTS, WITNESSES } from './case';
import { CHAT_LINES } from './chat';
import { playerByName } from './players';

/** Replay time of a clock text such as `00:33:40.412`. */
export const rt = (text: string): number => dayMs(clock(text));

export const REPLAY_DATA_FROM = rt('00:30:00.000');
export const REPLAY_DATA_TO = rt('00:38:45.000');

/** Windows of the case files (PLAN 11.1). */
export const REPLAY_CASE_WINDOWS: Readonly<Record<string, readonly [number, number]>> = {
  [CASE_IDS.item]: [REPLAY_DATA_FROM, REPLAY_DATA_TO],
  [CASE_IDS.incident]: [rt('00:32:40.412'), rt('00:34:40.412')],
  [CASE_IDS.lockdown]: [rt('00:35:10.000'), rt('00:37:10.000')],
};

const ROLES: Record<string, ReplayRole> = {
  [PLAYERS.owner]: 'owner',
  [PLAYERS.suspect]: 'suspect',
  [PLAYERS.accomplice]: 'accomplice',
  [PLAYERS.listener]: 'listener',
  [PLAYERS.admin]: 'admin',
};

/** Order of the figures everywhere in the window: Tab order, tracks, cards. */
export const FIGURE_ORDER = [
  PLAYERS.suspect,
  PLAYERS.accomplice,
  PLAYERS.listener,
  PLAYERS.owner,
  PLAYERS.admin,
] as const;

const CHEST: Vec3 = [122.5, 64.5, -39.5];
const LAMP: Vec3 = [146.5, -5.5, -16.6];
const LEVER: Vec3 = [146.5, -6.6, -16.6];

/** The waypoints of PLAN 11.5 that come on top of the table "Bewegungen" of PLAN 5. */
const EXTRA: Record<string, ReplayWaypoint[]> = {
  [PLAYERS.suspect]: [
    {
      t: rt('00:30:12.337'),
      position: [123.5, 64, -38.6],
      behaviour: 'öffnet die Truhe und nimmt das Item, danach in der Hand',
      look: { yaw: 135, pitch: 35 },
      action: 'open',
    },
    {
      t: rt('00:33:55'),
      position: [151.0, 12, -10.5],
      behaviour: 'geht in der Kammer an diese Stelle, bleibt stehen und schaut zu SpielerY',
      lookAt: PLAYERS.accomplice,
    },
    {
      t: rt('00:36:40.000'),
      position: null,
      behaviour: 'wird versetzt und verlässt den Ausschnitt (danach bei 200, 80, 200)',
      action: 'teleport',
    },
  ],
  [PLAYERS.accomplice]: [
    {
      t: rt('00:33:46'),
      position: [153.5, 12, -10.2],
      behaviour: 'geht neben das Lavabecken zurück und schaut zu SpielerX',
      lookAt: PLAYERS.suspect,
    },
    {
      t: rt('00:38:38'),
      position: [153.5, 12, -10.2],
      behaviour: 'dreht sich zur Lava',
      look: { yaw: -23, pitch: 40 },
    },
    {
      t: rt('00:38:39.700'),
      position: [153.5, 12, -10.2],
      behaviour: 'wirft das Item (Taste Q), es fällt in das Lavabecken',
      look: { yaw: -23, pitch: 40 },
      action: 'throw',
    },
  ],
  [PLAYERS.listener]: [
    { t: rt('00:33:12.100'), position: [146, -8, -16], behaviour: 'schaut zur Lampe', lookAt: LAMP },
    {
      t: rt('00:33:14.200'),
      position: [146, -8, -16],
      behaviour: 'greift zum Hebel (Armschwung)',
      lookAt: LEVER,
      action: 'lever',
    },
  ],
  [PLAYERS.owner]: [
    {
      t: rt('00:38:45'),
      position: [118.0, 64, -52.0],
      behaviour: 'Bauschleife (Armschwung alle 0,6 s, Blick Nord)',
      look: { yaw: 180, pitch: 20 },
      action: 'build',
    },
  ],
};

/** Hints of the table "Bewegungen" that carry a view or an action. */
function enrich(name: string, waypoint: ReplayWaypoint): ReplayWaypoint {
  const text = waypoint.behaviour;
  if (name === PLAYERS.suspect && waypoint.t === REPLAY_DATA_FROM) return { ...waypoint, lookAt: CHEST };
  if (name === PLAYERS.accomplice && /Yaw 135/.test(text))
    return { ...waypoint, look: { yaw: 135, pitch: 0 } };
  if (name === PLAYERS.accomplice && /hebt das Item auf/.test(text)) return { ...waypoint, action: 'pickup' };
  if (name === PLAYERS.owner) return { ...waypoint, look: { yaw: 180, pitch: 20 }, action: 'build' };
  if (name === PLAYERS.listener) return { ...waypoint, look: { yaw: 180, pitch: 0 } };
  if (name === PLAYERS.accomplice && waypoint.t === REPLAY_DATA_FROM)
    return { ...waypoint, look: { yaw: 135, pitch: 0 } };
  return waypoint;
}

function figures(): ReplayFigure[] {
  return FIGURE_ORDER.map((name) => {
    const player = playerByName(name);
    const track = MOVEMENTS.find((entry) => entry.playerName === name);
    const base: ReplayWaypoint[] = (track?.waypoints ?? []).map((point) =>
      enrich(name, { t: dayMs(point.at), position: point.position, behaviour: point.behaviour }),
    );
    const waypoints = [...base, ...(EXTRA[name] ?? [])].sort((a, b) => a.t - b.t);
    return {
      name,
      uuid: player.uuid,
      role: ROLES[name] ?? 'owner',
      skin: player.skin,
      inScene: name !== PLAYERS.admin,
      waypoints,
    };
  });
}

type EventRow = [time: string, kind: ReplayEventKind, actor: string | null, position: Vec3 | null];
const KEY: ReadonlySet<ReplayEventKind> = new Set([
  'take',
  'tripwire',
  'lever',
  'door',
  'drop',
  'pickup',
  'lockdown',
  'destroy',
]);
const FILTER: Record<ReplayEventKind, ReplayFilter> = {
  take: 'item',
  drop: 'item',
  pickup: 'item',
  destroy: 'item',
  mine: 'trap',
  tripwire: 'trap',
  lamp: 'trap',
  lever: 'trap',
  door: 'trap',
  pin: 'lockdown',
  code: 'lockdown',
  lockdown: 'lockdown',
  server: 'lockdown',
  teleport: 'lockdown',
  chat: 'chat',
  voice: 'chat',
};

/** The events of the night in the order of PLAN 11.5 (ITEM_EVENTS and SIDE_EVENTS of PLAN 5). */
const EVENT_ROWS: EventRow[] = [
  ['00:30:12.337', 'take', PLAYERS.suspect, [122, 64, -40]],
  ['00:31:20.000', 'mine', PLAYERS.suspect, [141, 63, -22]],
  ['00:33:11.300', 'tripwire', PLAYERS.suspect, [147, 12, -14]],
  ['00:33:12.100', 'lamp', null, [146, -6, -17]],
  ['00:33:14.200', 'lever', PLAYERS.listener, [146, -7, -17]],
  ['00:33:15.904', 'door', null, [144, 12, -14]],
  ['00:33:40.412', 'drop', PLAYERS.suspect, [152.14, 12.0, -11.88]],
  ['00:33:42.540', 'pickup', PLAYERS.accomplice, [152.4, 12, -11.6]],
  ['00:36:02.000', 'pin', PLAYERS.admin, null],
  ['00:36:07.000', 'code', PLAYERS.admin, null],
  ['00:36:10.000', 'lockdown', PLAYERS.admin, [151.0, 12.0, -10.5]],
  ['00:36:40.000', 'teleport', PLAYERS.suspect, [151.0, 12.0, -10.5]],
  ['00:38:40.200', 'destroy', null, [153, 11, -10]],
];

function events(): ReplayEvent[] {
  const list: ReplayEvent[] = EVENT_ROWS.map(([time, kind, actor, position]) => ({
    id: `E-${kind}`,
    t: rt(time),
    kind,
    filter: FILTER[kind],
    actor,
    position,
    text: '',
    key: KEY.has(kind),
  }));
  for (const line of CHAT_LINES) {
    const t = dayMs(line.at);
    if (t < REPLAY_DATA_FROM || t > REPLAY_DATA_TO) continue;
    if (line.channel === 'chat') {
      list.push({
        id: line.id,
        t,
        kind: 'chat',
        filter: 'chat',
        actor: line.playerName,
        position: null,
        text: line.text,
        key: false,
      });
    } else if (line.channel === 'voice' && line.voice) {
      list.push({
        id: line.id,
        t,
        kind: 'voice',
        filter: 'chat',
        actor: line.playerName,
        position: null,
        text: '',
        key: false,
        durationMs: line.voice.durationMs,
        listeners: line.voice.listeners,
      });
    } else if (line.channel === 'system' && line.system?.kind === 'lockdown') {
      list.push({
        id: line.id,
        t,
        kind: 'server',
        filter: 'lockdown',
        actor: line.system.name,
        position: null,
        text: '',
        key: false,
      });
    }
  }
  return list.sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
}

const cue = (time: string, rest: Omit<DirectorCue, 't'>): DirectorCue => ({ t: rt(time), ...rest });

/** The column "Regie ab hier" (PLAN 11.5). */
const DIRECTOR: DirectorCue[] = [
  cue('00:30:00.000', { camera: 'marker', target: 'chest', distance: 6 }),
  cue('00:30:12.337', { camera: 'marker', target: 'chest', distance: 3 }),
  cue('00:30:34.000', { camera: 'drone', target: PLAYERS.suspect }),
  cue('00:31:20.000', { camera: 'bodycam', target: PLAYERS.suspect }),
  cue('00:32:40.000', { camera: 'pov', target: PLAYERS.suspect }),
  cue('00:33:11.300', {
    camera: 'free',
    pose: { position: [157, 3, -26], lookAt: [146, 2.5, -15.5], fov: 70 },
    xray: true,
  }),
  cue('00:33:19.000', { camera: 'drone', target: PLAYERS.suspect }),
  cue('00:33:37.000', { camera: 'pov', target: PLAYERS.accomplice }),
  cue('00:33:46.000', {
    camera: 'marker',
    target: 'point',
    orbit: { center: [153, 13, -11], radius: 2.5, height: 14.5, degPerSecond: 6 },
  }),
  cue('00:36:07.000', { camera: 'drone', target: PLAYERS.suspect, distance: 4 }),
  cue('00:36:45.000', { camera: 'marker', target: PLAYERS.accomplice, distance: 4 }),
  cue('00:38:35.000', { camera: 'bodycam', target: PLAYERS.accomplice }),
];

const setting = (key: string, fallback: number): number => {
  const value = DEFAULT_VALUES[key];
  return typeof value === 'number' ? value : fallback;
};
const flag = (key: string): boolean => DEFAULT_VALUES[key] !== false;

export function buildReplay(caseId: string): ReplayData {
  const [from, to] = REPLAY_CASE_WINDOWS[caseId] ?? [REPLAY_DATA_FROM, REPLAY_DATA_TO];
  return {
    caseId,
    from,
    to,
    dataFrom: REPLAY_DATA_FROM,
    dataTo: REPLAY_DATA_TO,
    seed: MOCK_SEED,
    sampleIntervalMs: setting('replay.sample-interval-ms', 250),
    voiceRange: setting('replay.voice-range-blocks', 48),
    radar: {
      radius: setting('radar.horizontal-chunks', RADAR_RADIUS / 16) * 16,
      heightWindow: setting('radar.vertical-chunks', RADAR_HEIGHT_WINDOW / 16) * 16,
      includeStaff: flag('radar.include-staff'),
      markVanished: flag('radar.mark-vanished'),
    },
    figures: figures(),
    events: events(),
    director: DIRECTOR,
    item: {
      dna: ITEM_DNA,
      entityId: DROP_ENTITY_ID,
      label: 'Eisenschaufel, Effizienz II',
      phases: [
        { from: 0, state: 'chest', holder: null, slot: 'Truhen-Slot 12' },
        { from: rt('00:30:12.337'), state: 'held', holder: PLAYERS.suspect, slot: 'Hotbar-Slot 4' },
        { from: rt('00:33:40.412'), state: 'entity', holder: null, slot: null },
        { from: rt('00:33:42.540'), state: 'held', holder: PLAYERS.accomplice, slot: 'Inventar-Slot 12' },
        { from: rt('00:38:39.700'), state: 'thrown', holder: null, slot: null },
        { from: rt('00:38:40.200'), state: 'destroyed', holder: null, slot: null },
      ],
    },
    radarFixed: [
      { id: 'take', t: rt('00:30:12.337'), position: [122, 64, -40], rows: WITNESSES[CASE_IDS.item] ?? [] },
      {
        id: 'drop',
        t: rt('00:33:40.412'),
        position: [152.14, 12.0, -11.88],
        rows: WITNESSES[CASE_IDS.incident] ?? [],
      },
    ],
  };
}
