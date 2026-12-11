// The five cameras of the replay (PLAN 11.6) as plain math: each frame they turn the scene
// time, the tracks and the input into a pose (position, Minecraft yaw and pitch, FOV).
// The canvas copies the pose onto the three.js camera. (Opus 5.5)
import type { DirectorCue, ReplayCameraName, Vec3 } from '@/data/types';
import { EYE, poseAt, type Sample, type Track } from '../choreo/generate';
import type { World } from '../world/generate';

export interface CameraPose {
  position: Vec3;
  /** Minecraft yaw in degrees (0 south, 90 west). */
  yaw: number;
  /** Positive looks down. */
  pitch: number;
  /** Roll in degrees (bodycam sway). */
  roll: number;
  fov: number;
}

export const FOV: Record<ReplayCameraName, number> = {
  pov: 78,
  bodycam: 100,
  drone: 62,
  free: 70,
  marker: 60,
};

const RAD = Math.PI / 180;
export const DRONE_OFFSET = { up: 2.4, back: 5.5 } as const;
const DRONE_DISTANCE = Math.hypot(DRONE_OFFSET.up, DRONE_OFFSET.back);
const DRONE_PITCH = Math.atan2(DRONE_OFFSET.up, DRONE_OFFSET.back) / RAD;
export const DRONE_LIMITS = { pitchMin: -10, pitchMax: 70, distanceMin: 2, distanceMax: 15 } as const;
export const MARKER_LIMITS = { distanceMin: 2, distanceMax: 30 } as const;
export const FREE_LIMITS = { speedMin: 1, speedMax: 40, speedDefault: 8 } as const;
const SPRING_S = 0.35;
const FLY_MS = 700;
const SPHERE = 0.3;

export const normYaw = (yaw: number): number => ((((yaw + 180) % 360) + 360) % 360) - 180;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Yaw and pitch that look from one point at another. */
export function lookAngles(from: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  return { yaw: Math.atan2(-dx, dz) / RAD, pitch: -Math.atan2(dy, Math.hypot(dx, dz)) / RAD };
}

/** Unit vector a yaw and pitch look along. */
export function facing(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch * RAD);
  return [-Math.sin(yaw * RAD) * cp, -Math.sin(pitch * RAD), Math.cos(yaw * RAD) * cp];
}

/** Yaw of the body: it follows the head with a quarter of a second of delay. */
export function bodyYaw(samples: readonly Sample[], t: number): number {
  let sx = 0;
  let sz = 0;
  for (const dt of [250, 166, 83, 0]) {
    const yaw = poseAt(samples, t - dt).yaw * RAD;
    sx += -Math.sin(yaw);
    sz += Math.cos(yaw);
  }
  return Math.atan2(-sx, sz) / RAD;
}

/** Direction of walking; while standing the body yaw. */
export function heading(samples: readonly Sample[], t: number): number {
  const a = poseAt(samples, t - 300);
  const b = poseAt(samples, t + 300);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.hypot(dx, dz) < 0.15) return bodyYaw(samples, t);
  return Math.atan2(-dx, dz) / RAD;
}

export interface FreeState {
  position: Vec3;
  yaw: number;
  pitch: number;
  fov: number;
  speed: number;
}

export interface MarkerState {
  /** What it circles: a figure, 'item', 'chest' or a fixed point. */
  target: string | null;
  point: Vec3 | null;
  yaw: number;
  pitch: number;
  distance: number;
  /** Auto-orbit of a director cue. */
  orbit: {
    center: Vec3;
    radius: number;
    height: number;
    degPerSecond: number;
    t0: number;
    yaw0: number;
  } | null;
}

export interface DroneState {
  /** Added to the walking direction by dragging. */
  yaw: number;
  pitch: number;
  distance: number;
}

interface Fly {
  from: CameraPose;
  start: number;
}

export interface CameraInput {
  /** Held flight keys of the free camera (lower case, 'shift'). */
  keys: ReadonlySet<string>;
}

/** Everything the cameras need from the scene. */
export interface CameraScene {
  tracks: ReadonlyMap<string, Track>;
  world: World;
  /** Position of the item (without hover) and where the chest is. */
  itemAt: (t: number) => Vec3;
  chest: Vec3;
}

