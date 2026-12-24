// The choreography (PLAN 11.5): one sample per figure every 250 ms (config
// `replay.sample-interval-ms`), built from the waypoints. (Opus 5.5) Besides the regular
// grid there is a sample at every waypoint and event time, so that a figure stands exactly
// on its waypoint at the given time (rule 2) and the display, which interpolates linearly
// between samples, never misses a stop.
import type { ReplayActionKind, ReplayData, ReplayFigure, ReplayWaypoint, Vec3 } from '@/data/types';
import type { World } from '../world/generate';
import { type PathPoint, pathLength, pointAlong, routeFor } from './paths';
import { clockText } from './time';

export type Gait = 'stand' | 'walk' | 'sneak' | 'sprint' | 'frozen';
export type ActionKind = ReplayActionKind | 'none';

export const GAIT_SPEED: Record<'walk' | 'sneak' | 'sprint', number> = { walk: 4.3, sneak: 1.3, sprint: 5.6 };
export const EYE = { stand: 1.62, sneak: 1.27 } as const;

export interface Sample {
  t: number;
  x: number;
  y: number;
  z: number;
  /** Minecraft yaw in degrees: 0 south, 90 west, 180 north, -90 east. */
  yaw: number;
  /** Positive looks down. */
  pitch: number;
  gait: Gait;
  action: ActionKind;
  /** Horizontal speed in blocks per second (the leg swing follows it). */
  speed: number;
  inScene: boolean;
  /** (Opus 5.6) Yaw of the body: like `yaw`, but only the head looks around. */
  body: number;
  /** (Opus 5.6) Blocks walked so far on the ground plan: the phase of legs, arms and head bob. */
  walked: number;
  /**
   * (Opus 5.6) Where the figure is drawn. A waypoint may lie exactly on the border of a block;
   * a body is 0.6 wide, so there it would stand half inside the wall, and its eyes with it.
   */
  vx: number;
  vz: number;
}

export interface Action {
  kind: ReplayActionKind;
  t: number;
  duration: number;
  /** Repeats every `period` ms while it lasts (the building loop of SpielerA). */
  period?: number;
}

export interface Track {
  figure: ReplayFigure;
  samples: Sample[];
  actions: Action[];
  /** Time the figure leaves the scene, if it does. */
  leavesAt: number | null;
  frozen: [number, number] | null;
}

type Look =
  | { kind: 'path' }
  | { kind: 'fixed'; yaw: number; pitch: number }
  | { kind: 'point'; at: Vec3 }
  | { kind: 'figure'; name: string };

interface Phase {
  from: number;
  to: number;
  gait: Gait;
  look: Look;
  around: boolean;
  /** Hold: one point. Move: a polyline walked at constant speed. */
  points: PathPoint[];
  length: number;
}

const DURATION: Record<ReplayActionKind, number> = {
  open: 500,
  swing: 300,
  lever: 300,
  throw: 400,
  pickup: 350,
  build: 300,
  teleport: 600,
};

export const yawOf = (dx: number, dz: number): number => (Math.atan2(-dx, dz) * 180) / Math.PI;

/**
 * (Opus 5.6) "schaut sich um": a look to one side, a pause, a look to the other side, a pause.
 * PLAN 11.5 has the head swing ±70° in 3 s; seen through the eyes of the figure (POV, the
 * cue at 00:32:40 lasts 31 s) that is a swing nobody can watch.
 */
const LOOK_AROUND: readonly [ms: number, side: number][] = [
  [0, 0],
  [1200, 1],
  [3000, 1],
  [5400, -1],
  [7200, -1],
  [8400, 0],
];
/** Degrees to a side with room, and to one with a wall right beside the head. */
const GLANCE = { most: 55, least: 10, room: 1.2 } as const;

