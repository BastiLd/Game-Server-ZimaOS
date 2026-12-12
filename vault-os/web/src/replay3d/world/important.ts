// (Opus 5.5) Round after stage 10, part C: the "important" chunk columns of a case. Columns
// with events (block changes, containers, item events), with positions of the figures in the
// time window, and the middle of the witness radius. selectColumns adds a margin of one.
import type { ReplayData, Vec3 } from '@/data/types';
import type { ReplayWindow } from '../choreo/window';
import { CHUNK } from './layout';

const column = (p: Vec3): [number, number] => [Math.floor(p[0] / CHUNK), Math.floor(p[2] / CHUNK)];

export function importantColumns(
  data: ReplayData,
  window: Pick<ReplayWindow, 'from' | 'to'>,
): [number, number][] {
  const seen = new Map<string, [number, number]>();
  const add = (p: Vec3 | null | undefined): void => {
    if (!p) return;
    const c = column(p);
    seen.set(`${c[0]},${c[1]}`, c);
  };
  for (const event of data.events) add(event.position);
  for (const figure of data.figures) {
    if (!figure.inScene) continue;
    const points = figure.waypoints;
    points.forEach((point, i) => {
      const next = points[i + 1];
      // A waypoint counts when the figure is there inside the window (or walks through it).
      const inside = point.t <= window.to && (next ? next.t >= window.from : point.t >= window.from);
      if (inside) add(point.position);
    });
  }
  for (const fixed of data.radarFixed) add(fixed.position);
  return [...seen.values()];
}