/** Sphere test of the drone and marker cameras: no block within 0.3 of the point. */
function sphereFree(world: World, p: Vec3): boolean {
  for (const [ox, oy, oz] of [
    [0, 0, 0],
    [SPHERE, 0, 0],
    [-SPHERE, 0, 0],
    [0, SPHERE, 0],
    [0, -SPHERE, 0],
    [0, 0, SPHERE],
    [0, 0, -SPHERE],
  ] as const) {
    const x = Math.floor(p[0] + ox);
    const y = Math.floor(p[1] + oy);
    const z = Math.floor(p[2] + oz);
    if (world.inside(x, y, z) && world.solid(x, y, z)) return false;
  }
  return true;
}

/** Moves the camera from where it wants to be towards the focus until the sphere is free. */
function collide(world: World, focus: Vec3, wanted: Vec3): Vec3 {
  const dx = wanted[0] - focus[0];
  const dy = wanted[1] - focus[1];
  const dz = wanted[2] - focus[2];
  const length = Math.hypot(dx, dy, dz);
  if (length < 1e-6) return wanted;
  const steps = Math.ceil(length / 0.1);
  let last: Vec3 = focus;
  // The focus itself may sit in a block (the chest): the test starts once the ray is free.
  let free = sphereFree(world, focus);
  for (let i = 1; i <= steps; i += 1) {
    const f = i / steps;
    const p: Vec3 = [focus[0] + dx * f, focus[1] + dy * f, focus[2] + dz * f];
    const ok = sphereFree(world, p);
    if (!free) {
      free = ok;
      last = p;
      continue;
    }
    if (!ok) return last;
    last = p;
  }
  return wanted;
}

/** Yaw offsets tried when the wanted spot is walled in (Opus 5.5). */
const SIDE_OFFSETS = [0, 30, -30, 60, -60, 90, -90, 135, -135, 180] as const;

interface Placement {
  position: Vec3;
  offset: number;
}

/**
 * Where the drone or marker camera goes (Opus 5.5). PLAN 11.4 wants it to bounce off walls and
 * move closer; in a corner that ends up inside the back of the target. So when the wanted spot
 * is walled in, the camera first looks for more room at other angles around the target and only
 * then moves closer. The last offset is kept while it still has room, so the camera does not hop.
 */
function place(
  world: World,
  focus: Vec3,
  distance: number,
  wantedAt: (offset: number) => Vec3,
  keep: number,
): Placement {
  const tryOffset = (offset: number): Placement & { room: number } => {
    const position = collide(world, focus, wantedAt(offset));
    const room = Math.hypot(position[0] - focus[0], position[1] - focus[1], position[2] - focus[2]);
    return { position, offset, room };
  };
  const enough = distance * 0.9;
  const straight = tryOffset(0);
  if (straight.room >= enough) return straight;
  const kept = keep === 0 ? straight : tryOffset(keep);
  if (kept.room >= enough) return kept;
  let best = kept;
  let bestScore = kept.room;
  for (const offset of SIDE_OFFSETS) {
    if (offset === keep) continue;
    const candidate = tryOffset(offset);
    // A small bias towards the wanted angle, and a margin against hopping between two spots.
    const score = candidate.room - Math.abs(offset) / 180 - 0.4;
    if (score > bestScore) {
      best = candidate;
      bestScore = candidate.room;
    }
  }
  return best;
}

const ease = (f: number): number => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);

function blendPose(a: CameraPose, b: CameraPose, f: number): CameraPose {
  const lerp = (x: number, y: number): number => x + (y - x) * f;
  return {
    position: [
      lerp(a.position[0], b.position[0]),
      lerp(a.position[1], b.position[1]),
      lerp(a.position[2], b.position[2]),
    ],
    yaw: a.yaw + normYaw(b.yaw - a.yaw) * f,
    pitch: lerp(a.pitch, b.pitch),
    roll: lerp(a.roll, b.roll),
    fov: lerp(a.fov, b.fov),
  };
}

