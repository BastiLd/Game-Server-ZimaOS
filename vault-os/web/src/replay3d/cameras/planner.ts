// The way of the drone and the marker camera around their target (PLAN 11.6). (Opus 5.6)
//
// Until 1.5.0 both cameras looked for the next free spot in every frame: in the narrow tunnels
// they hopped from one side of the figure to the other and went right through it. The replay
// knows the whole way beforehand, so the camera now plans. Every 250 ms there is a knot; at
// each knot 24 directions and five heights are weighed by the room up to the next wall, by
// how far they are from the angle the user wants, and by the turning it takes to get there.
// The cheapest way through the next nine seconds wins (dynamic programming). Between the
// knots the angles run on a soft curve, and the distance is the smallest one of the moment
// before and after: the camera comes closer before a wall is there, not at the wall.
//
// Some places have no room in any direction (a door with a bend behind it). There the camera
// leaves its circle and goes the way of the figure itself, a little behind or ahead of it.
//
// A knot that was planned once stays, so a small jump back shows the same picture again; after
// a far one the plan starts anew from there.
import type { Vec3 } from '@/data/types';
import { B, BLOCKS } from '../world/blocks';
import type { World } from '../world/generate';
import { clamp, facing, lookAngles, normYaw, RAD, soft } from './math';

/** Replay time between two knots. */
const KNOT_MS = 250;
const HORIZON = 36;
const YAWS = 24;
const YAW_STEP = 360 / YAWS;
/** Heights that are tried, in degrees added to the wanted pitch. */
const TILTS = [-12, 0, 14, 28, 42] as const;
const STATES = YAWS * TILTS.length;
/** Knots before and after a moment that shape its angle. */
const BLEND = 4;
/** Knots that must be there around a moment: the blend and three times the reach below. */
const LEAD = BLEND + 6;
/** Knots fixed in one go while the time runs on. */
const COMMIT = 4;

/** Grid of the distances (ms) and how far the smallest one is looked for. */
const GRID_MS = 50;
const REACH = 9;

/** Room around the camera, and the width of the ray bundle that measures it. */
const MARGIN = 0.3;
const SPREAD = 0.24;
/** More room than this brings nothing more, however far away the camera would like to be. */
const ENOUGH = 6;
/** Closer than this a figure fills the picture: there the camera goes the way of the figure. */
export const TIGHT = 2.2;
/** Directions this close to that way (degrees) may change over to it, further off ever less. */
const BESIDE = [35, 80] as const;
/** A way that comes back to the figure (it turned round) is no way out: from here to here. */
const APART = [0.9, 1.5] as const;

const COST = { room: 3, tight: 30, yaw: 0.5, tilt: 0.3, turn: 0.4 } as const;

export interface Subject {
  /** The point the camera looks at. */
  focus: (t: number) => Vec3;
  /** Yaw the camera would like to have. */
  yaw: (t: number) => number;
  pitch: number;
  pitchMin: number;
  pitchMax: number;
  distance: number;
  /** Places on the way of the target, behind and ahead of it: the way out without any room. */
  ways: (t: number) => readonly Vec3[];
}

export interface OrbitView {
  focus: Vec3;
  yaw: number;
  pitch: number;
  /** Free way from the focus to the camera. */
  room: number;
  /** Places to change over to when there is no room, and how far (0 not at all, 1 all the way). */
  aside: { point: Vec3; part: number }[];
}

/** Blocks a camera cannot pass. The roof of the hut fades out for it (PLAN 11.3). */
function blocks(world: World, x: number, y: number, z: number): boolean {
  const id = world.get(x, y, z);
  return BLOCKS[id].solid && id !== B.roof;
}

