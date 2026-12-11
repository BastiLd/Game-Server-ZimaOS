// Places and measures of the replay world (PLAN 11.3). (Opus 5.5) The corner points of
// PLAN 5 are binding; everything else here is a free design that keeps them.
import type { Vec3 } from '@/data/types';

/** The section: X 104 to 172, Y -12 to 76, Z -64 to 4 (upper bounds exclusive). */
export const BOUNDS = { x0: 104, x1: 172, y0: -12, y1: 76, z0: -64, z1: 4 } as const;
export const SIZE = { x: 68, y: 88, z: 68 } as const;
export const CHUNK = 16;

/** Top block of the plain; feet stand one higher. */
export const SURFACE = 63;

export const HUT = { x0: 118, x1: 126, z0: -44, z1: -36, floor: 63, wallTop: 67, roof: 68 } as const;
export const CHEST: Vec3 = [122, 64, -40];
export const BENCH: Vec3 = [120, 64, -40];
export const MINE: Vec3 = [141, 63, -22];

/** Spiral ramp: axis X 141, Z -18, walking radius 4, 2.5 turns from Y 63 down to Y 12. */
export const RAMP = {
  cx: 141,
  cz: -18,
  radius: 4,
  inner: 2.5,
  outer: 5.5,
  top: 63,
  bottom: 12,
  steps: 51,
  turns: 2.5,
  /** Flat landing at every quarter turn, in radians. */
  landing: 0.3,
  headroom: 4,
} as const;
export const RAMP_ANGLE = RAMP.turns * 2 * Math.PI;

export const TUNNEL = { x0: 141, x1: 149, z0: -14, z1: -12, y0: 12, y1: 14 } as const;
export const DOOR = { x: 144, z: -14, y0: 12, y1: 13, pistonZ: -15 } as const;
export const TRIPWIRE = { x: 147, y: 12, z0: -14, z1: -12 } as const;
export const CHAMBER = { x0: 150, x1: 155, z0: -14, z1: -9, y0: 12, y1: 15, floor: 11 } as const;
export const LAVA = { x0: 153, x1: 154, z0: -10, z1: -9, y: 11 } as const;
export const NICHE = { x0: 145, x1: 147, y0: -8, y1: -6, z0: -16, z1: -15 } as const;
export const SHAFT = { x: 146, z: -15, y0: -5, y1: 11 } as const;
export const LEVER: Vec3 = [146, -7, -17];
export const LAMP: Vec3 = [146, -6, -17];

/** Signal path of the trap (PLAN 11.5), block centres. */
export const SIGNAL_LEVER_TO_DOOR: Vec3[] = [
  [146.5, -6.5, -16.5],
  [146.5, -6.5, -14.5],
  [146.5, 12.5, -14.5],
  [144.5, 12.5, -14.5],
  [144.5, 12.5, -13.9],
];
export const SIGNAL_WIRE_TO_LAMP: Vec3[] = [
  [147.5, 12.1, -13.5],
  [146.5, 12.5, -14.5],
  [146.5, -5.5, -14.5],
  [146.5, -5.5, -16.5],
];

/** Dirt path from the hut door to the mine (PLAN 11.3), as x/z points. */
export const PATH: [number, number][] = [
  [122.5, -35.2],
  [124.5, -33.6],
  [131.5, -31.0],
  [136.0, -26.0],
  [140.6, -24.6],
  [141.0, -22.0],
];
/** Posts of the wooden frame at the mine entrance. */
export const FRAME = { z: -24, x0: 139, x1: 142, top: 66 } as const;

/** Descent of the ramp in steps (0 to 51) at an angle along the spiral. */
export function rampSteps(angle: number): number {
  const a = Math.max(0, Math.min(RAMP_ANGLE, angle));
  let flat = 0;
  const quarter = Math.PI / 2;
  for (let k = 1; k < RAMP.turns * 4; k += 1) {
    const start = k * quarter - RAMP.landing / 2;
    flat += Math.max(0, Math.min(RAMP.landing, a - start));
  }
  const landings = (RAMP.turns * 4 - 1) * RAMP.landing;
  const d = (RAMP.steps * (a - flat)) / (RAMP_ANGLE - landings);
  // The first and the last block of the way stay on the top and the bottom level.
  return Math.min(RAMP.steps, Math.max(0, Math.floor((d * (RAMP.steps + 1)) / RAMP.steps)));
}

/** Feet height on the ramp at an angle (an integer: the top of a step). */
export const rampFeet = (angle: number): number => RAMP.top - rampSteps(angle);

/** Point on the walking line of the ramp (angle 0 at the entrance, north of the axis). */
export function rampPoint(angle: number, radius: number = RAMP.radius): [number, number] {
  return [RAMP.cx + radius * Math.sin(angle), RAMP.cz - radius * Math.cos(angle)];
}

/** Angle of a point around the ramp axis in [0, 2π). */
export function rampAngle(x: number, z: number): number {
  const a = Math.atan2(x - RAMP.cx, -(z - RAMP.cz));
  return a < 0 ? a + 2 * Math.PI : a;
}

/** Torches in the world: flame position and the direction the wall faces. */
export interface TorchSpot {
  position: Vec3;
  /** Normal of the wall it hangs on (x, z); [0, 0] stands on the ground. */
  facing: [number, number];
}
