// Mock personnel files (PLAN 9.15): fixed values for the figures of the case, the rest
// from the seed.
import { CASE_IDS, CLIENT_VERSION, PLAYERS } from '@/config/brand';
import { at, CASE_DAY_START, clock, DAY_MS } from '../time';
import type { DossierNote, DossierSession, LeaveReason, Player, PlayerDossier, Vec3 } from '../types';
import { CASES } from './case';
import { ONLINE_PLAYERS } from './lockdown';
import { MOCK_NOW, PLAYER_LIST, SESSIONS } from './players';
import { createRng } from './rng';

/** The eight person files of the drawer PERSONEN (PLAN 9, mock base). */
export const PERSON_CASES: Readonly<Record<string, string>> = {
  Tannenzapfen: '2026-PER-0025',
  LavaLisa: '2026-PER-0026',
  Nebelwolf: '2026-PER-0027',
  KupferKarl: '2026-PER-0028',
  [PLAYERS.owner]: '2026-PER-0029',
  [PLAYERS.accomplice]: '2026-PER-0030',
  [PLAYERS.suspect]: CASE_IDS.person,
  [PLAYERS.listener]: '2026-PER-0032',
};

const CASE_TITLE = new Map(CASES.map((file) => [file.caseId, file.title]));
const linked = (caseId: string, fallback: string) => ({ caseId, title: CASE_TITLE.get(caseId) ?? fallback });

function reasonOf(text: string | undefined, open: boolean): LeaveReason {
  if (open) return 'online';
  if (!text) return 'quit';
  if (text.includes('Timed out')) return 'timeout';
  if (text.includes('Lockdown')) return 'lockdown';
  return 'quit';
}

const NOTE_TEXTS = [
  'Hat beim Marktplatz-Umbau geholfen, zuverlässig.',
  'Fragt häufig nach Bauplätzen in Spawn-Nähe.',
  'Wurde gebeten, die Redstone-Uhr am Fluss abzuschalten.',
  'Freundlich im Chat, keine Auffälligkeiten.',
  'Hat eine verlorene Truhe gemeldet, Fund bestätigt.',
];

