// Lockdown data: the historic case 2026-LCK-0007 and who is online at mock-now
// (PLAN 5 "Verhör-Chat", PLAN 9 "Gemeinsame Mock-Basis", PLAN 9.11).
import { CASE_IDS, ITEM_DNA, PLAYERS } from '@/config/brand';
import { fmtCoords } from '../format';
import { clock } from '../time';
import type { LockdownRecord, OnlinePlayer, Vec3 } from '../types';
import { SIDE_EVENTS } from './case';
import { MOCK_NOW, playerByName, playerByUuid, SESSIONS } from './players';
import { createRng } from './rng';

const { suspect: X, admin: ADMIN, owner: A, accomplice: Y } = PLAYERS;
const ROOM: Vec3 = [200, 80, 200];

const talk = (time: string, author: string, text: string, i: number) => ({
  id: `V-${String(i + 1).padStart(2, '0')}`,
  at: clock(time),
  author,
  staff: author === ADMIN,
  text,
});

const INTERROGATION = [
  ['00:36:52', ADMIN, `${X}, du bist im Verhörraum. Dieser Kanal ist isoliert, niemand sonst liest mit.`],
  ['00:37:10', X, 'was soll das? ich hab nichts gemacht'],
  ['00:37:31', ADMIN, `Es geht um die Eisenschaufel ${ITEM_DNA} von ${A}. Wo ist sie?`],
  ['00:37:48', X, 'keine ahnung, welche schaufel'],
  [
    '00:38:15',
    ADMIN,
    'Das Log von 00:30:12 sagt: Du nimmst sie aus der Truhe bei 122, 64, -40, Truhen-Slot 12 in deinen Hotbar-Slot 4.',
  ],
  ['00:38:39', X, 'ich hab nur reingeschaut'],
  [
    '00:39:04',
    ADMIN,
    `Und um 00:33:40 lässt du sie in der Kammer unter der alten Mine fallen. ${Y} hebt sie auf.`,
  ],
  ['00:39:40', X, '...'],
  ['00:40:22', ADMIN, 'Letzte Gelegenheit: Wer hat dir gesagt, dass du sie holen sollst?'],
  ['00:41:50', X, 'ich sag nichts mehr'],
] as const;

const fromScript = SIDE_EVENTS.filter((e) => e.at >= clock('00:36:02')).map((e) => ({
  at: e.at,
  actor: e.actorName ?? 'SERVER',
  text: `${e.text} (${e.details})`,
}));

export const LOCKDOWN_RECORD: LockdownRecord = {
  caseId: CASE_IDS.lockdown,
  targetUuid: playerByName(X).uuid,
  targetName: X,
  startedBy: ADMIN,
  startedAt: clock('00:36:10.000'),
  movedAt: clock('00:36:40.000'),
  mode: 'interrogation',
  reason: `Verdacht auf Diebstahl, Akte ${CASE_IDS.item}`,
  position: [151.0, 12.0, -10.5],
  interrogationRoom: ROOM,
  interrogation: INTERROGATION.map(([time, author, text], i) => talk(time, author, text, i)),
  combatLog: {
    leftAt: clock('00:41:55.320'),
    rejoinedAt: clock('00:44:03.118'),
    inventoryLocked: true,
    npcClone: true,
    note: 'sofort wieder im Lockdown',
  },
  protocol: [
    ...fromScript,
    { at: clock('00:36:12'), actor: 'SERVER', text: `${X} wurde von ${ADMIN} festgesetzt` },
    {
      at: clock('00:57:45'),
      actor: ADMIN,
      text: `Lockdown aufgehoben, Verwarnung eingetragen (Verhörraum ${fmtCoords(ROOM)})`,
    },
  ].sort((a, b) => a.at - b.at),
};

/** Answers of a locked player in the live channel of the preview, in the tone of the script. */
export const LIVE_REPLIES = [
  'was? warum kann ich mich nicht bewegen',
  'ich hab nichts gemacht',
  'frag doch die anderen',
  '...',
  'ich sag nichts mehr',
] as const;

const WORLD_LABEL = { world: 'Oberwelt', world_nether: 'Nether', world_the_end: 'Ende' } as const;

function buildOnline(): OnlinePlayer[] {
  const rng = createRng(3);
  const open = SESSIONS.filter((s) => s.leftAt === null);
  return open.flatMap((session) => {
    const player = playerByUuid(session.playerUuid);
    if (!player) return [];
    const main = player.name === X;
    // Everybody is in the overworld, so that the live layer of KARTE.exe shows all five.
    const world = 'world' as const;
    return [
      {
        player,
        since: session.joinedAt,
        gamemode: 'SURVIVAL' as const,
        world,
        worldLabel: WORLD_LABEL[world],
        // PLAN 9: SpielerX stands at 14, 70, -41 with a ping of 38 ms.
        position: main
          ? ([14, 70, -41] as Vec3)
          : ([rng.int(-300, 240), rng.int(58, 84), rng.int(-80, 240)] as Vec3),
        pingMs: main ? 38 : rng.int(19, 96),
      },
    ];
  });
}

/** Who is online at mock-now, 19:20:00. */
export const ONLINE_PLAYERS: readonly OnlinePlayer[] = buildOnline();
export const SERVER_SLOTS = 20;
export { MOCK_NOW };
