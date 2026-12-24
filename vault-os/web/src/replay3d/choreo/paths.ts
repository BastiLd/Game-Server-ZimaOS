// Walkable paths between the waypoints (PLAN 11.5, rule 3). (Opus 5.5) Polylines on the
// ground: straight on the surface with a bend through the hut door and the frame of the
// mine, along the spiral (radius 4 around X 141, Z -18) and through the tunnel. The y of a
// point is only a hint; the generator puts the feet on the floor of the world.
import { PLAYERS } from '@/config/brand';
import { RAMP, RAMP_ANGLE, rampFeet, rampPoint } from '../world/layout';

/** x, y hint, z. */
export type PathPoint = [number, number, number];

const flat = (y: number, points: [number, number][]): PathPoint[] => points.map(([x, z]) => [x, y, z]);

/** The spiral from the entrance down to the tunnel, one point every 0.05 rad. */
export function spiral(): PathPoint[] {
  const out: PathPoint[] = [];
  const steps = Math.ceil(RAMP_ANGLE / 0.05);
  for (let i = 0; i <= steps; i += 1) {
    const angle = (RAMP_ANGLE * i) / steps;
    const [x, z] = rampPoint(angle);
    out.push([x, rampFeet(angle), z]);
  }
  // Exact end points of the waypoints of PLAN 5.
  out[0] = [RAMP.cx, RAMP.top, RAMP.cz - RAMP.radius];
  out[out.length - 1] = [RAMP.cx, RAMP.bottom, RAMP.cz + RAMP.radius];
  return out;
}

/** Routes by figure and the time (replay ms) of the waypoint they start at. */
type RouteTable = Record<string, (from: PathPoint, to: PathPoint) => PathPoint[]>;

const viaGate = (from: PathPoint, to: PathPoint, before: [number, number][]): PathPoint[] => [
  from,
  ...flat(63, [...before, [140.6, -24.6]]),
  to,
];

/** Keys are `${name}@${clock}` with the clock of the waypoint the stretch starts at. */
const ROUTES: RouteTable = {
  [`${PLAYERS.suspect}@00:30:12.337`]: (from, to) => [
    from,
    ...flat(64, [
      [122.5, -37.5],
      // (Opus 5.6) One step out of the door before the bend, clear of its post.
      [122.5, -34.6],
      [124.5, -33.6],
    ]),
    to,
  ],
  [`${PLAYERS.suspect}@00:31:00.000`]: (from, to) => viaGate(from, to, []),
  [`${PLAYERS.suspect}@00:31:20.000`]: () => spiral(),
  [`${PLAYERS.accomplice}@00:30:00.000`]: (from, to) => viaGate(from, to, [[148.5, -24.5]]),
  [`${PLAYERS.accomplice}@00:30:41.000`]: (_from, to) => [
    ...spiral(),
    ...flat(12, [
      [142, -13.5],
      [149.5, -13.5],
      [155, -12.5],
    ]),
    to,
  ],
  [`${PLAYERS.accomplice}@00:31:40.000`]: (from, to) => [from, [155, 12, -11], to],
};

export function routeFor(name: string, clockText: string, from: PathPoint, to: PathPoint): PathPoint[] {
  const route = ROUTES[`${name}@${clockText}`];
  return route ? route(from, to) : [from, to];
}

/** Horizontal length of a polyline (heights do not count, like speeds in the game). */
export function pathLength(points: readonly PathPoint[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as PathPoint;
    const b = points[i] as PathPoint;
    length += Math.hypot(b[0] - a[0], b[2] - a[2]);
  }
  return length;
}

/** Point and direction at a horizontal distance along a polyline. */
export function pointAlong(
  points: readonly PathPoint[],
  distance: number,
): { point: PathPoint; dir: [number, number] } {
  let left = Math.max(0, distance);
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as PathPoint;
    const b = points[i] as PathPoint;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len === 0) continue;
    const dir: [number, number] = [(b[0] - a[0]) / len, (b[2] - a[2]) / len];
    if (left <= len || i === points.length - 1) {
      const f = Math.min(1, left / len);
      return {
        point: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f],
        dir,
      };
    }
    left -= len;
  }
  const last = points[points.length - 1] as PathPoint;
  return { point: [...last], dir: [0, 1] };
}