/** Length of the free way along a unit vector. The block the ray starts in does not count. */
function ray(
  world: World,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  max: number,
): number {
  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);
  const ix = dx === 0 ? Infinity : Math.abs(1 / dx);
  const iy = dy === 0 ? Infinity : Math.abs(1 / dy);
  const iz = dz === 0 ? Infinity : Math.abs(1 / dz);
  let tx = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * ix;
  let ty = dy === 0 ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * iy;
  let tz = dz === 0 ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * iz;
  for (;;) {
    let t: number;
    if (tx <= ty && tx <= tz) {
      t = tx;
      tx += ix;
      x += dx > 0 ? 1 : -1;
    } else if (ty <= tz) {
      t = ty;
      ty += iy;
      y += dy > 0 ? 1 : -1;
    } else {
      t = tz;
      tz += iz;
      z += dz > 0 ? 1 : -1;
    }
    if (t >= max) return max;
    if (blocks(world, x, y, z)) return t;
  }
}

/** Rays beside the middle one: enough to weigh a direction, and all round for the real way. */
const CROSS = [
  [SPREAD, 0],
  [-SPREAD, 0],
  [0, SPREAD],
  [0, -SPREAD],
] as const;
const CORNER = SPREAD * Math.SQRT1_2;
const BUNDLE = [
  ...CROSS,
  [CORNER, CORNER],
  [CORNER, -CORNER],
  [-CORNER, CORNER],
  [-CORNER, -CORNER],
] as const;

/** How far a camera with this view can move back from the focus. */
export function clearance(
  world: World,
  focus: Vec3,
  yaw: number,
  pitch: number,
  max: number,
  beside: readonly (readonly [number, number])[] = BUNDLE,
): number {
  const f = facing(yaw, pitch);
  const r = facing(yaw + 90, 0);
  // Up in the picture: right × forward.
  const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const reach = max + MARGIN;
  let free = ray(world, focus[0], focus[1], focus[2], -f[0], -f[1], -f[2], reach);
  for (const [a, b] of beside) {
    const length = ray(
      world,
      focus[0] + r[0] * a + u[0] * b,
      focus[1] + r[1] * a + u[1] * b,
      focus[2] + r[2] * a + u[2] * b,
      -f[0],
      -f[1],
      -f[2],
      reach,
    );
    if (length < free) free = length;
  }
  return Math.max(0, free - MARGIN);
}

interface Knot {
  /** Runs on over 180, so that the angles between two knots can be averaged. */
  yaw: number;
  pitch: number;
  tilt: number;
}

interface Site {
  yaws: Float64Array;
  cost: Float64Array;
}

const mod = (v: number, n: number): number => ((v % n) + n) % n;

/** 0 below `from`, 1 above `to`, soft in between (also downwards). */
function rise(v: number, from: number, to: number): number {
  const f = clamp((v - from) / (to - from), 0, 1);
  return f * f * (3 - 2 * f);
}

/** How well a view can change over to a place on the way: it must be on the same side. */
function onTheWay(focus: Vec3, yaw: number, point: Vec3): number {
  const apart = Math.hypot(point[0] - focus[0], point[1] - focus[1], point[2] - focus[2]);
  if (apart < APART[0]) return 0;
  const beside = Math.abs(normYaw(lookAngles(point, focus).yaw - yaw));
  return rise(apart, APART[0], APART[1]) * rise(beside, BESIDE[1], BESIDE[0]);
}

export class OrbitPlanner {
  private subject: Subject | null = null;
  private readonly knots = new Map<number, Knot>();
  private first = 0;
  private last = -1;
  /** Room of every direction and height at a knot; it only depends on the focus. */
  private readonly rooms = new Map<number, Float32Array>();
  private readonly free = new Map<number, number>();
  private readonly least = new Map<number, number>();
  private readonly parts = new Map<number, readonly number[]>();
  /** Knots whose focus is closed in on all sides (a point in the rock): walls do not count there. */
  private readonly buried = new Set<number>();

  constructor(private readonly world: World) {}

  /** Forgets the plan (another target, a cut). */
  reset(): void {
    this.knots.clear();
    this.rooms.clear();
    this.forget();
    this.buried.clear();
    this.first = 0;
    this.last = -1;
  }

