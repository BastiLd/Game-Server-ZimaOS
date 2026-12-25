// The mock clock (PLAN 9, "Gemeinsame Mock-Basis"): mock-now is Monday, 07.12.2026,
// 19:20:00. It starts when the desktop first appears and then runs in real time.
// Every live-looking display uses this clock, never the real time. (Opus 5.6) On a real server
// all of them show the time of that server.
import { useEffect, useState } from 'react';
import { LIVE } from '@/config/live';
import { getProvider } from '@/data/current';
import { de } from '@/i18n/de';

const BASE = new Date(2026, 11, 7, 19, 20, 0, 0).getTime();
let startedAt: number | null = null;

export function startMockClock(): void {
  if (startedAt === null) startedAt = performance.now();
}

/** Milliseconds since mock-now started (0 before the desktop was shown). */
export const mockElapsed = (): number => (startedAt === null ? 0 : performance.now() - startedAt);

export const mockNow = (): Date => new Date(LIVE ? getProvider().now() : BASE + mockElapsed());

const pad = (n: number): string => String(n).padStart(2, '0');
export const formatTime = (d: Date, withSeconds = false): string =>
  `${pad(d.getHours())}:${pad(d.getMinutes())}${withSeconds ? `:${pad(d.getSeconds())}` : ''}`;
export const formatDate = (d: Date): string =>
  `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
export const formatLongDate = (d: Date): string => `${de.os.weekdays[d.getDay()] ?? ''}, ${formatDate(d)}`;

/** Re-renders the caller every `intervalMs` with the current mock time. */
export function useMockNow(intervalMs = 1000): Date {
  const [now, setNow] = useState<Date>(() => new Date(BASE));
  useEffect(() => {
    const tick = () => setNow(mockNow());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}

/** Mock-now as epoch milliseconds, running: the time base of all live data (console, graphs, alarms). */
export const liveNow = (): number => getProvider().now() + (LIVE ? 0 : mockElapsed());

/** Re-renders the caller every `intervalMs` with the running mock time in epoch milliseconds. */
export function useLiveNow(intervalMs = 1000): number {
  const now = useMockNow(intervalMs).getTime();
  return LIVE ? now : now - BASE + getProvider().now();
}
