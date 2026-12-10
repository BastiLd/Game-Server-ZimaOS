// The 14 players of the server (PLAN 5 "Figuren" and PLAN 9 "Gemeinsame Mock-Basis").
// All names are invented; any similarity with real accounts is a coincidence.
import { CLIENT_VERSION, PLAYERS } from '@/config/brand';
import { at, CASE_DAY_START, DAY_MS } from '../time';
import type { Player, Session, SkinSpec, Vec3 } from '../types';
import { createRng, mockUuid } from './rng';

const skin = (spec: SkinSpec): SkinSpec => spec;

const MAIN: Array<Omit<Player, 'firstSeenAt' | 'lastSeenAt' | 'playtimeHours' | 'colorIndex'>> = [
  {
    uuid: '3f9a21c4-7be1-4a5d-8c60-12d9e4b7a801',
    name: PLAYERS.owner,
    role: 'player',
    caseRole: 'Besitzer der Schaufel',
    skin: skin({
      skin: '#e8b98f',
      hair: '#6b4423',
      eyes: '#2f5fa8',
      headwear: 'hair',
      headwearColor: '#6b4423',
      torso: '#2f5fbf',
      torsoAccent: '#f2f2f2',
      legs: '#3a3f55',
      shoes: '#2b2b2b',
      description: 'blauer Pullover, weiße Streifen',
    }),
  },
  {
    uuid: '7c1e5a90-3b2d-4f6a-9e41-0d8b2a6c5f13',
    name: PLAYERS.suspect,
    role: 'player',
    caseRole: 'Verdächtiger',
    warned: true,
    skin: skin({
      skin: '#d9a57c',
      hair: '#1c1c1c',
      eyes: '#3a2a1a',
      headwear: 'hood',
      headwearColor: '#151515',
      torso: '#b3261e',
      torsoAccent: '#151515',
      legs: '#26262c',
      shoes: '#111111',
      description: 'roter Hoodie, schwarze Kapuze',
    }),
  },
  {
    uuid: 'd84b06e2-91af-4c37-b5e8-6a20f3c91d44',
    name: PLAYERS.accomplice,
    role: 'player',
    caseRole: 'Komplize, hebt das Item auf',
    skin: skin({
      skin: '#c98f66',
      hair: '#8a5a2b',
      eyes: '#3f6b3a',
      headwear: 'cap',
      headwearColor: '#5b6b34',
      torso: '#6b7a3a',
      torsoAccent: '#7a5a34',
      legs: '#4a3b28',
      shoes: '#2a2118',
      description: 'grünbraune Jacke',
    }),
  },
  {
    uuid: '12e7c9ab-5d08-4b61-a3f2-9c47e0b8d625',
    name: PLAYERS.listener,
    role: 'player',
    caseRole: 'versteckter Lauscher im Untergrund',
    skin: skin({
      skin: '#e3c0a4',
      hair: '#5a4a7a',
      eyes: '#6a4fb0',
      headwear: 'band',
      headwearColor: '#8a6fd0',
      torso: '#6a4fb0',
      torsoAccent: '#8c8c96',
      legs: '#55555f',
      shoes: '#33333a',
      description: 'violette und graue Kleidung',
    }),
  },
  {
    uuid: '5a0d3e77-c2b9-4e18-8f6b-31a9d7c04e92',
    name: PLAYERS.admin,
    role: 'staff',
    caseRole: 'Administrator, unsichtbar (Vanish)',
    skin: skin({
      skin: '#caa07e',
      hair: '#0f0f0f',
      eyes: '#d8a520',
      headwear: 'hood',
      headwearColor: '#101010',
      torso: '#141414',
      torsoAccent: '#d8a520',
      legs: '#161616',
      shoes: '#d8a520',
      description: 'Schwarz mit goldenen Details',
    }),
  },
];

const EXTRA_NAMES = [
  'Tannenzapfen',
  'LavaLisa',
  'Nebelwolf',
  'KupferKarl',
  'FelsFritz',
  'Brotkrume',
  'BlockBäcker',
  'Moosmann77',
  'PixelPilz',
] as const;
const SKIN_TONES = ['#f0c8a0', '#e0ac82', '#c68e62', '#a8744e', '#8a5c3c'];
const HAIR = ['#2a1c12', '#6b4423', '#a8742e', '#d8b060', '#7a2a1a', '#3a3a44', '#c8c8d0'];
const CLOTH = [
  '#2f8f5f',
  '#d8782a',
  '#3a6fd0',
  '#c23a6a',
  '#7a8a9a',
  '#b89a2a',
  '#5a3a8a',
  '#2a8a9a',
  '#8a4a2a',
];
const HEADWEAR: SkinSpec['headwear'][] = [
  'hair',
  'cap',
  'band',
  'hair',
  'bald',
  'hair',
  'cap',
  'hood',
  'hair',
];

