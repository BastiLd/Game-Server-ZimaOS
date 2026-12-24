// The five cameras of the replay (PLAN 11.6) as plain math: each frame they turn the scene
// time, the tracks and the input into a pose (position, Minecraft yaw and pitch, FOV).
// The canvas copies the pose onto the three.js camera. (Opus 5.5)
//
// (Opus 5.6) Round 1.5.1: POV and bodycam take soft values from follow.ts, the drone and the
// marker camera get their way from planner.ts. Before, they jumped, shook and stood in walls.
import type { DirectorCue, ReplayCameraName, Vec3 } from '@/data/types';
import { poseAt, type Track } from '../choreo/generate';
import type { World } from '../world/generate';
import { alongWay, chest, eyes, focusOn, heading, inTheOpen, middle, pacing } from './follow';
import { clamp, facing, lookAngles, normYaw, RAD } from './math';
import { OrbitPlanner, type Subject, TIGHT } from './planner';

export { facing, lookAngles, normYaw } from './math';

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

/** Where the drone hangs behind and above the feet of its target (PLAN 11.6). */
export const DRONE_OFFSET = { up: 2.4, back: 5.5 } as const;
export const DRONE_LIMITS = { pitchMin: -10, pitchMax: 70, distanceMin: 2, distanceMax: 15 } as const;
export const MARKER_LIMITS = { distanceMin: 2, distanceMax: 30 } as const;
export const FREE_LIMITS = { speedMin: 1, speedMax: 40, speedDefault: 8 } as const;
const FLY_MS = 700;
/**
 * Height the drone and the marker camera look at, above the feet: the neck. Lower down the
 * steps of the ramp behind a figure stand between it and the camera.
 */
const FOCUS = 1.45;
/** After dragging the camera stays where the user put it for a moment before it plans again. */
const HOLD_MS = 500;
/** Zoom of the mouse wheel: most of the way within a fifth of a second. */
const ZOOM_MS = 70;
/** Phase of a step per walked block (a step is 1.7 blocks long, like the legs of figure.ts). */
const STEP = Math.PI / 1.7;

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
  /** Set by the first frame of the flight: before that nobody knows how late it is drawn. */
  start: number | null;
}

export interface CameraInput {
  /** Held flight keys of the free camera (lower case, 'shift'). */
  keys: ReadonlySet<string>;
}

/** Everything the cameras need from the scene. */
export interface CameraScene {
  tracks: ReadonlyMap<string, Track>;
  world: World;
  /** Position of the item (without hover), who carries it and where the chest is. */
  itemAt: (t: number) => Vec3;
  holderAt: (t: number) => string | null;
  chest: Vec3;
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

/** The drone at a distance behind its target, as high as PLAN 11.6 has it there. */
function droneBehind(back: number): DroneState {
  const up = (back * DRONE_OFFSET.up) / DRONE_OFFSET.back - FOCUS;
  return { yaw: 0, pitch: Math.atan2(up, back) / RAD, distance: Math.hypot(up, back) };
}

export interface PoseOptions {
  dtMs: number;
  now: number;
  /** Reduced motion: no bob, no orbit, no flights. */
  still: boolean;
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
  readonly drone: DroneState = droneBehind(DRONE_OFFSET.back);
  /** Last pose handed out (the free camera starts there). */
  last: CameraPose = { position: [150, 30, -40], yaw: 0, pitch: 30, roll: 0, fov: 70 };
  private fly: Fly | null = null;
  /** True when the target of the camera is not in the scene. */
  lost = false;

  private readonly planner: OrbitPlanner;
  /** What the plan is for; with anything else it starts over. */
  private planned = '';
  private cuts = 0;
  /** Angles of the drone or marker camera in the last frame. */
  private shown: { yaw: number; pitch: number } | null = null;
  /** Dragged since the last frame, in degrees. */
  private pull: { yaw: number; pitch: number } | null = null;
  private heldUntil = 0;
  /** Distance on the way to the one of the mouse wheel. */
  private zoom: number | null = null;

  constructor(private readonly scene: CameraScene) {
    this.planner = new OrbitPlanner(scene.world);
  }

  /** A cut: the next frame shows the camera in place, without a way there. */
  cut(): void {
    this.cuts += 1;
    this.fly = null;
  }

  /** The point the marker camera circles. */
  markerFocus(t: number): Vec3 {
    const m = this.marker;
    if (m.orbit) return m.orbit.center;
    return this.focusFor(m.target, m.point, t);
  }

  focusFor(target: string | null, point: Vec3 | null, t: number): Vec3 {
    const { world, tracks, chest: box, itemAt } = this.scene;
    if (point) return inTheOpen(world, point, 0.3);
    if (target === 'chest') return [box[0] + 0.5, box[1] + 0.5, box[2] + 0.5];
    if (target === 'item') {
      // The hand swings, the shovel flies and changes hands: the middle of half a second.
      return middle(t, 300, (at) => inTheOpen(world, itemAt(at), 0.3));
    }
    const track = (target && tracks.get(target)) || tracks.values().next().value;
    return track ? focusOn(world, track.samples, t, FOCUS) : this.last.position;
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
    this.cuts += 1;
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
    this.cuts += 1;
  }