/** Camera state and the per-frame pose. */
export class CameraRig {
  readonly free: FreeState = {
    position: [150, 30, -40],
    yaw: 0,
    pitch: 30,
    fov: FOV.free,
    speed: FREE_LIMITS.speedDefault,
  };
  readonly marker: MarkerState = {
    target: 'chest',
    point: null,
    yaw: 150,
    pitch: 30,
    distance: 6,
    orbit: null,
  };
  readonly drone: DroneState = { yaw: 0, pitch: DRONE_PITCH, distance: DRONE_DISTANCE };
  /** Last pose handed out (the free camera starts there). */
  last: CameraPose = { position: [150, 30, -40], yaw: 0, pitch: 30, roll: 0, fov: 70 };
  private droneAt: Vec3 | null = null;
  /** Side offsets found by `place` (Opus 5.5). */
  private droneSide = 0;
  private markerSide = 0;
  private fly: Fly | null = null;
  /** True when the target of the camera is not in the scene. */
  lost = false;

  constructor(private readonly scene: CameraScene) {}

  /** Forget the spring state: after a jump the drone is in place at once. */
  snap(): void {
    this.droneAt = null;
    this.droneSide = 0;
    this.markerSide = 0;
  }

  /** The focus point of the marker camera. */
  markerFocus(t: number): Vec3 {
    const m = this.marker;
    if (m.orbit) return m.orbit.center;
    if (m.point) return m.point;
    if (m.target === 'item') return this.scene.itemAt(t);
    if (m.target === 'chest')
      return [this.scene.chest[0] + 0.5, this.scene.chest[1] + 0.5, this.scene.chest[2] + 0.5];
    const track = m.target ? this.scene.tracks.get(m.target) : undefined;
    if (track) {
      const pose = poseAt(track.samples, t);
      return [pose.x, pose.y + 1, pose.z];
    }
    return [141, 40, -22];
  }

  /** Marker camera on a target with a distance (keeps the angle unless one is given). */
  setMarker(options: {
    target?: string | null;
    point?: Vec3 | null;
    distance?: number;
    yaw?: number;
    pitch?: number;
  }): void {
    const m = this.marker;
    m.orbit = null;
    if (options.target !== undefined) m.target = options.target;
    if (options.point !== undefined) m.point = options.point;
    if (options.distance !== undefined)
      m.distance = clamp(options.distance, MARKER_LIMITS.distanceMin, MARKER_LIMITS.distanceMax);
    if (options.yaw !== undefined) m.yaw = options.yaw;
    if (options.pitch !== undefined) m.pitch = options.pitch;
  }

  setOrbit(cue: NonNullable<DirectorCue['orbit']>, t0: number): void {
    const m = this.marker;
    const dy = cue.height - cue.center[1];
    // Start on the south side, looking north at the centre.
    m.orbit = { ...cue, t0, yaw0: 180 };
    m.distance = Math.hypot(cue.radius, dy);
    m.pitch = Math.atan2(dy, cue.radius) / RAD;
    m.target = null;
    m.point = null;
  }

  setFree(pose: { position: Vec3; lookAt?: Vec3; yaw?: number; pitch?: number; fov?: number }): void {
    this.free.position = [...pose.position];
    if (pose.lookAt) {
      const look = lookAngles(pose.position, pose.lookAt);
      this.free.yaw = look.yaw;
      this.free.pitch = look.pitch;
    }
    if (pose.yaw !== undefined) this.free.yaw = pose.yaw;
    if (pose.pitch !== undefined) this.free.pitch = pose.pitch;
    this.free.fov = pose.fov ?? FOV.free;
  }

  /** The free camera starts where the camera before it was. */
  freeFromLast(): void {
    this.free.position = [...this.last.position];
    this.free.yaw = this.last.yaw;
    this.free.pitch = this.last.pitch;
    this.free.fov = FOV.free;
  }

  /** A 700 ms flight from the current pose (double click on a marker, "Hinfliegen"). */
  startFly(now: number): void {
    this.fly = { from: { ...this.last, position: [...this.last.position] }, start: now };
  }

  get flying(): boolean {
    return this.fly !== null;
  }

