// Mock data of ADMIN_TOOLS.exe (PLAN 9.21): the fixed audit rows of the case night, seeded
// rows of the days before, and the history of single blocks for "Inspect".
import { CASE_IDS, PLAYERS } from '@/config/brand';
import { CASE_DAY_START, DAY_MS, clock } from '../time';
import type { AuditEntry, InspectEntry, Vec3 } from '../types';
import { createRng } from './rng';
import { ROLLBACK_CHANGES } from './rollback';

const SYSTEM = 'System';
const row = (
  time: string,
  actor: string,
  action: string,
  target: string | null = null,
): Omit<AuditEntry, 'id'> => ({
  at: clock(time),
  actor,
  action,
  target,
});

const FIXED: Array<Omit<AuditEntry, 'id'>> = [
  row('19:15:06', PLAYERS.admin, 'Anmeldung am Web-Panel (2FA bestätigt)'),
  row('03:00:12', SYSTEM, 'Backup erstellt (1,84 GB)'),
  row('01:04:10', PLAYERS.admin, 'Verwarnung ausgesprochen', PLAYERS.suspect),
  row('01:02:48', PLAYERS.admin, 'Lockdown aufgehoben', `${PLAYERS.suspect}, ${CASE_IDS.lockdown}`),
  row('00:36:40', PLAYERS.admin, 'In den Verhörraum versetzt', PLAYERS.suspect),
  row('00:36:10', PLAYERS.admin, 'Lockdown ausgelöst', `${PLAYERS.suspect}, ${CASE_IDS.lockdown}`),
  row('00:36:07', PLAYERS.admin, 'In-Game-Bestätigung (Stufe 3)'),
  row('00:36:02', PLAYERS.admin, 'Sicherheits-PIN bestätigt (Stufe 2)'),
  row('00:21:14', PLAYERS.admin, 'Anmeldung am Web-Panel (2FA bestätigt)'),
];

const INVESTIGATOR = 'Nebelwolf';
const MODERATOR = 'Tannenzapfen';
/** Things that happen on an ordinary day; `{t}` is replaced by a player. */
const FILLER: Array<{ actor: string; action: string; target: string | null }> = [
  { actor: PLAYERS.admin, action: 'Anmeldung am Web-Panel (2FA bestätigt)', target: null },
  { actor: PLAYERS.admin, action: 'Inventar angesehen', target: '{t}' },
  { actor: PLAYERS.admin, action: 'Vanish eingeschaltet', target: null },
  { actor: PLAYERS.admin, action: 'Vanish ausgeschaltet', target: null },
  { actor: PLAYERS.admin, action: 'Einstellungen gespeichert', target: 'retention.chat-days' },
  { actor: INVESTIGATOR, action: 'Anmeldung am Web-Panel (2FA bestätigt)', target: null },
  { actor: INVESTIGATOR, action: 'DNA-Suche ausgeführt', target: '#DNA-60417' },
  { actor: INVESTIGATOR, action: 'Akte geöffnet', target: '2026-ITM-04410' },
  { actor: MODERATOR, action: 'Anmeldung am Web-Panel (2FA bestätigt)', target: null },
  { actor: MODERATOR, action: 'Chat-Intercept geöffnet', target: null },
  { actor: MODERATOR, action: 'Forenbeitrag verschoben', target: 'Marktplatz' },
];
const TARGETS = ['KupferKarl', 'LavaLisa', 'PixelPilz', 'Brotkrume', 'FelsFritz'];

function seeded(): Array<Omit<AuditEntry, 'id'>> {
  const rng = createRng(921);
  const rows: Array<Omit<AuditEntry, 'id'>> = [];
  for (let day = 1; day <= 3; day += 1) {
    const start = CASE_DAY_START - day * DAY_MS;
    // The nightly jobs of the schedule (PLAN 9.14).
    rows.push({
      at: start + (3 * 3600 + 12) * 1000,
      actor: SYSTEM,
      action: 'Backup erstellt (1,8 GB)',
      target: null,
    });
    rows.push({
      at: start + (4 * 3600 + 6) * 1000,
      actor: SYSTEM,
      action: 'Server neu gestartet (Zeitplan)',
      target: null,
    });
    const count = rng.int(2, 4);
    for (let i = 0; i < count; i += 1) {
      const pick = rng.pick(FILLER);
      rows.push({
        at: start + rng.int(9 * 3600, 23 * 3600) * 1000,
        actor: pick.actor,
        action: pick.action,
        target: pick.target === '{t}' ? rng.pick(TARGETS) : pick.target,
      });
    }
  }
  return rows;
}

export const AUDIT_ROWS: readonly AuditEntry[] = [...FIXED, ...seeded()]
  .sort((a, b) => b.at - a.at)
  .map((entry, i) => ({ ...entry, id: `audit-${i}` }));

const CHEST: Vec3 = [122, 64, -40];
const CHEST_HISTORY: InspectEntry[] = [
  {
    at: clock('00:28:10.502'),
    player: PLAYERS.owner,
    action: 'legt ein Item in Truhen-Slot 12',
    before: 'leer',
    after: 'Eisenschaufel',
  },
  {
    at: clock('00:30:12.337'),
    player: PLAYERS.suspect,
    action: 'entnimmt Truhen-Slot 12',
    before: 'Eisenschaufel',
    after: 'leer',
  },
];

/** The history of one block. Blocks without entries give an empty list. */
export function inspectBlock(position: Vec3): InspectEntry[] {
  const same = (p: Vec3): boolean => p[0] === position[0] && p[1] === position[1] && p[2] === position[2];
  if (same(CHEST)) return CHEST_HISTORY;
  return ROLLBACK_CHANGES.filter((change) => same(change.position)).map((change) => ({
    at: change.at,
    player: change.source,
    action: `${change.block}: Zustand geändert`,
    before: change.before,
    after: change.after,
  }));
}