  /** The drone straight behind its target. */
  setDrone(back: number = DRONE_OFFSET.back): void {
    Object.assign(this.drone, droneBehind(back));
    this.cuts += 1;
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
  startFly(): void {
    this.fly = { from: { ...this.last, position: [...this.last.position] }, start: null };
  }

  /** Something still moves although the time stands: a flight, the zoom. */
  get moving(): boolean {
    return this.fly !== null || this.zooming;
  }

  private zooming = false;

  /** Dragging in the viewport: orbit of drone and marker camera, look of the free camera. */
  drag(camera: ReplayCameraName, dx: number, dy: number): void {
    if (camera === 'free') {
      this.free.yaw = normYaw(this.free.yaw + dx * 0.15);
      this.free.pitch = clamp(this.free.pitch + dy * 0.15, -89, 89);
      return;
    }
    if (camera !== 'drone' && camera !== 'marker') return;
    if (camera === 'marker') this.endOrbit();
    // The scene follows the mouse: to the right it turns to the right, down shows it from above.
    this.pull = { yaw: (this.pull?.yaw ?? 0) + dx * 0.3, pitch: (this.pull?.pitch ?? 0) + dy * 0.25 };
  }

  /** Dragging and zooming end an auto-orbit where it stands. */
  private endOrbit(): void {
    const m = this.marker;
    if (!m.orbit) return;
    m.point = m.orbit.center;
    m.yaw = this.last.yaw;
    m.pitch = this.last.pitch;
    m.orbit = null;
    this.cuts += 1;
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
      this.endOrbit();
      const m = this.marker;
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
    // (Opus 5.6) Right of the view is yaw + 90: yaw 0 looks south, and there west is on the right.
    const r = facing(this.free.yaw + 90, 0);
    const p = this.free.position;
    this.free.position = [
      p[0] + (f[0] * forward + r[0] * side) * speed,
      p[1] + (f[1] * forward + up) * speed,
      p[2] + (f[2] * forward + r[2] * side) * speed,
    ];
    return true;
  }

  /** The pose of a camera at a time. `dtMs` drives the zoom, `now` the flights. */
  pose(camera: ReplayCameraName, target: string, t: number, options: PoseOptions): CameraPose {
    let pose = this.compute(camera, target, t, options);
    if (this.fly) {
      this.fly.start ??= options.now;
      const f = Math.min(1, (options.now - this.fly.start) / FLY_MS);
      pose = blendPose(this.fly.from, pose, ease(f));
      if (f >= 1) this.fly = null;
    }
    this.last = pose;
    return pose;
  }

  private compute(camera: ReplayCameraName, target: string, t: number, options: PoseOptions): CameraPose {
    const track = this.scene.tracks.get(target);
    this.lost = false;
    this.zooming = false;
    if (camera === 'free') {
      const f = this.free;
      return { position: [...f.position], yaw: f.yaw, pitch: f.pitch, roll: 0, fov: f.fov };
    }
    if (camera === 'marker') return this.markerPose(t, options);
    if (!track) return this.last;
    if (!poseAt(track.samples, t).inScene) {
      this.lost = true;
      // The last pose stays: POV and bodycam show noise, the drone hangs where it was.
      return this.last;
    }
    if (camera === 'pov') return this.povPose(track, t, options.still);
    if (camera === 'bodycam') return this.bodycamPose(track, t, options.still);
    return this.dronePose(track, target, t, options);
  }

  private povPose(track: Track, t: number, still: boolean): CameraPose {
    const eye = eyes(this.scene.world, track.samples, t);
    const pose = poseAt(track.samples, t);
    // Up and down once per step; the phase is the way walked, so it stops with the figure.
    const amp = 0.03 * (1 + clamp((pose.speed - 4.4) / 1.1, 0, 1));
    const bob = still ? 0 : -Math.cos(pose.walked * STEP * 2) * amp * pacing(track.samples, t);
    const [x, y, z] = eye.position;
    return { position: [x, y + bob, z], yaw: eye.yaw, pitch: eye.pitch, roll: 0, fov: FOV.pov };
  }

  private bodycamPose(track: Track, t: number, still: boolean): CameraPose {
    const at = chest(this.scene.world, track.samples, t);
    const walk = still ? 0 : pacing(track.samples, t);
    const phase = poseAt(track.samples, t).walked * STEP;
    // On the chest: far enough out for the picture, never into the wall the figure looks at.
    const f = facing(at.yaw, 0);
    const [x, y, z] = at.position;
    return {
      position: [x + f[0] * 0.15, y + walk * 0.03 * Math.sin(phase) ** 2, z + f[2] * 0.15],
      yaw: at.yaw + walk * 1.2 * Math.sin(phase * 0.5),
      pitch: clamp(at.pitch * 0.3, -10, 20) + at.crouch * 8,
      roll: walk * 1.6 * Math.sin(phase),
      fov: FOV.bodycam,
    };
  }

  private dronePose(track: Track, target: string, t: number, options: PoseOptions): CameraPose {
    const d = this.drone;
    const { world } = this.scene;
    const subject = (): Subject => ({
      focus: (at) => focusOn(world, track.samples, at, FOCUS),
      yaw: (at) => heading(track.samples, at) + d.yaw,
      pitch: d.pitch,
      pitchMin: DRONE_LIMITS.pitchMin,
      pitchMax: DRONE_LIMITS.pitchMax,
      distance: d.distance,
      ways: (at) => this.waysOf(target, at),
    });
    return this.orbit(`drone|${target}`, subject, t, options, FOV.drone, (yaw, pitch) => {
      d.yaw = normYaw(yaw - heading(track.samples, t));
      d.pitch = clamp(pitch, DRONE_LIMITS.pitchMin, DRONE_LIMITS.pitchMax);
      return d.pitch;
    });
  }

  private markerPose(t: number, options: PoseOptions): CameraPose {
    const m = this.marker;
    if (m.orbit) {
      const o = m.orbit;
      const yaw = o.yaw0 + (options.still ? 0 : ((t - o.t0) / 1000) * o.degPerSecond);
      const dir = facing(yaw, m.pitch);
      const position: Vec3 = [
        o.center[0] - dir[0] * m.distance,
        o.center[1] - dir[1] * m.distance,
        o.center[2] - dir[2] * m.distance,
      ];
      return { position, yaw: normYaw(yaw), pitch: m.pitch, roll: 0, fov: FOV.marker };
    }
    const subject = (): Subject => ({
      focus: (at) => this.focusFor(m.target, m.point, at),
      yaw: () => m.yaw,
      pitch: m.pitch,
      pitchMin: -80,
      pitchMax: 85,
      distance: m.distance,
      ways: (at) => (m.point ? [] : this.waysOf(m.target, at)),
    });
    const what = m.point ? m.point.join(',') : m.target;
    return this.orbit(`marker|${what}`, subject, t, options, FOV.marker, (yaw, pitch) => {
      m.yaw = normYaw(yaw);
      m.pitch = clamp(pitch, -80, 85);
      return m.pitch;
    });
  }

  /** Two places on the way of a figure, right behind and right ahead of it. */
  private waysOf(target: string | null, t: number): Vec3[] {
    const name = target === 'item' ? this.scene.holderAt(t) : target;
    const track = name ? this.scene.tracks.get(name) : undefined;
    if (!track) return [];
    return [-TIGHT, TIGHT].map((blocks) =>
      alongWay(this.scene.world, track.samples, t, blocks, FOCUS + 0.25),
    );
  }

  /** Drone and marker camera: the plan, the mouse and the distance. */
  private orbit(
    what: string,
    subject: () => Subject,
    t: number,
    options: PoseOptions,
    fov: number,
    turnTo: (yaw: number, pitch: number) => number,
  ): CameraPose {
    const planner = this.planner;
    const key = `${what}|${this.cuts}`;
    if (this.planned !== key) {
      this.planned = key;
      planner.reset();
      this.shown = null;
      this.zoom = null;
      this.heldUntil = 0;
    }
    planner.aim(subject());
    if (this.pull) {
      const from = this.shown ?? planner.at(t);
      const yaw = from.yaw + this.pull.yaw;
      const pitch = turnTo(yaw, from.pitch + this.pull.pitch);
      this.pull = null;
      this.heldUntil = options.now + HOLD_MS;
      planner.aim(subject());
      planner.hold(t, yaw, pitch);
    } else if (this.shown && options.now < this.heldUntil) planner.hold(t, this.shown.yaw, this.shown.pitch);
    const view = planner.at(t);
    this.shown = { yaw: view.yaw, pitch: view.pitch };

    const { distance } = subject();
    if (this.zoom === null || options.still) this.zoom = distance;
    else this.zoom += (distance - this.zoom) * (1 - Math.exp(-Math.min(100, options.dtMs) / ZOOM_MS));
    if (Math.abs(distance - this.zoom) < 0.01) this.zoom = distance;
    this.zooming = this.zoom !== distance;

    const dir = facing(view.yaw, view.pitch);
    const reach = Math.min(view.room, this.zoom);
    const [x, y, z] = view.focus;
    let position: Vec3 = [x - dir[0] * reach, y - dir[1] * reach, z - dir[2] * reach];
    let look = { yaw: normYaw(view.yaw), pitch: view.pitch };
    for (const { point, part } of view.aside) {
      if (part === 0) continue;
      const [px, py, pz] = position;
      position = [px + (point[0] - px) * part, py + (point[1] - py) * part, pz + (point[2] - pz) * part];
      look = lookAngles(position, view.focus);
    }
    return { position, ...look, roll: 0, fov };
  }
}
