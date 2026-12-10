// Mock data of ALARME.log (PLAN 9.22): the fixed feed of 07.12.2026.
import { CASE_IDS, ITEM_DNA, PLAYERS } from '@/config/brand';
import { clock } from '../time';
import type { Alarm, AlarmChannel, AlarmLevel } from '../types';

const REPLAY_CHANNELS: readonly AlarmChannel[] = ['item-alarm', 'redstone-falle', 'lockdown', 'combat-log'];

const alarm = (
  time: string,
  channel: AlarmChannel,
  level: AlarmLevel,
  title: string,
  fields: Array<[string, string]>,
  caseId: string | null,
  read = true,
): Alarm => ({
  id: `alarm-${time}-${channel}`,
  at: clock(time),
  channel,
  level,
  title,
  fields: fields.map(([label, value]) => ({ label, value })),
  caseId,
  replay: REPLAY_CHANNELS.includes(channel) && caseId !== null,
  read,
});

export const ALARMS: readonly Alarm[] = [
  alarm(
    '00:30:12',
    'item-alarm',
    'critical',
    'Wertgegenstand von Nicht-Besitzer entnommen',
    [
      ['Item', ITEM_DNA],
      ['Spieler', PLAYERS.suspect],
      ['Ort', 'Truhe (122, 64, -40)'],
      ['Aktenzeichen', CASE_IDS.item],
    ],
    CASE_IDS.item,
  ),
  alarm(
    '00:33:11',
    'redstone-falle',
    'warning',
    'Falle ausgelöst',
    [
      ['Ort', 'Stolperdraht (147, 12, -14)'],
      ['Spieler', PLAYERS.suspect],
    ],
    CASE_IDS.incident,
  ),
  alarm(
    '00:36:10',
    'lockdown',
    'critical',
    'Lockdown ausgelöst',
    [
      ['Spieler', PLAYERS.suspect],
      ['Ausgelöst durch', PLAYERS.admin],
      ['Aktenzeichen', CASE_IDS.lockdown],
    ],
    CASE_IDS.lockdown,
  ),
  alarm(
    '00:38:40',
    'item-alarm',
    'warning',
    'Item in Lava zerstört',
    [
      ['Item', ITEM_DNA],
      ['Ort', '(153, 11, -10)'],
      ['Letzter Besitzer', PLAYERS.accomplice],
    ],
    CASE_IDS.item,
  ),
  alarm(
    '00:41:55',
    'combat-log',
    'critical',
    'Verlassen während des Lockdowns',
    [
      ['Spieler', PLAYERS.suspect],
      ['Inventar', 'gesperrt'],
      ['Ersatz', 'NPC-Klon'],
    ],
    CASE_IDS.lockdown,
  ),
  alarm(
    '00:44:03',
    'combat-log',
    'notice',
    'Wiedereintritt, sofort wieder im Lockdown',
    [['Spieler', PLAYERS.suspect]],
    CASE_IDS.lockdown,
  ),
  alarm('03:00:12', 'system', 'info', 'Backup erfolgreich', [['Größe', '1,84 GB']], null),
  alarm(
    '17:20:30',
    'sicherheit',
    'notice',
    'Watchlist-Spieler beigetreten',
    [
      ['Spieler', PLAYERS.suspect],
      ['Ort', 'Spawn (12, 68, -45)'],
    ],
    CASE_IDS.person,
    false,
  ),
  alarm(
    '17:20:30',
    'system',
    'info',
    'Verbindung getrennt (Timed out)',
    [
      ['Spieler', PLAYERS.accomplice],
      ['Letzte Position', '(-310, 70, 205)'],
    ],
    null,
    false,
  ),
  alarm(
    '19:09:31',
    'system',
    'warning',
    'TPS-Einbruch',
    [['Messwert', '14,2 TPS für 38 Sekunden']],
    null,
    false,
  ),
];
