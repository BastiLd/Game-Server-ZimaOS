// What a camera takes from a figure (PLAN 11.6). (Opus 5.6) The samples of the choreography
// are 250 ms apart and joined by straight lines: at a corner the head turns 176° within one
// of them, on the ramp the feet drop a whole block. A figure may do that, a camera may not.
// The way of a figure is known beforehand, so every value here is an average over the moment
// before and after, and the camera turns into a corner instead of reacting to it.
import type { Vec3 } from '@/data/types';
import { EYE, keepOff, poseAt, type Sample, yawOf } from '../choreo/generate';
import type { World } from '../world/generate';
import { normYaw, soft } from './math';

const STEP_MS = 50;

/** Average of a value of the pose, `span` ms before and after. */
function around(
  samples: readonly Sample[],
  t: number,
  span: number,
  read: (pose: Sample) => number,
  angle = false,
): number {
  const n = Math.round(span / STEP_MS);
  const middle = angle ? read(poseAt(samples, t)) : 0;
  let sum = 0;
  let weights = 0;
  // Angles add up from the middle outwards, so that a turn of 176° goes one way only.
  for (const side of [-1, 1]) {
    let last = middle;
    for (let i = side === 1 ? 0 : 1; i < n; i += 1) {
      const value = read(poseAt(samples, t + side * i * STEP_MS));
      last = angle ? last + normYaw(value - last) : value;
      const weight = soft(i / n);
      sum += last * weight;
      weights += weight;
    }
  }
  return sum / weights;
}

/** How much a figure walks: 0 standing, 1 walking; eases in and out of the head bob. */
export const pacing = (samples: readonly Sample[], t: number): number =>
  Math.min(1, around(samples, t, 400, (p) => (p.gait === 'frozen' ? 0 : p.speed)) / 1.2);

/** Yaw of the body: it turns around the same time as the feet, never with the looking around. */
export const bodyYaw = (samples: readonly Sample[], t: number): number =>
  normYaw(around(samples, t, 400, (p) => p.body, true));

/**
 * Average of a point over `span` ms before and after. The moments lie on a fixed grid and only
 * their weights slide along, so that a point that jumps (an item from the chest into the hand,
 * the free side of a door post) is still passed softly.
 */
export function middle(t: number, span: number, read: (t: number) => Vec3): Vec3 {
  const first = Math.floor((t - span) / STEP_MS) + 1;
  let [x, y, z, weights] = [0, 0, 0, 0];
  for (let at = first * STEP_MS; at < t + span; at += STEP_MS) {
    const p = read(at);
    const weight = soft((at - t) / span);
    x += p[0] * weight;
    y += p[1] * weight;
    z += p[2] * weight;
    weights += weight;
  }
  return [x / weights, y / weights, z / weights];
}

/** Moves a point off the walls, the floor and the ceiling; a point inside a block stays there. */
export function inTheOpen(world: World, point: Vec3, radius: number): Vec3 {
  if (world.solid(point[0], point[1], point[2])) return point;
  let y = point[1];
  const [x, z] = keepOff(world, point[0], point[2], y, radius);
  if (world.solid(x, y + 0.25, z)) y = Math.floor(y + 0.25) - 0.25;
  else if (world.solid(x, y - 0.25, z)) y = Math.floor(y - 0.25) + 1.25;
  return [x, y, z];
}

/** Remembers what was read at a moment: the averages below ask for the same ones many times. */
function once<T>(read: (t: number) => T): (t: number) => T {
  const seen = new Map<number, T>();
  return (t) => {
    let value = seen.get(t);
    if (value === undefined) {
      value = read(t);
      seen.set(t, value);
    }
    return value;
  };
}

/**
 * Point above the feet. Every moment of the way is moved off the walls before the average and
 * not only the average itself: around the post of a door or down a ledge the free side changes
 * from one step to the next.
 */
function above(world: World, samples: readonly Sample[], t: number, height: number, radius: number): Vec3 {
  const feet = once((at): Vec3 => [0, poseAt(samples, at).y, 0]);
  const beside = once((at): Vec3 => {
    const p = poseAt(samples, at);
    const [x, z] = keepOff(world, p.vx, p.vz, p.y + height, radius);
    return [x, 0, z];
  });
  return middle(t, 200, (at) => {
    const [x, , z] = middle(at, 400, beside);
    // The steps of the ramp vanish in one and a half seconds.
    const [, y] = middle(at, 750, feet);
    return inTheOpen(world, [x, y + height, z], radius);
  });
}