function buildPlayers(): Player[] {
  const rng = createRng(1);
  const day = (offset: number): number => CASE_DAY_START - offset * DAY_MS;
  // SpielerX: 63 h 12 min (PLAN 9.15).
  const mainPlaytime = [412, 63.2, 233, 96, 1260];
  const players: Player[] = MAIN.map((p, i) => ({
    ...p,
    // PLAN 9 (mock base): SpielerX was warned on 07.12.2026.
    warned: p.name === PLAYERS.suspect ? true : undefined,
    firstSeenAt: day(420 - i * 61) + rng.int(8, 20) * 3600000,
    lastSeenAt: 0,
    playtimeHours: mainPlaytime[i] ?? 100,
    colorIndex: i,
  }));
  EXTRA_NAMES.forEach((name, i) => {
    const cloth = CLOTH[i % CLOTH.length] as string;
    players.push({
      uuid: mockUuid(rng),
      name,
      role: 'player',
      firstSeenAt: day(rng.int(20, 380)) + rng.int(8, 21) * 3600000 + rng.int(0, 3599) * 1000,
      lastSeenAt: 0,
      playtimeHours: rng.int(12, 640),
      colorIndex: 5 + i,
      banned: name === 'Moosmann77' ? true : undefined,
      warned: name === 'FelsFritz' ? true : undefined,
      skin: {
        skin: rng.pick(SKIN_TONES),
        hair: rng.pick(HAIR),
        eyes: rng.pick(['#2f5fa8', '#3a2a1a', '#3f6b3a', '#5a5a66']),
        headwear: HEADWEAR[i % HEADWEAR.length] ?? 'hair',
        headwearColor: CLOTH[(i + 3) % CLOTH.length] as string,
        torso: cloth,
        torsoAccent: CLOTH[(i + 5) % CLOTH.length] as string,
        legs: rng.pick(['#3a3f55', '#4a3b28', '#26262c', '#55555f']),
        shoes: rng.pick(['#2b2b2b', '#4a3b28', '#111111']),
        description: 'prozedural erzeugt',
      },
    });
  });
  return players;
}

export const PLAYER_LIST: readonly Player[] = buildPlayers();
const BY_NAME = new Map(PLAYER_LIST.map((p) => [p.name, p]));
const BY_UUID = new Map(PLAYER_LIST.map((p) => [p.uuid, p]));

export function playerByName(name: string): Player {
  const player = BY_NAME.get(name);
  if (!player) throw new Error(`unknown player: ${name}`);
  return player;
}
export const playerByUuid = (uuid: string): Player | undefined => BY_UUID.get(uuid);

// ---- sessions of the case day (PLAN 5 "Online-Tracker-Abfrage", PLAN 9 mock base) -----------
interface Row {
  name: string;
  joined: [number, number, number, number?];
  left: [number, number, number, number?] | null;
  spawn?: Vec3;
  lastPosition?: Vec3;
  leaveReason?: string;
}
const ROWS: Row[] = [
  // night: the case itself
  { name: PLAYERS.admin, joined: [0, 2, 0], left: [1, 45, 0] },
  { name: PLAYERS.listener, joined: [0, 5, 40], left: [1, 30, 12] },
  { name: PLAYERS.owner, joined: [0, 3, 10], left: [1, 12, 40] },
  {
    name: PLAYERS.suspect,
    joined: [0, 11, 48],
    left: [0, 41, 55, 320],
    lastPosition: [200, 80, 200],
    leaveReason: 'Disconnected (während des Lockdowns)',
  },
  { name: PLAYERS.accomplice, joined: [0, 20, 11], left: [0, 47, 2] },
  { name: PLAYERS.suspect, joined: [0, 44, 3, 118], left: [0, 58, 30], spawn: [200, 80, 200] },
  // daytime extras
  { name: 'FelsFritz', joined: [8, 15, 20], left: [9, 40, 2] },
  { name: 'Tannenzapfen', joined: [9, 12, 5], left: [10, 48, 31] },
  { name: 'BlockBäcker', joined: [10, 5, 0], left: [11, 22, 40] },
  { name: 'KupferKarl', joined: [11, 30, 2], left: [12, 15, 48] },
  { name: 'PixelPilz', joined: [12, 40, 9], left: [13, 33, 21] },
  { name: 'LavaLisa', joined: [13, 5, 44], left: [14, 20, 10] },
  { name: 'Brotkrume', joined: [14, 2, 17], left: [15, 28, 55] },
  // afternoon and evening: the tracker query 17:20:00 to 17:20:59
  {
    name: PLAYERS.accomplice,
    joined: [16, 5, 9],
    left: [17, 20, 30],
    lastPosition: [-310, 70, 205],
    leaveReason: 'Connection Lost (Timed out)',
  },
  { name: PLAYERS.admin, joined: [16, 45, 12], left: [18, 10, 4] },
  { name: PLAYERS.owner, joined: [17, 2, 40], left: [17, 44, 19] },
  { name: PLAYERS.listener, joined: [17, 18, 2], left: [18, 31, 47] },
  { name: PLAYERS.suspect, joined: [17, 20, 30], left: null, spawn: [12, 68, -45] },
  { name: 'Tannenzapfen', joined: [18, 2, 11], left: null },
  { name: 'LavaLisa', joined: [18, 20, 45], left: null },
  { name: 'Nebelwolf', joined: [18, 41, 7], left: null },
  { name: 'KupferKarl', joined: [19, 3, 30], left: null },
];

export const SESSIONS: readonly Session[] = ROWS.map((row, i) => ({
  id: `S-${String(i + 1).padStart(4, '0')}`,
  playerUuid: playerByName(row.name).uuid,
  joinedAt: at(...row.joined),
  leftAt: row.left ? at(...row.left) : null,
  clientVersion: CLIENT_VERSION,
  spawn: row.spawn,
  lastPosition: row.lastPosition,
  leaveReason: row.leaveReason,
}));

/** Mock-now: Monday, 07.12.2026, 19:20:00 (PLAN 9). */
export const MOCK_NOW = at(19, 20, 0);

// "last seen" follows from the sessions; Moosmann77 is banned and was last seen on 03.12.2026.
for (const player of PLAYER_LIST as Player[]) {
  const own = SESSIONS.filter((s) => s.playerUuid === player.uuid);
  const last = own.reduce((max, s) => Math.max(max, s.leftAt ?? MOCK_NOW), 0);
  player.lastSeenAt = last || CASE_DAY_START - 4 * DAY_MS + 21 * 3600000 + 14 * 60000;
}
