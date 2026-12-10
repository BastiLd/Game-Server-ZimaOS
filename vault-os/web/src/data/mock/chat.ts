// Chat, voice and system lines of the case day (PLAN 5 "Chat-Protokoll", PLAN 9.12).
// The 13 lines of the script are verbatim; the rest is filler in the same tone.
import { CASE_IDS, PLAYERS } from '@/config/brand';
import { clock } from '../time';
import type { ChatLine } from '../types';
import { playerByName, playerByUuid, SESSIONS } from './players';

const { owner: A, suspect: X, accomplice: Y, listener: Z, admin: ADMIN } = PLAYERS;

type Say = [time: string, name: string, text: string, caseId?: string];
type Voice = [
  time: string,
  name: string,
  seconds: number,
  listeners: string[],
  level: number,
  caseId?: string,
];

/** PLAN 5, verbatim. */
const SCRIPT_CHAT: Say[] = [
  ['00:28:31', A, 'neue schaufel liegt jetzt in der truhe, finger weg', CASE_IDS.item],
  ['00:28:44', X, 'effizienz 2? nicht schlecht', CASE_IDS.item],
  ['00:28:52', A, 'jap, hab ewig dafuer gesammelt', CASE_IDS.item],
  ['00:30:15', X, 'bin kurz weg, muss was erledigen', CASE_IDS.item],
  ['00:30:41', Y, 'komm runter zur alten mine', CASE_IDS.item],
  ['00:30:50', X, 'bin unterwegs', CASE_IDS.item],
  ['00:33:12', X, 'was war das', CASE_IDS.incident],
  ['00:33:21', X, 'der weg ist zu!!', CASE_IDS.incident],
  ['00:33:25', Y, 'hab dir doch gesagt, das hier ist nicht sicher', CASE_IDS.incident],
  ['00:33:39', Y, 'gib her', CASE_IDS.incident],
  ['00:33:44', Y, 'danke', CASE_IDS.incident],
];
const SCRIPT_VOICE: Voice[] = [['00:33:05', X, 7, [Y, Z], 0.72, CASE_IDS.incident]];
/** The one server line of the script; other system lines follow from the sessions. */
export const SCRIPT_SERVER_LINE = { time: '00:36:12', target: X, by: ADMIN } as const;

const FILLER_CHAT: Say[] = [
  // the night of the case
  ['00:03:40', A, 'abend zusammen'],
  ['00:11:02', Z, 'hi'],
  ['00:12:05', X, 'servus', CASE_IDS.person],
  ['00:15:03', A, 'wer hat lust auf mine heute?'],
  ['00:15:20', X, 'spaeter vielleicht', CASE_IDS.person],
  ['00:20:30', Y, 'moin'],
  ['00:24:48', A, 'endlich genug eisen fuer die schaufel', CASE_IDS.item],
  ['00:29:20', Z, 'bin kurz afk'],
  ['00:35:02', A, 'hat jemand meine schaufel gesehen??', CASE_IDS.item],
  ['00:35:30', A, 'die truhe ist leer', CASE_IDS.item],
  ['00:35:41', Y, 'keine ahnung, war nicht in der naehe', CASE_IDS.item],
  ['00:37:05', A, 'was ist mit X los?', CASE_IDS.lockdown],
  // daytime
  ['08:40:31', 'FelsFritz', 'keiner da? dann farm ich halt alleine'],
  ['09:14:05', 'FelsFritz', 'morgen! brauchst du eichenholz?'],
  ['09:15:12', 'Tannenzapfen', 'immer'],
  ['10:20:18', 'Tannenzapfen', 'wer hat den creeper vor meiner tuer vergessen'],
  ['10:21:02', 'BlockBäcker', 'ich wars nicht :D'],
  ['11:50:44', 'KupferKarl', 'verkaufe kupfer, viel kupfer'],
  ['13:10:03', 'PixelPilz', 'komm zum pilzfeld bei -80, 64, 210'],
  ['13:12:27', 'LavaLisa', 'ok'],
  ['15:00:09', 'Brotkrume', 'brot ist fertig, wer will'],
  // afternoon and evening
  ['17:03:22', A, 'meine schaufel ist immer noch weg', CASE_IDS.item],
  ['17:04:10', Y, 'pech'],
  ['17:21:05', X, 'bin wieder da', CASE_IDS.person],
  ['17:22:14', A, 'X, wir muessen reden', CASE_IDS.person],
  ['17:23:02', X, 'worueber', CASE_IDS.person],
  ['19:04:08', 'KupferKarl', 'kupfer jemand?'],
  ['19:05:19', 'Nebelwolf', 'nein danke karl'],
];
const FILLER_VOICE: Voice[] = [
  ['00:22:15', A, 3, [], 0.35],
  ['00:33:30', Y, 4, [X, Z], 0.58, CASE_IDS.incident],
  ['13:11:20', 'PixelPilz', 5, ['LavaLisa'], 0.64],
  ['17:22:40', A, 6, [Z], 0.81],
];

/** The interface builds the visible text of voice and system lines from i18n. */
type RawChatLine = ChatLine;

function build(): RawChatLine[] {
  const lines: Array<Omit<RawChatLine, 'id'>> = [];
  for (const [time, name, text, caseId] of [...SCRIPT_CHAT, ...FILLER_CHAT]) {
    lines.push({
      at: clock(time),
      channel: 'chat',
      playerUuid: playerByName(name).uuid,
      playerName: name,
      text,
      caseId: caseId ?? null,
    });
  }
  for (const [time, name, seconds, listeners, level, caseId] of [...SCRIPT_VOICE, ...FILLER_VOICE]) {
    lines.push({
      at: clock(time),
      channel: 'voice',
      playerUuid: playerByName(name).uuid,
      playerName: name,
      text: '',
      voice: { durationMs: seconds * 1000, listeners, level },
      caseId: caseId ?? null,
    });
  }
  lines.push({
    at: clock(SCRIPT_SERVER_LINE.time),
    channel: 'system',
    playerUuid: playerByName(SCRIPT_SERVER_LINE.target).uuid,
    playerName: SCRIPT_SERVER_LINE.target,
    text: '',
    system: { kind: 'lockdown', name: SCRIPT_SERVER_LINE.target, by: SCRIPT_SERVER_LINE.by },
    caseId: CASE_IDS.lockdown,
  });
  // Join and leave lines follow from the sessions. The administrator is vanished and leaves no trace in the chat.
  for (const session of SESSIONS) {
    const player = playerByUuid(session.playerUuid);
    if (!player || player.role === 'staff') continue;
    const duringLockdown =
      session.joinedAt === clock('00:44:03.118') || session.leftAt === clock('00:41:55.320');
    const caseId = duringLockdown ? CASE_IDS.lockdown : null;
    const base = {
      channel: 'system' as const,
      playerUuid: player.uuid,
      playerName: player.name,
      text: '',
      caseId,
    };
    lines.push({ ...base, at: session.joinedAt, system: { kind: 'join', name: player.name } });
    if (session.leftAt !== null)
      lines.push({
        ...base,
        at: session.leftAt,
        system: { kind: 'leave', name: player.name, reason: session.leaveReason ?? null },
      });
  }
  lines.sort((a, b) => a.at - b.at);
  return lines.map((line, i) => ({ ...line, id: `C-${String(i + 1).padStart(4, '0')}` }));
}

export const CHAT_LINES: readonly RawChatLine[] = build();