  /** What to look at. A new angle or distance only counts from the next knots on. */
  aim(subject: Subject): void {
    const before = this.subject;
    this.subject = subject;
    if (!before) return;
    if (this.basePitch(before) !== this.basePitch(subject) || before.pitchMax !== subject.pitchMax)
      this.rooms.clear();
    if (before.distance !== subject.distance) this.forget();
  }

  /** Forgets what was measured along the plan; the plan itself stays. */
  private forget(): void {
    this.free.clear();
    this.least.clear();
    this.parts.clear();
  }

  /** The user holds the camera: the angle stays around this time. */
  hold(t: number, yaw: number, pitch: number): void {
    this.knots.clear();
    this.forget();
    const k = Math.floor(t / KNOT_MS);
    this.first = k - LEAD;
    this.last = k + LEAD + 1;
    for (let i = this.first; i <= this.last; i += 1) this.knots.set(i, { yaw, pitch, tilt: 1 });
  }

  /** The view at a time. */
  at(t: number): OrbitView {
    this.ensure(t);
    if (this.free.size > 4000) this.forget();
    const x = t / GRID_MS;
    const ways = (this.subject as Subject).ways(t);
    const aside = ways.map((point, i) => ({ point, part: this.average(x, (j) => this.partsAt(j)[i] ?? 0) }));
    return { ...this.view(t), room: this.average(x, (j) => this.leastAt(j)), aside };
  }

  /** Soft average of a value on the time grid. */
  private average(x: number, read: (index: number) => number): number {
    const from = Math.floor(x) - REACH + 1;
    let sum = 0;
    let weights = 0;
    for (let i = from; i < from + 2 * REACH; i += 1) {
      const weight = soft((x - i) / REACH);
      if (weight === 0) continue;
      sum += read(i) * weight;
      weights += weight;
    }
    return sum / weights;
  }

  /** The least room of the moment before and after. */
  private leastAt(index: number): number {
    let value = this.least.get(index);
    if (value === undefined) {
      // Room behind the wanted distance does not count, or the camera would fall through it.
      value = (this.subject as Subject).distance;
      for (let i = index - REACH; i <= index + REACH; i += 1) value = Math.min(value, this.freeAt(i));
      this.least.set(index, value);
    }
    return value;
  }

  /** How far the camera changes over to each of the ways. */
  private partsAt(index: number): readonly number[] {
    let parts = this.parts.get(index);
    if (!parts) {
      const s = this.subject as Subject;
      const near = Math.min(TIGHT, s.distance);
      const room = this.average(index, (j) => this.leastAt(j));
      parts = [];
      if (room < near) {
        const t = index * GRID_MS;
        const { focus, yaw } = this.view(t);
        const squeeze = rise(room, near, near * 0.6);
        parts = s.ways(t).map((point) => squeeze * onTheWay(focus, yaw, point));
      }
      this.parts.set(index, parts);
    }
    return parts;
  }

  private get max(): number {
    return Math.max(8, Math.ceil((this.subject as Subject).distance / 8) * 8);
  }

  private basePitch(subject: Subject): number {
    return Math.round(subject.pitch / 5) * 5;
  }

  private tilted(pitch: number, tilt: number): number {
    const s = this.subject as Subject;
    return clamp(pitch + (TILTS[tilt] as number), s.pitchMin, s.pitchMax);
  }

  /** Angles and focus without the distance. */
  private view(t: number): Omit<OrbitView, 'room' | 'aside'> {
    const x = t / KNOT_MS;
    const k = Math.floor(x);
    let yaw = 0;
    let pitch = 0;
    let weights = 0;
    for (let i = k - BLEND + 1; i <= k + BLEND; i += 1) {
      const knot = this.knots.get(i);
      if (!knot) continue;
      const weight = soft((x - i) / BLEND);
      yaw += knot.yaw * weight;
      pitch += knot.pitch * weight;
      weights += weight;
    }
    return { focus: (this.subject as Subject).focus(t), yaw: yaw / weights, pitch: pitch / weights };
  }