/** How far the head turns to a side: a figure at the wall does not stare at it. */
function glance(world: World, x: number, y: number, z: number, yaw: number, side: number): number {
  for (let angle: number = GLANCE.most; angle > GLANCE.least; angle -= 5) {
    const rad = ((yaw + side * angle) * Math.PI) / 180;
    let free = true;
    for (let d = 0.1; d <= GLANCE.room && free; d += 0.1)
      free = !world.solid(x - Math.sin(rad) * d, y, z + Math.cos(rad) * d);
    if (free) return angle;
  }
  return GLANCE.least;
}

function lookAround(ms: number, reach: (side: number) => number): number {
  const period = (LOOK_AROUND[LOOK_AROUND.length - 1] as [number, number])[0];
  const t = ((ms % period) + period) % period;
  for (let i = 1; i < LOOK_AROUND.length; i += 1) {
    const [t0, a] = LOOK_AROUND[i - 1] as [number, number];
    const [t1, b] = LOOK_AROUND[i] as [number, number];
    if (t > t1) continue;
    const f = (t - t0) / (t1 - t0);
    const side = a + (b - a) * f * f * (3 - 2 * f);
    return side * reach(Math.sign(side));
  }
  return 0;
}

/** Half the width of a figure. */
const BODY_RADIUS = 0.3;

/**
 * (Opus 5.6) Moves a point on the ground plan so far that a circle around it touches no solid
 * block in the layer `y` (the head height of a figure, so that a step does not push it).
 */
