// Time helpers. Every timestamp of the data layer is epoch milliseconds (UTC), like the
// `_at` columns of the planned database (PLAN 13.5). The interface shows Europe/Vienna;
// the prototype uses the fixed winter offset so that every viewer sees the same times.
import { CASE_DATE } from '@/config/brand';
import { LIVE } from '@/config/live';

export const VIENNA_OFFSET_MS = 60 * 60 * 1000;
/** (Opus 5.6) Offset of the clock on the wall: fixed in the preview, on a real server that of the reader. */
const offsetAt = (epoch: number): number =>
  LIVE ? -new Date(epoch).getTimezoneOffset() * 60_000 : VIENNA_OFFSET_MS;
const [YEAR = 2026, MONTH = 12, DAY = 7] = CASE_DATE.split('-').map(Number);

/** 07.12.2026 00:00:00.000 in Vienna as epoch milliseconds. */
export const CASE_DAY_START = Date.UTC(YEAR, MONTH - 1, DAY) - VIENNA_OFFSET_MS;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** Epoch ms of a clock time on the case day; `ms` may carry fractions like 12.337 seconds. */
export const at = (h: number, m: number, s = 0, ms = 0): number =>
  CASE_DAY_START + ((h * 60 + m) * 60 + s) * 1000 + ms;

/** Epoch ms from "hh:mm:ss" or "hh:mm:ss.mmm" on the case day. */
export function clock(text: string): number {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(text.trim());
  if (!match) throw new Error(`not a clock time: ${text}`);
  const [, h = '0', m = '0', s = '0', frac = '0'] = match;
  return at(Number(h), Number(m), Number(s), Number(frac.padEnd(3, '0')));
}

/** Milliseconds since midnight (on the wall) of the day the timestamp lies in. */
export const dayMs = (epoch: number): number => (((epoch + offsetAt(epoch)) % DAY_MS) + DAY_MS) % DAY_MS;

const pad = (n: number, width = 2): string => String(Math.floor(n)).padStart(width, '0');

/** "00:33:40" or, with milliseconds, "00:33:40.412" (PLAN 9.24: time stamps with a dot). */
export function fmtClock(epoch: number, withMs = false): string {
  const ms = dayMs(epoch);
  const base = `${pad(ms / 3600000)}:${pad((ms / 60000) % 60)}:${pad((ms / 1000) % 60)}`;
  return withMs ? `${base}.${pad(ms % 1000, 3)}` : base;
}

/** "00:33" */
export const fmtClockShort = (epoch: number): string => fmtClock(epoch).slice(0, 5);

/** "07.12.2026" */
export function fmtDate(epoch: number): string {
  const d = new Date(epoch + offsetAt(epoch));
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

export const fmtDateTime = (epoch: number): string => `${fmtDate(epoch)} ${fmtClock(epoch)}`;

/** Seconds since midnight for the TimeField component, and back. */
export const toDaySeconds = (epoch: number): number => Math.floor(dayMs(epoch) / 1000);
export const fromDaySeconds = (seconds: number, dayStart: number = CASE_DAY_START): number =>
  dayStart + seconds * 1000;

/**
 * Reads an optional clock field: empty gives null, a valid "hh:mm" or "hh:mm:ss" the
 * epoch ms on `dayStart`, anything else undefined (the field is marked invalid).
 */
export function tryClock(text: string, dayStart: number = CASE_DAY_START): number | null | undefined {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return undefined;
  const [h, m, s] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (h > 23 || m > 59 || s > 59) return undefined;
  return dayStart + ((h * 60 + m) * 60 + s) * 1000;
}

/** End of the second or minute a clock text names, so that "bis 00:33" includes 00:33:59. */
export const clockSpan = (text: string): number => (/^\d{1,2}:\d{2}$/.test(text.trim()) ? 59999 : 999);

/** "TT.MM.JJJJ" to the start of that day, or undefined. */
export function tryDate(text: string): number | undefined {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim());
  if (!match) return undefined;
  const [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utc = Date.UTC(y, m - 1, d);
  const check = new Date(utc);
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return undefined;
  return utc - offsetAt(utc - offsetAt(utc));
}

/** "1 h 24 min" or "2 min 08 s" */
export function fmtDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} h ${pad(m)} min`;
  if (m > 0) return `${m} min ${pad(s)} s`;
  return `${s} s`;
}