  private freeAt(index: number): number {
    let value = this.free.get(index);
    if (value === undefined) {
      const t = index * GRID_MS;
      const view = this.view(t);
      value = this.buried.has(Math.round(t / KNOT_MS))
        ? this.max
        : clearance(this.world, view.focus, view.yaw, view.pitch, this.max);
      this.free.set(index, value);
    }
    return value;
  }

  /** Plans until all knots around a time are there. */
  private ensure(t: number): void {
    const k = Math.floor(t / KNOT_MS);
    const a = k - LEAD;
    const b = k + LEAD + 1;
    if (this.last < this.first || a > this.last + 1 || b < this.first - 1) {
      this.knots.clear();
      this.forget();
      if (this.rooms.size > 2000) this.rooms.clear();
      this.first = a;
      this.last = a - 1;
      this.append(this.solve(null, a, 1, b - a + 1), 1);
    }
    while (this.last < b)
      this.append(this.solve(this.knots.get(this.last) as Knot, this.last + 1, 1, COMMIT), 1);
    while (this.first > a)
      this.append(this.solve(this.knots.get(this.first) as Knot, this.first - 1, -1, COMMIT), -1);
  }

  private append(list: Knot[], direction: 1 | -1): void {
    for (const knot of list) {
      if (direction === 1) {
        this.last += 1;
        this.knots.set(this.last, knot);
      } else {
        this.first -= 1;
        this.knots.set(this.first, knot);
      }
    }
  }

  private roomsAt(k: number): Float32Array {
    let rooms = this.rooms.get(k);
    if (!rooms) {
      const s = this.subject as Subject;
      const focus = s.focus(k * KNOT_MS);
      const base = this.basePitch(s);
      rooms = new Float32Array(STATES);
      for (let y = 0; y < YAWS; y += 1)
        for (let p = 0; p < TILTS.length; p += 1)
          rooms[y * TILTS.length + p] = clearance(
            this.world,
            focus,
            y * YAW_STEP - 180,
            this.tilted(base, p),
            ENOUGH,
            CROSS,
          );
      if (rooms.every((room) => room < 0.9)) {
        rooms.fill(ENOUGH);
        this.buried.add(k);
      }
      this.rooms.set(k, rooms);
    }
    return rooms;
  }

  /** Directions at a knot (the wanted one takes the place of its neighbour) and what they cost. */
  private site(k: number): Site {
    const s = this.subject as Subject;
    const rooms = this.roomsAt(k);
    const wanted = normYaw(s.yaw(k * KNOT_MS));
    const enough = Math.min(s.distance, ENOUGH);
    const tight = Math.min(TIGHT, enough);
    const yaws = new Float64Array(YAWS);
    const cost = new Float64Array(STATES);
    const walls = new Float64Array(STATES);
    const n = TILTS.length;
    const focus = s.focus(k * KNOT_MS);
    const ways = s.ways(k * KNOT_MS);
    for (let i = 0; i < STATES; i += 1) {
      const yaw = Math.floor(i / n) * YAW_STEP - 180;
      let room = rooms[i] as number;
      if (room < tight) for (const way of ways) room = Math.max(room, tight * onTheWay(focus, yaw, way));
      walls[i] =
        COST.room * Math.max(0, 1 - room / enough) ** 2 + COST.tight * Math.max(0, 1 - room / tight) ** 2;
    }
    for (let y = 0; y < YAWS; y += 1) {
      const centre = y * YAW_STEP - 180;
      const off = normYaw(wanted - centre);
      const own = Math.abs(off) <= YAW_STEP / 2;
      yaws[y] = own ? centre + off : centre;
      const yawCost = own ? 0 : COST.yaw * Math.min(2, (off / 90) ** 2);
      for (let p = 0; p < n; p += 1) {
        const tilt = this.tilted(s.pitch, p) - s.pitch;
        // The neighbours count too: the soft curve between the knots passes them, and a view
        // along the edge of a post would lose its room there.
        cost[y * n + p] =
          0.5 * (walls[y * n + p] as number) +
          0.25 * (walls[mod(y - 1, YAWS) * n + p] as number) +
          0.25 * (walls[mod(y + 1, YAWS) * n + p] as number) +
          yawCost +
          COST.tilt * (tilt / 20) ** 2;
      }
    }
    return { yaws, cost };
  }

