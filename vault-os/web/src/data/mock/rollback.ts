// Mock data of ROLLBACK.exe (PLAN 9.18): the six block changes of the trap.
import { PLAYERS } from '@/config/brand';
import { clock } from '../time';
import type { RollbackChange, RollbackPreview, RollbackQuery, Vec3 } from '../types';

const REDSTONE = 'Redstone';
const change = (
  time: string,
  block: string,
  blockKind: RollbackChange['blockKind'],
  position: Vec3,
  before: string,
  after: string,
  source: string,
): RollbackChange => ({
  id: `rb-${time}`,
  at: clock(time),
  block,
  blockKind,
  position,
  before,
  after,
  source,
  action: 'state',
});

export const ROLLBACK_CHANGES: readonly RollbackChange[] = [
  change('00:33:11.300', 'Stolperdraht', 'wire', [147, 12, -14], 'ruhend', 'ausgelöst', PLAYERS.suspect),
  change('00:33:11.350', 'Redstone-Leitung', 'dust', [146, 2, -15], 'aus', 'an', REDSTONE),
  change('00:33:12.100', 'Redstone-Lampe', 'lamp', [146, -6, -17], 'aus', 'an', REDSTONE),
  change('00:33:14.200', 'Hebel', 'lever', [146, -7, -17], 'aus', 'an', PLAYERS.listener),
  change('00:33:14.250', 'Redstone-Leitung', 'dust', [146, -7, -16], 'aus', 'an', REDSTONE),
  change(
    '00:33:15.904',
    'Kolben (Kolbentür)',
    'piston',
    [144, 12, -14],
    'eingefahren',
    'ausgefahren',
    REDSTONE,
  ),
];

const within = (value: number, a: number, b: number): boolean =>
  value >= Math.min(a, b) && value <= Math.max(a, b);

export function previewRollback(query: RollbackQuery): RollbackPreview {
  const changes = ROLLBACK_CHANGES.filter(
    (row) =>
      row.at >= query.from &&
      row.at <= query.to &&
      within(row.position[0], query.min[0], query.max[0]) &&
      within(row.position[1], query.min[1], query.max[1]) &&
      within(row.position[2], query.min[2], query.max[2]) &&
      query.actions.includes(row.action) &&
      (query.players === null || query.players.includes(row.source)),
  );
  const chunks = new Set(
    changes.map((row) => `${Math.floor(row.position[0] / 16)}:${Math.floor(row.position[2] / 16)}`),
  );
  return { changes: [...changes], chunks: chunks.size };
}