  /** Dragging in the viewport: orbit of drone and marker camera, look of the free camera. */
  drag(camera: ReplayCameraName, dx: number, dy: number): void {
    if (camera === 'drone') {
      this.drone.yaw = normYaw(this.drone.yaw - dx * 0.3);
      this.drone.pitch = clamp(this.drone.pitch + dy * 0.25, DRONE_LIMITS.pitchMin, DRONE_LIMITS.pitchMax);
    } else if (camera === 'marker') {
      const m = this.marker;
      if (m.orbit) {
        // Dragging ends an auto-orbit where it stands.
        m.point = m.orbit.center;
        m.yaw = this.last.yaw;
        m.orbit = null;
      }
      m.yaw = normYaw(m.yaw - dx * 0.3);
      m.pitch = clamp(m.pitch + dy * 0.25, -80, 85);
    } else if (camera === 'free') {
      this.free.yaw = normYaw(this.free.yaw + dx * 0.15);
      this.free.pitch = clamp(this.free.pitch + dy * 0.15, -89, 89);
    }
  }

  wheel(camera: ReplayCameraName, delta: number): void {
    const f = Math.exp(delta * 0.0012);
    if (camera === 'drone') {
      this.drone.distance = clamp(
        this.drone.distance * f,
        DRONE_LIMITS.distanceMin,
        DRONE_LIMITS.distanceMax,
      );
    } else if (camera === 'marker') {
      const m = this.marker;
      if (m.orbit) {
        m.point = m.orbit.center;
        m.yaw = this.last.yaw;
        m.orbit = null;
      }
      m.distance = clamp(m.distance * f, MARKER_LIMITS.distanceMin, MARKER_LIMITS.distanceMax);
    } else if (camera === 'free') {
      this.free.speed = clamp(
        Math.round(this.free.speed * (delta < 0 ? 1.25 : 0.8)),
        FREE_LIMITS.speedMin,
        FREE_LIMITS.speedMax,
      );
    }
  }