  /** The best way over the horizon; returns its first knots. */
  private solve(start: Knot | null, from: number, direction: 1 | -1, count: number): Knot[] {
    const s = this.subject as Subject;
    const n = TILTS.length;
    const steps = Math.max(HORIZON, count);
    const pitches = TILTS.map((_, p) => this.tilted(s.pitch, p));
    const back = new Int16Array(steps * STATES).fill(-1);
    const sites: Site[] = [];
    let total = new Float64Array(STATES).fill(Infinity);
    for (let i = 0; i < steps; i += 1) {
      const site = this.site(from + direction * i);
      sites.push(site);
      const next = new Float64Array(STATES).fill(Infinity);
      if (i === 0 && !start) next.set(site.cost);
      else {
        const old = i === 0 ? null : (sites[i - 1] as Site);
        // The first step leaves from the exact angle of the last knot.
        const origins: { index: number; yaw: number; pitch: number; tilt: number; cell: number }[] = [];
        if (!old) {
          const knot = start as Knot;
          const cell = mod(Math.round((normYaw(knot.yaw) + 180) / YAW_STEP), YAWS);
          origins.push({ index: -1, yaw: knot.yaw, pitch: knot.pitch, tilt: knot.tilt, cell });
        } else {
          for (let c = 0; c < YAWS; c += 1)
            for (let p = 0; p < n; p += 1)
              if (total[c * n + p] !== Infinity)
                origins.push({
                  index: c * n + p,
                  yaw: old.yaws[c] as number,
                  pitch: pitches[p] as number,
                  tilt: p,
                  cell: c,
                });
        }
        for (const o of origins) {
          const sum = o.index < 0 ? 0 : (total[o.index] as number);
          const flat = Math.cos(o.pitch * RAD);
          for (let dy = -2; dy <= 2; dy += 1) {
            const c = mod(o.cell + dy, YAWS);
            const turn = normYaw((site.yaws[c] as number) - o.yaw) * flat;
            for (let p = Math.max(0, o.tilt - 1); p <= Math.min(n - 1, o.tilt + 1); p += 1) {
              const j = c * n + p;
              const lift = (pitches[p] as number) - o.pitch;
              let cost =
                sum + (site.cost[j] as number) + (COST.turn * (turn * turn + lift * lift)) / YAW_STEP ** 2;
              // Two steps at once also cross the direction in between.
              if (dy === 2 || dy === -2)
                cost += 0.5 * (site.cost[mod(o.cell + dy / 2, YAWS) * n + p] as number);
              if (cost < (next[j] as number)) {
                next[j] = cost;
                back[i * STATES + j] = o.index;
              }
            }
          }
        }
      }
      total = next;
    }
    let state = 0;
    for (let j = 1; j < STATES; j += 1) if ((total[j] as number) < (total[state] as number)) state = j;
    const states: number[] = [];
    for (let i = steps - 1; i >= 0; i -= 1) {
      states[i] = state;
      state = back[i * STATES + state] as number;
    }
    const out: Knot[] = [];
    let yaw = start?.yaw ?? null;
    for (let i = 0; i < count; i += 1) {
      const at = states[i] as number;
      const angle = (sites[i] as Site).yaws[Math.floor(at / n)] as number;
      yaw = yaw === null ? angle : yaw + normYaw(angle - yaw);
      out.push({ yaw, pitch: pitches[at % n] as number, tilt: at % n });
    }
    return out;
  }
}
