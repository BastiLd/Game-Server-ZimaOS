// Replay times (PLAN 11): milliseconds since 00:00 of the case day, shown as hh:mm:ss.mmm.
// (Opus 5.5)

const pad = (value: number, size = 2): string => String(value).padStart(size, '0');

/** `00:33:40.412` */
export function clockText(t: number, withMs = true): string {
  const total = Math.max(0, Math.round(t));
  const ms = total % 1000;
  const s = Math.floor(total / 1000) % 60;
  const m = Math.floor(total / 60000) % 60;
  const h = Math.floor(total / 3600000);
  return withMs ? `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** `00:33:40.412` back to replay time; null for anything else. */
export function parseClock(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(text.trim());
  if (!match) return null;
  const [, h, m, s, ms] = match;
  return ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number((ms ?? '0').padEnd(3, '0'));
}

/** Length as mm:ss (08:45). */
export function durationText(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** File name part hh-mm-ss-mmm of the screenshots (PLAN 11.10). */
export const fileTime = (t: number): string => clockText(t).replace(/[:.]/g, '-');