export function keepOff(world: World, x: number, z: number, y: number, radius: number): [number, number] {
  const by = Math.floor(y);
  let px = x;
  let pz = z;
  for (let round = 0; round < 4; round += 1) {
    let moved = false;
    for (let bz = Math.floor(pz) - 1; bz <= Math.floor(pz) + 1; bz += 1) {
      for (let bx = Math.floor(px) - 1; bx <= Math.floor(px) + 1; bx += 1) {
        if (!world.solid(bx, by, bz)) continue;
        const dx = px - Math.max(bx, Math.min(bx + 1, px));
        const dz = pz - Math.max(bz, Math.min(bz + 1, pz));
        const d = Math.hypot(dx, dz);
        if (d >= radius - 1e-6) continue;
        if (d > 1e-6) {
          px += (dx / d) * (radius - d);
          pz += (dz / d) * (radius - d);
          moved = true;
          continue;
        }
        // On the border or inside: out through the nearest free side.
        const sides: [number, number, number][] = [
          [px - bx, -1, 0],
          [bx + 1 - px, 1, 0],
          [pz - bz, 0, -1],
          [bz + 1 - pz, 0, 1],
        ];
        sides.sort((a, b) => a[0] - b[0]);
        const free = sides.find(([, sx, sz]) => !world.solid(bx + sx, by, bz + sz));
        if (!free) continue;
        px += free[1] * (free[0] + radius);
        pz += free[2] * (free[0] + radius);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return [px, pz];
}

function lookOf(waypoint: ReplayWaypoint, fallback: Look): Look {
  if (typeof waypoint.lookAt === 'string') return { kind: 'figure', name: waypoint.lookAt };
  if (waypoint.lookAt) return { kind: 'point', at: waypoint.lookAt };
  if (waypoint.look) return { kind: 'fixed', ...waypoint.look };
  return fallback;
}

const point = (position: Vec3): PathPoint => [position[0], position[1], position[2]];
const same = (a: Vec3, b: Vec3): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;

/** Gait of a stretch by the hints of PLAN 11.5, rule 4. */
function stretchGait(a: ReplayWaypoint, b: ReplayWaypoint, sneakMode: boolean, speed: number): Gait {
  if (/sprintet/.test(b.behaviour)) return 'sprint';
  if (/läuft zu/.test(a.behaviour)) return 'walk';
  if (sneakMode) return 'sneak';
  if (speed < 0.8) return 'walk';
  if (speed < 1.5) return 'sneak';
  if (speed < 4.3) return 'walk';
  return 'sprint';
}

function phases(figure: ReplayFigure, from: number, to: number): { list: Phase[]; leavesAt: number | null } {
  const list: Phase[] = [];
  const points = figure.waypoints.filter((w) => w.position !== null);
  const leave = figure.waypoints.find((w) => w.position === null);
  const end = leave ? leave.t : to;
  const first = points[0];
  if (!first?.position) return { list, leavesAt: leave?.t ?? null };
  let look: Look = lookOf(first, { kind: 'fixed', yaw: 0, pitch: 0 });
  // A figure that sneaks on the spot keeps sneaking through the following waypoints there.
  let crouched: Vec3 | null = null;
  const holdGait = (w: ReplayWaypoint & { position: Vec3 }): Gait => {
    if (/schleicht/.test(w.behaviour) && !/ab hier/.test(w.behaviour)) crouched = w.position;
    else if (crouched && !same(crouched, w.position)) crouched = null;
    return crouched ? 'sneak' : 'stand';
  };
  if (first.t > from) {
    list.push({
      from,
      to: first.t,
      gait: holdGait(first as ReplayWaypoint & { position: Vec3 }),
      look,
      around: false,
      points: [point(first.position)],
      length: 0,
    });
  }
  let sneakMode = false;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i] as ReplayWaypoint & { position: Vec3 };
    const b = points[i + 1] as (ReplayWaypoint & { position: Vec3 }) | undefined;
    if (/ab hier/.test(a.behaviour) && /schleicht/.test(a.behaviour)) sneakMode = true;
    if (/läuft zu/.test(a.behaviour)) sneakMode = false;
    look = lookOf(a, look);
    const around = /schaut sich um/.test(a.behaviour);
    const stop = b ? Math.min(b.t, end) : end;
    if (!b || same(a.position, b.position)) {
      if (stop > a.t)
        list.push({
          from: a.t,
          to: stop,
          gait: holdGait(a),
          look,
          around,
          points: [point(a.position)],
          length: 0,
        });
      continue;
    }
    const route = routeFor(figure.name, clockText(a.t), point(a.position), point(b.position));
    const length = pathLength(route);
    const duration = b.t - a.t;
    const speed = length / (duration / 1000);
    const gait = stretchGait(a, b, sneakMode, speed);
    const gaitSpeed = GAIT_SPEED[gait as 'walk' | 'sneak' | 'sprint'];
    // Too slow for the gait: stand first and leave just in time (rule 4).
    const departure = speed < 0.8 && speed < gaitSpeed ? b.t - (length / gaitSpeed) * 1000 : a.t;
    if (departure > a.t)
      list.push({
        from: a.t,
        to: departure,
        gait: holdGait(a),
        look,
        around,
        points: [point(a.position)],
        length: 0,
      });
    list.push({
      from: departure,
      to: b.t,
      gait,
      look: { kind: 'path' },
      around: false,
      points: route,
      length,
    });
    look = { kind: 'path' };
  }
  return { list, leavesAt: leave?.t ?? null };
}

function sampleTimes(data: ReplayData): number[] {
  const set = new Set<number>();
  for (let t = data.dataFrom; t <= data.dataTo; t += data.sampleIntervalMs) set.add(t);
  set.add(data.dataTo);
  for (const figure of data.figures) for (const w of figure.waypoints) set.add(w.t);
  for (const event of data.events) if (event.t >= data.dataFrom && event.t <= data.dataTo) set.add(event.t);
  return [...set].filter((t) => t >= data.dataFrom && t <= data.dataTo).sort((a, b) => a - b);
}

interface Raw {
  t: number;
  pos: Vec3;
  dir: [number, number] | null;
  phase: Phase | null;
  speed: number;
}

function position(
  world: World,
  phase: Phase,
  t: number,
): { pos: Vec3; dir: [number, number] | null; speed: number } {
  const start = phase.points[0] as PathPoint;
  if (phase.length === 0) return { pos: start, dir: null, speed: 0 };
  const end = phase.points[phase.points.length - 1] as PathPoint;
  if (t >= phase.to) return { pos: end, dir: pointAlong(phase.points, phase.length).dir, speed: 0 };
  const f = (t - phase.from) / (phase.to - phase.from);
  const { point: p, dir } = pointAlong(phase.points, f * phase.length);
  const speed = phase.length / ((phase.to - phase.from) / 1000);
  if (t <= phase.from) return { pos: start, dir, speed };
  return { pos: [p[0], world.feet(p[0], p[2], p[1]), p[2]], dir, speed };
}

const normYaw = (yaw: number): number => ((((yaw + 180) % 360) + 360) % 360) - 180;

/** Builds all tracks of a replay. Positions first, then the views (some look at others). */
export function buildChoreography(data: ReplayData, world: World): Map<string, Track> {
  const times = sampleTimes(data);
  const raws = new Map<string, { raw: Raw[]; list: Phase[]; leavesAt: number | null }>();
  for (const figure of data.figures) {
    const { list, leavesAt } = phases(figure, data.dataFrom, data.dataTo);
    let index = 0;
    const raw: Raw[] = times.map((t) => {
      while (
        index < list.length - 1 &&
        t >= (list[index] as Phase).to &&
        (list[index + 1] as Phase).from <= t
      )
        index += 1;
      const phase = list[index] ?? null;
      if (!phase) {
        const fixed = figure.waypoints[0]?.position ?? [0, 0, 0];
        return { t, pos: fixed, dir: null, phase: null, speed: 0 };
      }
      const exact = figure.waypoints.find((w) => w.t === t && w.position);
      const p = position(world, phase, Math.min(t, phase.to));
      return { t, pos: exact?.position ?? p.pos, dir: p.dir, phase, speed: t < phase.to ? p.speed : 0 };
    });
    raws.set(figure.name, { raw, list, leavesAt });
  }

  const lockdown = data.events.find((e) => e.kind === 'lockdown');
  const teleport = data.events.find((e) => e.kind === 'teleport');
  const tracks = new Map<string, Track>();
  for (const figure of data.figures) {
    const entry = raws.get(figure.name);
    if (!entry) continue;
    const frozen: [number, number] | null =
      lockdown && teleport && teleport.actor === figure.name ? [lockdown.t, teleport.t] : null;
    const actions = actionsOf(figure, data);
    let baseYaw = 0;
    let walked = 0;
    const samples: Sample[] = entry.raw.map((r, i) => {
      const phase = r.phase;
      const [vx, vz] = keepOff(world, r.pos[0], r.pos[2], r.pos[1] + 1.4, BODY_RADIUS);
      let yaw = baseYaw;
      let pitch = 0;
      let gait: Gait = phase?.gait ?? 'stand';
      const moving = r.speed > 0 && phase !== null && phase.length > 0;
      if (moving && r.dir) {
        yaw = yawOf(r.dir[0], r.dir[1]);
        pitch = gait === 'sneak' ? 12 : 0;
      } else if (phase) {
        if (!moving && phase.length > 0) gait = 'stand';
        const eye = r.pos[1] + (gait === 'sneak' ? EYE.sneak : EYE.stand);
        const look = phase.length > 0 ? ({ kind: 'path' } as Look) : phase.look;
        if (look.kind === 'fixed') {
          yaw = look.yaw;
          pitch = look.pitch;
        } else if (look.kind === 'point' || look.kind === 'figure') {
          let target: Vec3 = look.kind === 'point' ? look.at : r.pos;
          if (look.kind === 'figure') {
            const other = raws.get(look.name)?.raw[i];
            if (other) target = [other.pos[0], other.pos[1] + EYE.stand, other.pos[2]];
          }
          const dx = target[0] - r.pos[0];
          const dz = target[2] - r.pos[2];
          if (Math.hypot(dx, dz) > 1e-3) yaw = yawOf(dx, dz);
          pitch = (-Math.atan2(target[1] - eye, Math.hypot(dx, dz)) * 180) / Math.PI;
        }
        baseYaw = yaw;
        if (phase.around)
          yaw += lookAround(r.t - phase.from, (side) =>
            glance(world, vx, r.pos[1] + EYE.stand, vz, baseYaw, side),
          );
      }
      if (moving) baseYaw = yaw;
      const before = entry.raw[i - 1];
      if (before) walked += Math.hypot(r.pos[0] - before.pos[0], r.pos[2] - before.pos[2]);
      if (frozen && r.t >= frozen[0] && r.t < frozen[1]) gait = 'frozen';
      const inScene = figure.inScene && (entry.leavesAt === null || r.t < entry.leavesAt);
      return {
        t: r.t,
        x: r.pos[0],
        y: r.pos[1],
        z: r.pos[2],
        yaw: normYaw(yaw),
        pitch: Math.max(-89, Math.min(89, pitch)),
        gait,
        action: actionAt(actions, r.t),
        speed: moving ? r.speed : 0,
        inScene,
        body: normYaw(baseYaw),
        walked,
        vx,
        vz,
      };
    });
    tracks.set(figure.name, { figure, samples, actions, leavesAt: entry.leavesAt, frozen });
  }
  return tracks;
}

function actionsOf(figure: ReplayFigure, data: ReplayData): Action[] {
  const out: Action[] = [];
  for (const w of figure.waypoints) {
    if (!w.action) continue;
    if (w.action === 'build') {
      if (!out.some((a) => a.kind === 'build'))
        out.push({ kind: 'build', t: data.dataFrom, duration: data.dataTo - data.dataFrom, period: 600 });
      continue;
    }
    out.push({ kind: w.action, t: w.t, duration: DURATION[w.action] });
  }
  // The drop is a throw of the figure that drops the item.
  for (const event of data.events) {
    if (event.kind === 'drop' && event.actor === figure.name)
      out.push({ kind: 'throw', t: event.t, duration: DURATION.throw });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The action running at a time and how far it is (0 to 1), or null. */
export function actionProgress(
  actions: readonly Action[],
  t: number,
): { kind: ReplayActionKind; f: number } | null {
  for (const action of actions) {
    if (t < action.t || t >= action.t + action.duration) continue;
    if (action.period) {
      const local = (t - action.t) % action.period;
      const swing = DURATION.build;
      return local < swing ? { kind: action.kind, f: local / swing } : null;
    }
    return { kind: action.kind, f: (t - action.t) / action.duration };
  }
  return null;
}

function actionAt(actions: readonly Action[], t: number): ActionKind {
  return actionProgress(actions, t)?.kind ?? 'none';
}

/** Index of the last sample at or before t. */
export function sampleIndex(samples: readonly Sample[], t: number): number {
  let lo = 0;
  let hi = samples.length - 1;
  if (t <= (samples[0]?.t ?? 0)) return 0;
  if (t >= (samples[hi]?.t ?? 0)) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((samples[mid] as Sample).t <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

const lerpAngle = (a: number, b: number, f: number): number => {
  const d = normYaw(b - a);
  return normYaw(a + d * f);
};

/** The pose between two samples: positions linear, angles on the shortest way (rule 1). */
export function poseAt(samples: readonly Sample[], t: number): Sample {
  const i = sampleIndex(samples, t);
  const a = samples[i] as Sample;
  const b = samples[Math.min(samples.length - 1, i + 1)] as Sample;
  if (b.t === a.t || t <= a.t) return a;
  const f = Math.min(1, (t - a.t) / (b.t - a.t));
  return {
    ...a,
    t,
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    z: a.z + (b.z - a.z) * f,
    yaw: lerpAngle(a.yaw, b.yaw, f),
    pitch: a.pitch + (b.pitch - a.pitch) * f,
    speed: a.speed + (b.speed - a.speed) * f,
    inScene: a.inScene,
    body: lerpAngle(a.body, b.body, f),
    walked: a.walked + (b.walked - a.walked) * f,
    vx: a.vx + (b.vx - a.vx) * f,
    vz: a.vz + (b.vz - a.vz) * f,
  };
}

/** (Opus 5.6) The pose as it is drawn: off the walls and with the body for the hands. */
export function drawnAt(samples: readonly Sample[], t: number): Sample {
  const pose = poseAt(samples, t);
  return { ...pose, x: pose.vx, z: pose.vz };
}