export interface Eyes {
  position: Vec3;
  yaw: number;
  pitch: number;
  /** 0 upright, 1 sneaking. */
  crouch: number;
}

const crouching = (samples: readonly Sample[], t: number): number =>
  around(samples, t, 300, (p) => (p.gait === 'sneak' ? 1 : 0));

/** Eyes of the figure (POV camera). */
export function eyes(world: World, samples: readonly Sample[], t: number): Eyes {
  const crouch = crouching(samples, t);
  return {
    position: above(world, samples, t, EYE.stand + (EYE.sneak - EYE.stand) * crouch, 0.28),
    yaw: normYaw(around(samples, t, 700, (p) => p.yaw, true)),
    pitch: around(samples, t, 500, (p) => p.pitch),
    crouch,
  };
}

/** The camera on the chest (bodycam): the direction of the body, not of the head. */
export function chest(world: World, samples: readonly Sample[], t: number): Eyes {
  const crouch = crouching(samples, t);
  return {
    position: above(world, samples, t, 1.15 - 0.2 * crouch, 0.3),
    yaw: normYaw(around(samples, t, 800, (p) => p.body, true)),
    pitch: around(samples, t, 500, (p) => p.pitch),
    crouch,
  };
}

/** The point the drone and the marker camera look at. */
export const focusOn = (world: World, samples: readonly Sample[], t: number, height: number): Vec3 =>
  above(world, samples, t, height, 0.3);

/** Point of the way (feet) after a number of walked blocks. */
function placeAt(samples: readonly Sample[], walked: number): Vec3 {
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((samples[mid] as Sample).walked <= walked) lo = mid;
    else hi = mid;
  }
  const a = samples[lo] as Sample;
  const b = samples[hi] as Sample;
  const f = b.walked > a.walked ? Math.max(0, Math.min(1, (walked - a.walked) / (b.walked - a.walked))) : 0;
  return [a.vx + (b.vx - a.vx) * f, a.y + (b.y - a.y) * f, a.vz + (b.vz - a.vz) * f];
}

/**
 * Where the figure will be some blocks further on (negative: where it was). Its own way is
 * always free, also where a straight line from the figure ends in the wall: that is how a
 * camera gets through a door.
 */
export function alongWay(
  world: World,
  samples: readonly Sample[],
  t: number,
  blocks: number,
  height: number,
): Vec3 {
  const { walked } = poseAt(samples, t);
  const total = (samples[samples.length - 1] as Sample).walked;
  let [x, y, z, weights] = [0, 0, 0, 0];
  for (let i = -5; i <= 5; i += 1) {
    const p = placeAt(samples, Math.max(0, Math.min(total, walked + blocks + i * 0.15)));
    const weight = soft(i / 6);
    x += p[0] * weight;
    y += p[1] * weight;
    z += p[2] * weight;
    weights += weight;
  }
  return inTheOpen(world, [x / weights, y / weights + height, z / weights], 0.3);
}

/**
 * Direction the figure walks in, taken from the way (two blocks around the place), not from
 * the time: a figure that stands keeps the direction it came from, and one that has not
 * walked yet has the direction it will leave in. Without any way it is the body.
 */
export function heading(samples: readonly Sample[], t: number): number {
  const pose = poseAt(samples, t);
  const total = (samples[samples.length - 1] as Sample).walked;
  if (total < 0.5) return bodyYaw(samples, t);
  for (const [back, ahead] of [
    [1.4, 0.6],
    [0.3, 0.3],
  ] as const) {
    const from = Math.max(0, Math.min(pose.walked - back, total - 1));
    const [ax, , az] = placeAt(samples, from);
    const [bx, , bz] = placeAt(samples, Math.max(from + 1, Math.min(total, pose.walked + ahead)));
    if (Math.hypot(bx - ax, bz - az) > 0.45) return yawOf(bx - ax, bz - az);
  }
  return bodyYaw(samples, t);
}
