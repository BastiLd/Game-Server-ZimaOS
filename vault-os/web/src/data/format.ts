// Number and coordinate formats (PLAN 9.24): decimals in texts with a comma,
// coordinates and time stamps with a dot as in the game.
import type { Vec3 } from './types';

/** "19,9" */
export const fmtDecimal = (value: number, digits = 1): string => value.toFixed(digits).replace('.', ',');

/** "152.14, 12.00, -11.88" (decimals) or "122, 64, -40" (block position). */
export function fmtCoords(pos: Vec3, digits = 0): string {
  return pos.map((v) => (digits > 0 ? v.toFixed(digits) : String(Math.round(v)))).join(', ');
}

/** Keeps the precision the record was written with: 152.14 stays 152.14, 122 stays 122. */
export function fmtCoordsAuto(pos: Vec3): string {
  const digits = Math.max(
    ...pos.map((v) => (Number.isInteger(v) ? 0 : (String(v).split('.')[1] ?? '').length)),
  );
  return fmtCoords(pos, digits === 0 ? 0 : Math.max(1, digits));
}

/** Euclidean distance in blocks. */
export const distance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** (Opus 5.5) File sizes in the style of the shell: "3,3 KB", "1,84 MB". */
export function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Bytes`;
  if (bytes < 1024 * 1024) return `${fmtDecimal(bytes / 1024)} KB`;
  return `${fmtDecimal(bytes / (1024 * 1024), 2)} MB`;
}