function buildDossier(player: Player): PlayerDossier {
  const rng = createRng(300 + player.colorIndex);
  const isSuspect = player.name === PLAYERS.suspect;
  const online = ONLINE_PLAYERS.find((row) => row.player.uuid === player.uuid) ?? null;
  const own = SESSIONS.filter((s) => s.playerUuid === player.uuid).sort((a, b) => b.joinedAt - a.joinedAt);

  const sessions: DossierSession[] = own.map((s) => ({
    id: s.id,
    joinedAt: s.joinedAt,
    leftAt: s.leftAt,
    world: 'world',
    reason: reasonOf(s.leaveReason, s.leftAt === null),
  }));
  // Older sessions from the seed, one or two per earlier day.
  const olderCount = player.banned ? 3 : rng.int(4, 7);
  for (let i = 0; i < olderCount; i += 1) {
    const dayStart = CASE_DAY_START - (i + 1 + (player.banned ? 3 : 0)) * DAY_MS;
    const joinedAt = dayStart + rng.int(9, 21) * 3600000 + rng.int(0, 3599) * 1000;
    const roll = rng.next();
    sessions.push({
      id: `${player.name}-old-${i}`,
      joinedAt,
      leftAt: joinedAt + rng.int(12, 170) * 60000 + rng.int(0, 59) * 1000,
      world: rng.chance(0.15) ? 'world_nether' : 'world',
      reason: player.banned && i === 0 ? 'kick' : roll < 0.08 ? 'timeout' : roll < 0.12 ? 'kick' : 'quit',
    });
  }

  const notes: DossierNote[] = [];
  if (isSuspect) {
    notes.push({
      id: 'x-warning',
      kind: 'warning',
      at: clock('01:04:10'),
      author: PLAYERS.admin,
      text: 'Verwarnung wegen Entnahme einer fremden Eisenschaufel und Verlassen während des Lockdowns.',
      caseId: CASE_IDS.lockdown,
    });
    notes.push({
      id: 'x-note',
      kind: 'note',
      at: clock('01:06:30'),
      author: PLAYERS.admin,
      text: 'Auf die Watchlist gesetzt. Beitritte lösen einen Hinweis im Alarm-Feed aus.',
    });
  }
  if (player.warned && !isSuspect)
    notes.push({
      id: `${player.name}-warning`,
      kind: 'warning',
      at: CASE_DAY_START - 6 * DAY_MS + at(16, 12, 40) - CASE_DAY_START,
      author: PLAYERS.admin,
      text: 'Verwarnung wegen wiederholtem Spam im Handelskanal.',
    });
  if (player.banned) {
    notes.push({
      id: `${player.name}-mute`,
      kind: 'mute',
      at: CASE_DAY_START - 6 * DAY_MS + 19 * 3600000,
      author: PLAYERS.admin,
      text: 'Mute für 24 Stunden wegen Beleidigungen im Chat.',
    });
    notes.push({
      id: `${player.name}-ban`,
      kind: 'ban',
      at: player.lastSeenAt + 4 * 60000,
      author: PLAYERS.admin,
      text: 'Dauerhafter Ausschluss nach mutwilliger Zerstörung am Marktplatz. Einspruch im Forum möglich.',
    });
  }
  if (!isSuspect && rng.chance(0.6))
    notes.push({
      id: `${player.name}-note`,
      kind: 'note',
      at: CASE_DAY_START - rng.int(2, 20) * DAY_MS + rng.int(10, 21) * 3600000,
      author: PLAYERS.admin,
      text: rng.pick(NOTE_TEXTS),
    });
  notes.sort((a, b) => a.at - b.at);

  const personCaseId = PERSON_CASES[player.name] ?? null;
  const cases = isSuspect
    ? [
        linked(CASE_IDS.item, 'Diebstahl einer Eisenschaufel'),
        linked(CASE_IDS.incident, 'Vorfall'),
        linked(CASE_IDS.lockdown, 'Lockdown'),
        linked(CASE_IDS.person, 'Personenakte'),
      ]
    : [
        ...(player.caseRole ? [linked(CASE_IDS.item, 'Diebstahl einer Eisenschaufel')] : []),
        ...(personCaseId ? [{ caseId: personCaseId, title: `Personenakte ${player.name}` }] : []),
      ];

  const lastOwn = own[0];
  const lastPosition: Vec3 = online?.position ??
    lastOwn?.lastPosition ?? [rng.int(-300, 240), rng.int(60, 78), rng.int(-80, 240)];
  const playedToday = (dayStart: number): number =>
    sessions.reduce((sum, s) => {
      const from = Math.max(s.joinedAt, dayStart);
      const to = Math.min(s.leftAt ?? MOCK_NOW, dayStart + DAY_MS);
      return to > from ? sum + (to - from) / 60000 : sum;
    }, 0);
  const days = Array.from({ length: 14 }, (_, i) => {
    const dayStart = CASE_DAY_START - (13 - i) * DAY_MS;
    return { dayStart, minutes: Math.round(playedToday(dayStart)) };
  });
  const playtimeMinutes = isSuspect ? 63 * 60 + 12 : Math.round(player.playtimeHours * 60 + rng.int(0, 59));
  const scale = playtimeMinutes / 60;

  return {
    player,
    online: !!online,
    onlineSince: online?.since ?? null,
    firstJoinAt: isSuspect ? Date.UTC(2026, 8, 14, 16, 42, 9) : player.firstSeenAt,
    lastSeenAt: player.lastSeenAt,
    playtimeMinutes,
    sessionCount: isSuspect ? 41 : sessions.length + rng.int(3, 60),
    clientVersion: CLIENT_VERSION,
    lastPosition,
    lastWorld: online?.world ?? 'world',
    spawn: online ? (lastOwn?.spawn ?? null) : null,
    watchlist: isSuspect,
    ip: `203.0.113.${isSuspect ? 87 : rng.int(2, 250)}`,
    sessions: sessions.sort((a, b) => b.joinedAt - a.joinedAt),
    notes,
    cases,
    personCaseId,
    stats: {
      days,
      blocksMined: Math.round(scale * rng.int(260, 520)),
      blocksPlaced: Math.round(scale * rng.int(120, 380)),
      chatMessages: Math.round(scale * rng.int(8, 30)),
      deaths: Math.round(scale * (rng.next() * 0.4)),
      containersOpened: Math.round(scale * rng.int(20, 70)),
    },
  };
}

const CACHE = new Map<string, PlayerDossier>();
export function dossierFor(uuid: string): PlayerDossier | null {
  const player = PLAYER_LIST.find((p) => p.uuid === uuid);
  if (!player) return null;
  let dossier = CACHE.get(uuid);
  if (!dossier) {
    dossier = buildDossier(player);
    CACHE.set(uuid, dossier);
  }
  return dossier;
}
