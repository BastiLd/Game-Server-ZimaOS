// Time window of a replay (PLAN 11.1). (Opus 5.5) `openReplay` hands over epoch
// milliseconds; inside the replay everything counts from 00:00 of the case day.
import { dayMs } from '@/data/time';
import type { ReplayData } from '@/data/types';

export interface ReplayWindow {
  from: number;
  to: number;
  /** Playhead at the start. */
  at: number;
  /** No overlap with the data: the window shows "Keine Daten". */
  empty: boolean;
  /** The requested window before it was cut, for the empty card. */
  requested: [number, number];
}

export interface WindowParams {
  from?: string;
  to?: string;
  at?: string;
}

const time = (value: string | undefined): number | null => {
  if (value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  // Epoch values come from openReplay, small values are replay times already.
  return n > 86_400_000 ? dayMs(n) : n;
};

export function resolveWindow(data: ReplayData, params: WindowParams): ReplayWindow {
  const from = time(params.from) ?? data.from;
  const to = time(params.to) ?? data.to;
  const cutFrom = Math.max(from, data.dataFrom);
  const cutTo = Math.min(to, data.dataTo);
  const empty = cutTo <= cutFrom || from > data.dataTo || to < data.dataFrom;
  const at = time(params.at);
  return {
    from: empty ? from : cutFrom,
    to: empty ? to : cutTo,
    at: empty ? from : Math.max(cutFrom, Math.min(cutTo, at ?? cutFrom)),
    empty,
    requested: [from, to],
  };
}