  /** Flight of the free camera; true while it moved. */
  moveFree(input: CameraInput, dtMs: number): boolean {
    const k = input.keys;
    const forward = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0);
    const side = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    const up = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    if (!forward && !side && !up) return false;
    const speed = this.free.speed * (k.has('shift') ? 4 : 1) * (dtMs / 1000);
    const f = facing(this.free.yaw, this.free.pitch);
    // Right of the view (yaw - 90 looks to the right in Minecraft terms).
    const r = facing(this.free.yaw - 90, 0);
    const p = this.free.position;
    this.free.position = [
      p[0] + (f[0] * forward + r[0] * side) * speed,
      p[1] + (f[1] * forward + up) * speed,
      p[2] + (f[2] * forward + r[2] * side) * speed,
    ];
    return true;
  }

  /** The pose of a camera at a time. `dtMs` drives the drone spring. */
  pose(
    camera: ReplayCameraName,
    target: string,
    t: number,
    options: { dtMs: number; now: number; still: boolean; night?: boolean },
  ): CameraPose {
    let pose = this.compute(camera, target, t, options);
    if (this.fly) {
      const f = Math.min(1, (options.now - this.fly.start) / FLY_MS);
      pose = blendPose(this.fly.from, pose, ease(f));
      if (f >= 1) this.fly = null;
    }
    this.last = pose;
    return pose;
  }

  private compute(
    camera: ReplayCameraName,
    target: string,
    t: number,
    options: { dtMs: number; still: boolean },
  ): CameraPose {
    const track = this.scene.tracks.get(target);
    this.lost = false;
    if (camera === 'free') {
      const f = this.free;
      return { position: [...f.position], yaw: f.yaw, pitch: f.pitch, roll: 0, fov: f.fov };
    }
    if (camera === 'marker') return this.markerPose(t, options.still);
    if (!track) return this.last;
    const pose = poseAt(track.samples, t);
    if (!pose.inScene) {
      this.lost = true;
      // The last pose stays: POV and bodycam show noise, the drone hangs where it was.
      return this.last;
    }
    if (camera === 'pov') return this.povPose(pose, t, options.still);
    if (camera === 'bodycam') return this.bodycamPose(track, pose, t, options.still);
    return this.dronePose(track, pose, t, options.dtMs);
  }

  private povPose(pose: Sample, t: number, still: boolean): CameraPose {
    const eye = pose.gait === 'sneak' ? EYE.sneak : EYE.stand;
    const moving = pose.gait !== 'frozen' && pose.speed > 0.05;
    const amp = pose.gait === 'sprint' ? 0.06 : 0.03;
    const bob =
      moving && !still ? Math.abs(Math.sin((t / 1000) * pose.speed * (Math.PI / 1.7))) * amp * 2 - amp : 0;
    return {
      position: [pose.x, pose.y + eye + bob, pose.z],
      yaw: pose.yaw,
      pitch: pose.pitch,
      roll: 0,
      fov: FOV.pov,
    };
  }

  private bodycamPose(track: Track, pose: Sample, t: number, still: boolean): CameraPose {
    const yaw = bodyYaw(track.samples, t);
    const chest = pose.gait === 'sneak' ? 0.95 : 1.15;
    const f = facing(yaw, 0);
    const moving = pose.gait !== 'frozen' && pose.speed > 0.05 && !still;
    const phase = (t / 1000) * pose.speed * (Math.PI / 1.7);
    const sway = moving ? Math.sin(phase) * 1.6 : 0;
    const bounce = moving ? Math.abs(Math.sin(phase)) * 0.03 : 0;
    return {
      position: [pose.x + f[0] * 0.3, pose.y + chest + bounce, pose.z + f[2] * 0.3],
      yaw: yaw + (moving ? Math.sin(phase * 0.5) * 1.2 : 0),
      pitch: clamp(pose.pitch * 0.3, -10, 20) + (pose.gait === 'sneak' ? 8 : 0),
      roll: sway,
      fov: FOV.bodycam,
    };
  }

  private dronePose(track: Track, pose: Sample, t: number, dtMs: number): CameraPose {
    const d = this.drone;
    const h = heading(track.samples, t) + d.yaw;
    const focus: Vec3 = [pose.x, pose.y + 1.2, pose.z];
    const horizontal = Math.cos(d.pitch * RAD) * d.distance;
    const wantedAt = (offset: number): Vec3 => {
      const back = facing(h + offset, 0);
      return [
        pose.x - back[0] * horizontal,
        pose.y + 0.05 + Math.sin(d.pitch * RAD) * d.distance,
        pose.z - back[2] * horizontal,
      ];
    };
    // (Opus 5.5) look for room around the target before moving closer.
    const placed = place(this.scene.world, focus, d.distance, wantedAt, this.droneSide);
    this.droneSide = placed.offset;
    const wanted = placed.position;
    let at = wanted;
    if (this.droneAt && dtMs > 0 && dtMs < 500) {
      // Spring: most of the way within 0.35 s.
      const k = 1 - Math.exp(-dtMs / ((SPRING_S * 1000) / 3));
      const prev = this.droneAt;
      at = [
        prev[0] + (wanted[0] - prev[0]) * k,
        prev[1] + (wanted[1] - prev[1]) * k,
        prev[2] + (wanted[2] - prev[2]) * k,
      ];
    }
    this.droneAt = at;
    const position = collide(this.scene.world, focus, at);
    const look = lookAngles(position, focus);
    return { position, yaw: look.yaw, pitch: look.pitch, roll: 0, fov: FOV.drone };
  }

  private markerPose(t: number, still: boolean): CameraPose {
    const m = this.marker;
    const focus = this.markerFocus(t);
    let yaw = m.yaw;
    if (m.orbit) yaw = m.orbit.yaw0 + (still ? 0 : ((t - m.orbit.t0) / 1000) * m.orbit.degPerSecond);
    const wantedAt = (offset: number): Vec3 => {
      const dir = facing(yaw + offset, m.pitch);
      return [focus[0] - dir[0] * m.distance, focus[1] - dir[1] * m.distance, focus[2] - dir[2] * m.distance];
    };
    let position: Vec3;
    if (m.orbit) position = wantedAt(0);
    else {
      // (Opus 5.5) same search for room as the drone.
      const placed = place(this.scene.world, focus, m.distance, wantedAt, this.markerSide);
      this.markerSide = placed.offset;
      position = placed.position;
    }
    const look = lookAngles(position, focus);
    return { position, yaw: look.yaw, pitch: look.pitch, roll: 0, fov: FOV.marker };
  }
}
