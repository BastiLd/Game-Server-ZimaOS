// The replay engine (PLAN 11.5 to 11.8): playback, auto-direction, cameras, markers and the
// witness radar. It knows nothing about three.js; the canvas reads its state every frame and
// the window reads the store. (Opus 5.5)
import { createStore, type StoreApi } from 'zustand/vanilla';
import type {
  DirectorCue,
  ReplayCameraName,
  ReplayData,
  ReplayEvent,
  ReplayFilter,
  Vec3,
} from '@/data/types';
import { de } from '@/i18n/de';
import { CameraRig, type CameraPose } from './cameras/rig';
import { buildChoreography, poseAt, type Gait, type Track } from './choreo/generate';
import { computeRadar, fixedRadar, type RadarRow } from './choreo/radar';
import { cueAt, eyeOf, itemAt, itemDrawPos, sceneAt, type SceneState } from './choreo/state';
import { clockText } from './choreo/time';
import type { ReplayWindow } from './choreo/window';
import type { BuildReport, BuiltWorld } from './world/build';
import { generateWorld, type World } from './world/generate';
import { CHEST } from './world/layout';
import { computeLight, type LightField } from './world/light';
import type { MeshData } from './world/mesh';

export const LAYER_KEYS = ['N', 'T', 'C', 'V', 'E', 'I', 'R', 'S', 'G', 'H'] as const;
export type LayerKey = (typeof LAYER_KEYS)[number];
export const DEFAULT_LAYERS: Record<LayerKey, boolean> = {
  N: true,
  T: true,
  C: true,
  V: true,
  E: true,
  I: true,
  R: false,
  S: false,
  G: false,
  H: false,
};
export const CAMERAS: ReplayCameraName[] = ['pov', 'bodycam', 'drone', 'free', 'marker'];
export const SPEEDS = [0.25, 0.5, 1, 2, 4, 8] as const;
export const TICK_MS = 50;
export const MAX_MARKERS = 20;
export const CUT_RANGE = { min: -12, max: 76 } as const;
export type PanelTab = 'events' | 'witnesses' | 'players' | 'markers' | 'info' | 'world';
export type RadarRef = 'take' | 'drop' | 'now';

export interface Marker {
  id: string;
  name: string;
  t: number;
  position: Vec3;
  color: string;
  own: boolean;
}

export interface ReplayUi {
  t: number;
  from: number;
  to: number;
  playing: boolean;
  speed: number;
  slowmo: boolean;
  ended: boolean;
  loop: [number, number] | null;
  loopOn: boolean;
  camera: ReplayCameraName;
  target: string;
  xray: boolean;
  cutY: number;
  auto: boolean;
  night: boolean;
  hud: boolean;
  /** (Opus 5.5) Mini map at the bottom right (P2, key K). */
  minimap: boolean;
  layers: Record<LayerKey, boolean>;
  markers: Marker[];
  hidden: string[];
  tab: PanelTab;
  filter: ReplayFilter | 'all';
  radarRef: RadarRef;
  notice: { text: string; id: number } | null;
  capture: boolean;
  freeSpeed: number;
  /** Counts the camera cuts; the canvas fades on a change. */
  cut: number;
}

/** Values of the HUD that change every frame, published about ten times a second. */
export interface ReplayLive {
  /** Camera position, yaw and pitch. */
  camera: { position: Vec3; yaw: number; pitch: number };
  /** Pose of the target (null outside the scene). */
  target: { x: number; y: number; z: number; yaw: number; pitch: number; gait: Gait } | null;
  lost: boolean;
  fps: number;
  /** Block under the mouse pointer. */
  cursor: Vec3 | null;
}

export type ReplaySound = 'click' | 'bodycam' | 'recBeep' | 'xrayOn' | 'xrayOff' | 'mark' | 'lockdown';

export interface EngineHooks {
  /** A picture of the last frame for the cross-fade; resolves once it is taken. */
  snapshot: (ms: number) => Promise<void>;
  invalidate: () => void;
}

const SLOWMO_MS = 1500;
const SLOWMO_SPEED = 0.25;
const NOTICE_MS = 3000;
/** (Opus 5.5) The very quiet REC beep of the bodycam while it records (PLAN 7). */
const REC_BEEP_MS = 30000;

/** Order of the targets for Tab (PLAN 11.6). */
export function targetOrder(data: ReplayData): string[] {
  return data.figures.filter((figure) => figure.inScene).map((figure) => figure.name);
}

const PIN_KINDS = new Set<ReplayEvent['kind']>([
  'take',
  'mine',
  'tripwire',
  'lamp',
  'lever',
  'door',
  'drop',
  'pickup',
  'lockdown',
  'teleport',
  'destroy',
]);

const PIN_COLORS: Partial<Record<ReplayFilter, string>> = {
  item: '#4fd8ff',
  trap: '#ffb347',
  lockdown: '#ff4d4d',
};

export interface FigureView {
  name: string;
  pose: ReturnType<typeof poseAt>;
}

export class ReplayEngine {
  readonly world: World;
  readonly field: LightField;
  /**
   * (Opus 5.5) Round after stage 10, part C: meshes and report of a world built from a
   * vaultscene (null: the diorama from the seed, meshed by the scene itself).
   */
  readonly meshes: MeshData[] | null;
  readonly report: BuildReport | null;
  /** Height range of the X-ray cut: the bounds of this world. */
  readonly cutRange: { min: number; max: number };
  readonly tracks: Map<string, Track>;
  readonly cameras: CameraRig;
  readonly store: StoreApi<ReplayUi>;
  readonly live: StoreApi<ReplayLive> = createStore<ReplayLive>(() => ({
    camera: { position: [0, 0, 0], yaw: 0, pitch: 0 },
    target: null,
    lost: false,
    fps: 0,
    cursor: null,
  }));
  /** Frames drawn so far (the checks wait for them). */
  frames = 0;
  readonly pins: Marker[];
  readonly targets: string[];
  readonly keys = new Set<string>();
  readonly timings: { world: number; light: number; choreo: number };
  quality = 'high';
  still = false;
  private hooks: EngineHooks | null = null;
  private readonly sound: (sound: ReplaySound) => void;
  private cueIndex = -1;
  private noticeTimer = 0;
  private ownCount = 0;
  private radarCache: { key: string; rows: RadarRow[] } | null = null;
  private sceneCache: { t: number; state: SceneState } | null = null;
  /** Last pose of the camera (the canvas sets it). */
  pose: CameraPose | null = null;
  private now = 0;
  /** (Opus 5.5) Real playback time with camera 2 since the last REC beep. */
  private recMs = 0;

  constructor(
    readonly data: ReplayData,
    window: ReplayWindow,
    options: {
      camera?: ReplayCameraName;
      auto: boolean;
      still: boolean;
      play?: (sound: ReplaySound) => void;
      /** A world built from a vaultscene (loadScene); without it the generator runs. */
      built?: BuiltWorld;
    },
  ) {
    this.sound = options.play ?? (() => undefined);
    const t0 = performance.now();
    const built = options.built ?? null;
    this.world = built ? built.world : generateWorld(data.seed);
    const t1 = performance.now();
    this.field = built ? built.field : computeLight(this.world);
    const t2 = performance.now();
    this.meshes = built ? built.meshes : null;
    this.report = built ? built.report : null;
    this.cutRange = { min: this.world.bounds.y0, max: this.world.bounds.y1 };
    this.tracks = buildChoreography(data, this.world);
    const t3 = performance.now();
    this.timings = { world: t1 - t0, light: t2 - t1, choreo: t3 - t2 };
    this.still = options.still;
    this.targets = targetOrder(data);
    this.cameras = new CameraRig({
      tracks: this.tracks,
      world: this.world,
      itemAt: (t) => itemDrawPos(data, this.tracks, t),
      chest: CHEST,
    });
    this.pins = data.events
      .filter((event) => PIN_KINDS.has(event.kind) && event.position)
      .map((event) => ({
        id: event.id,
        name: de.replay.events[event.kind],
        t: event.t,
        position: event.position as Vec3,
        color: PIN_COLORS[event.filter] ?? '#ffffff',
        own: false,
      }));
    const auto = options.auto && !options.still;
    this.store = createStore<ReplayUi>(() => ({
      t: window.at,
      from: window.from,
      to: window.to,
      playing: false,
      speed: 1,
      slowmo: false,
      ended: false,
      loop: null,
      loopOn: false,
      camera: options.camera ?? 'marker',
      target: this.targets[0] ?? '',
      xray: false,
      cutY: this.cutRange.max,
      auto,
      night: false,
      hud: true,
      minimap: false,
      layers: { ...DEFAULT_LAYERS },
      markers: [],
      hidden: [],
      tab: 'events',
      filter: 'all',
      radarRef: 'now',
      notice: null,
      capture: false,
      freeSpeed: this.cameras.free.speed,
      cut: 0,
    }));
    if (auto) this.applyDirector(true);
    else if (!options.camera) this.cameras.setMarker({ target: 'chest', distance: 6 });
  }

  get ui(): ReplayUi {
    return this.store.getState();
  }

  private set(patch: Partial<ReplayUi>): void {
    this.store.setState(patch);
    this.hooks?.invalidate();
  }

  attach(hooks: EngineHooks | null): void {
    this.hooks = hooks;
  }

  dispose(): void {
    window.clearTimeout(this.noticeTimer);
    this.hooks = null;
  }

  // ---------------------------------------------------------------- time

  /** Replaces the window (new parameters of openReplay). */
  setWindow(window: ReplayWindow, options: { camera?: ReplayCameraName; auto: boolean }): void {
    this.set({
      from: window.from,
      to: window.to,
      t: window.at,
      playing: false,
      ended: false,
      loop: null,
      loopOn: false,
      auto: options.auto && !this.still,
    });
    if (options.camera) this.setCamera(options.camera, { manual: false, instant: true });
    this.cueIndex = -1;
    this.cameras.snap();
    if (this.ui.auto) this.applyDirector(true);
  }

  play(): void {
    const ui = this.ui;
    if (ui.playing) return;
    const t = ui.t >= ui.to ? ui.from : ui.t;
    this.set({ playing: true, ended: false, t });
  }

  pause(): void {
    if (this.ui.playing) this.set({ playing: false });
  }

  toggle(): void {
    if (this.ui.playing) this.pause();
    else this.play();
  }

  /** Jump or scrub: no event sounds, the cue before the time applies (PLAN 11.6). */
  seek(t: number): void {
    const ui = this.ui;
    const clamped = Math.max(ui.from, Math.min(ui.to, t));
    this.set({ t: clamped, ended: false });
    this.cameras.snap();
    if (ui.auto) this.applyDirector(true);
  }

  step(ms: number): void {
    this.seek(this.ui.t + ms);
  }

  /** `[` and `]`: previous or next event in the window. */
  jumpEvent(direction: 1 | -1): void {
    const { t, from, to } = this.ui;
    const list = this.data.events.filter((event) => event.t >= from && event.t <= to);
    const next =
      direction > 0
        ? list.find((event) => event.t > t + 1)
        : [...list].reverse().find((event) => event.t < t - 1);
    if (next) this.seek(next.t);
  }

  setSpeed(speed: number): void {
    this.set({ speed });
  }

  setSlowmo(on: boolean): void {
    this.set({ slowmo: on });
  }

  setLoop(loop: [number, number] | null): void {
    if (!loop) {
      this.set({ loop: null, loopOn: false });
      return;
    }
    const a = Math.max(this.ui.from, Math.min(loop[0], loop[1]));
    const b = Math.min(this.ui.to, Math.max(loop[0], loop[1]));
    if (b - a < 100) return;
    this.set({ loop: [a, b], loopOn: true });
  }

  toggleLoop(): void {
    if (this.ui.loop) this.set({ loopOn: !this.ui.loopOn });
  }

  /** Effective playback speed with the auto slow motion. */
  effectiveSpeed(t: number): number {
    const ui = this.ui;
    if (!ui.slowmo || this.still || ui.speed <= SLOWMO_SPEED) return ui.speed;
    let nearest = Number.POSITIVE_INFINITY;
    for (const event of this.data.events) if (event.key) nearest = Math.min(nearest, Math.abs(event.t - t));
    if (nearest >= SLOWMO_MS) return ui.speed;
    const w = 1 - nearest / SLOWMO_MS;
    const s = w * w * (3 - 2 * w);
    return ui.speed + (SLOWMO_SPEED - ui.speed) * s;
  }

  /**
   * One frame: advances the time while playing and moves the cameras. Returns true while
   * something still moves (the canvas then asks for the next frame).
   */
  frame(dtMs: number, now: number): boolean {
    this.now = now;
    const ui = this.ui;
    const dt = Math.min(100, Math.max(0, dtMs));
    let busy = false;
    if (ui.camera === 'free' && this.cameras.moveFree({ keys: this.keys }, dt)) {
      busy = true;
      if (ui.auto) this.autoOff();
    }
    if (this.cameras.flying) busy = true;
    if (ui.camera === 'marker' && this.cameras.marker.orbit && !this.still) busy = true;
    if (!ui.playing) return busy;
    busy = true;
    // (Opus 5.5) The bodycam beeps every 30 s while it records (wall clock, not replay time).
    if (ui.camera === 'bodycam') {
      this.recMs += dt;
      if (this.recMs >= REC_BEEP_MS) {
        this.recMs -= REC_BEEP_MS;
        this.sound('recBeep');
      }
    } else this.recMs = 0;
    const before = ui.t;
    let t = before + dt * this.effectiveSpeed(before);
    const patch: Partial<ReplayUi> = {};
    if (ui.loop && ui.loopOn && t >= ui.loop[1]) {
      t = ui.loop[0];
      this.cameras.snap();
    } else if (t >= ui.to) {
      t = ui.to;
      patch.playing = false;
      patch.ended = true;
      busy = false;
    }
    if (t > before) this.crossed(before, t);
    patch.t = t;
    this.store.setState(patch);
    if (ui.auto) this.applyDirector(false);
    return busy;
  }

  /** Event sounds fire only while playback crosses the mark (PLAN 11.7). */
  private crossed(a: number, b: number): void {
    for (const event of this.data.events) {
      if (event.t <= a || event.t > b) continue;
      if (event.kind === 'lockdown') this.sound('lockdown');
    }
  }

  // ---------------------------------------------------------------- direction

  private autoOff(): void {
    if (!this.ui.auto) return;
    this.set({ auto: false });
    this.notice(de.replay.notices.autoOff);
  }

  toggleAuto(): void {
    if (this.ui.auto) {
      this.set({ auto: false });
      this.notice(de.replay.notices.autoOff);
    } else {
      this.set({ auto: true });
      this.notice(de.replay.notices.autoOn);
      this.applyDirector(true);
    }
  }

  /** Applies the cue in force; `force` also when it did not change. */
  private applyDirector(force: boolean): void {
    const t = this.ui.t;
    const cue = cueAt(this.data.director, t);
    if (!cue) return;
    const index = this.data.director.indexOf(cue);
    if (!force && index === this.cueIndex) return;
    const first = this.cueIndex === -1;
    this.cueIndex = index;
    this.applyCue(cue, { fade: force || first ? 0 : 120 });
  }

  private applyCue(cue: DirectorCue, options: { fade: number }): void {
    const apply = (): void => {
      const patch: Partial<ReplayUi> = { camera: cue.camera, xray: cue.xray ?? false };
      if (cue.target && cue.target !== 'chest' && cue.target !== 'item') patch.target = cue.target;
      if (cue.camera === 'marker') {
        if (cue.orbit) this.cameras.setOrbit(cue.orbit, cue.t);
        else
          this.cameras.setMarker({
            target: cue.target ?? this.ui.target,
            point: null,
            distance: cue.distance ?? 6,
            yaw: cue.target === 'chest' ? 160 : 150,
            pitch: 28,
          });
      } else if (cue.camera === 'free' && cue.pose) {
        this.cameras.setFree(cue.pose);
      } else if (cue.camera === 'drone') {
        const d = this.cameras.drone;
        d.yaw = 0;
        if (cue.distance) d.distance = Math.hypot(cue.distance, cue.distance * (2.4 / 5.5));
        else d.distance = Math.hypot(2.4, 5.5);
        d.pitch = (Math.atan2(2.4, 5.5) * 180) / Math.PI;
      }
      this.cameras.snap();
      this.set({ ...patch, cut: this.ui.cut + 1 });
    };
    const ms = this.still ? 0 : options.fade;
    if (this.ui.playing && options.fade > 0) this.sound('bodycam');
    if (ms > 0 && this.hooks) void this.hooks.snapshot(ms).then(apply);
    else apply();
  }

  // ---------------------------------------------------------------- cameras

  /**
   * Switches the camera. A manual switch turns the auto-direction off and fades 250 ms
   * (0 ms with reduced motion); `instant` skips the fade (checks, new window).
   */
  setCamera(
    camera: ReplayCameraName,
    options: {
      manual?: boolean;
      instant?: boolean;
      target?: string;
      distance?: number;
      xray?: boolean;
      position?: Vec3;
      lookAt?: Vec3;
      yaw?: number;
      pitch?: number;
    } = {},
  ): void {
    const manual = options.manual ?? true;
    if (manual) this.autoOff();
    const apply = (): void => {
      const ui = this.ui;
      const patch: Partial<ReplayUi> = { camera, cut: ui.cut + 1 };
      if (options.target && options.target !== 'item' && options.target !== 'chest')
        patch.target = options.target;
      if (options.xray !== undefined) patch.xray = options.xray;
      if (camera === 'free') {
        if (options.position)
          this.cameras.setFree({
            position: options.position,
            lookAt: options.lookAt,
            yaw: options.yaw,
            pitch: options.pitch,
          });
        else if (ui.camera !== 'free') this.cameras.freeFromLast();
      }
      if (camera === 'marker') {
        this.cameras.setMarker({
          target: options.target ?? (ui.camera === 'marker' ? this.cameras.marker.target : ui.target),
          point: options.lookAt ?? null,
          distance: options.distance,
          yaw: options.yaw,
          pitch: options.pitch,
        });
      }
      if (camera === 'drone' && options.distance) this.cameras.drone.distance = options.distance;
      if (camera !== 'free') this.set({ capture: false });
      this.cameras.snap();
      this.set(patch);
    };
    // (Opus 5.5) Every switch beeps (PLAN 7: "Bodycam an, Kamerawechsel"), also while paused;
    // only the programmatic switches (`instant`) stay silent.
    if (this.ui.camera !== camera && !options.instant) this.sound('bodycam');
    const ms = options.instant || this.still ? 0 : 250;
    if (ms > 0 && this.hooks && this.ui.camera !== camera) void this.hooks.snapshot(ms).then(apply);
    else apply();
  }

  /** Tab: the next figure (camera 5 also the item while it is in the scene). */
  nextTarget(): void {
    const ui = this.ui;
    this.autoOff();
    const list = [...this.targets];
    const item = itemAt(this.data, this.tracks, ui.t);
    if (ui.camera === 'marker' && item.state !== 'destroyed' && item.state !== 'chest') list.push('item');
    const current = ui.camera === 'marker' ? (this.cameras.marker.target ?? ui.target) : ui.target;
    const next = list[(list.indexOf(current) + 1) % list.length] ?? list[0] ?? ui.target;
    if (ui.camera === 'marker') {
      this.cameras.startFly(this.now);
      this.cameras.setMarker({ target: next, point: null });
    }
    this.cameras.snap();
    this.set(next === 'item' ? { cut: ui.cut } : { target: next });
  }

  /** "POV", "Drohne" and "Fokus" of a player card. */
  follow(name: string, camera: ReplayCameraName): void {
    this.autoOff();
    this.set({ target: name });
    if (camera === 'marker') {
      this.cameras.startFly(this.now);
      this.setCamera('marker', { target: name, instant: true });
    } else this.setCamera(camera, { target: name });
  }

  dragView(dx: number, dy: number): void {
    const camera = this.ui.camera;
    if (camera === 'pov' || camera === 'bodycam') return;
    if (camera !== 'free' || this.ui.capture) this.autoOff();
    this.cameras.drag(camera, dx, dy);
    this.hooks?.invalidate();
  }

  wheelView(delta: number): void {
    const camera = this.ui.camera;
    if (camera === 'pov' || camera === 'bodycam') return;
    this.autoOff();
    this.cameras.wheel(camera, delta);
    if (camera === 'free') this.set({ freeSpeed: this.cameras.free.speed });
    this.hooks?.invalidate();
  }

  setQuality(level: string): void {
    this.quality = level;
  }

  /** Asks the canvas for a frame (flight keys of the free camera). */
  poke(): void {
    this.hooks?.invalidate();
  }

  setCapture(on: boolean): void {
    if (this.ui.capture !== on) this.set({ capture: on });
    if (!on) this.keys.clear();
  }

  /** Flies the marker camera to a point (double click, "Hinfliegen"). */
  flyTo(position: Vec3, distance = 6): void {
    this.autoOff();
    this.cameras.startFly(this.now);
    if (this.ui.camera !== 'marker') this.setCamera('marker', { instant: true, manual: true });
    this.cameras.setMarker({ target: null, point: [position[0], position[1] + 0.5, position[2]], distance });
    this.set({ cut: this.ui.cut });
  }

  // ---------------------------------------------------------------- view switches

  toggleXray(): void {
    const on = !this.ui.xray;
    this.set({ xray: on });
    this.sound(on ? 'xrayOn' : 'xrayOff');
    if (on && this.ui.camera !== 'free' && this.ui.camera !== 'marker')
      this.notice(de.replay.notices.xrayCameras);
  }

  /** The X-ray picture shows only in camera 4 and 5 (the button stays pressed). */
  get xrayShown(): boolean {
    const ui = this.ui;
    return ui.xray && (ui.camera === 'free' || ui.camera === 'marker');
  }

  setCut(y: number): void {
    this.set({ cutY: Math.max(this.cutRange.min, Math.min(this.cutRange.max, Math.round(y))) });
  }

  toggleNight(): void {
    this.set({ night: !this.ui.night });
  }

  toggleLayer(key: LayerKey): void {
    this.set({ layers: { ...this.ui.layers, [key]: !this.ui.layers[key] } });
  }

  toggleHud(): void {
    this.set({ hud: !this.ui.hud });
  }

  /** (Opus 5.5) Shows or hides the mini map (PLAN 11.7, P2). */
  toggleMinimap(): void {
    this.set({ minimap: !this.ui.minimap });
  }

  toggleFigure(name: string): void {
    const hidden = this.ui.hidden.includes(name)
      ? this.ui.hidden.filter((entry) => entry !== name)
      : [...this.ui.hidden, name];
    this.set({ hidden });
  }

  setTab(tab: PanelTab): void {
    this.set({ tab });
  }

  setFilter(filter: ReplayFilter | 'all'): void {
    this.set({ filter });
  }

  setRadarRef(radarRef: RadarRef): void {
    this.set({ radarRef });
  }

  notice(text: string): void {
    window.clearTimeout(this.noticeTimer);
    this.set({ notice: { text, id: (this.ui.notice?.id ?? 0) + 1 } });
    this.noticeTimer = window.setTimeout(() => this.store.setState({ notice: null }), NOTICE_MS);
  }

  // ---------------------------------------------------------------- markers

  /** M: an own marker at the position of the target. */
  addMarker(): void {
    const ui = this.ui;
    if (ui.markers.length >= MAX_MARKERS) {
      this.notice(de.replay.notices.markerFull);
      return;
    }
    const target = ui.camera === 'marker' ? (this.cameras.marker.target ?? ui.target) : ui.target;
    let position: Vec3;
    if (ui.camera === 'marker' && !this.cameras.marker.target) position = this.cameras.markerFocus(ui.t);
    else if (target === 'item') position = itemDrawPos(this.data, this.tracks, ui.t);
    else {
      const track = this.tracks.get(target);
      const pose = track ? poseAt(track.samples, ui.t) : null;
      position = pose ? [pose.x, pose.y, pose.z] : this.cameras.markerFocus(ui.t);
    }
    this.ownCount += 1;
    const name = de.replay.markers.own(this.ownCount);
    const marker: Marker = {
      id: `own-${this.ownCount}`,
      name,
      t: ui.t,
      position: [
        Math.round(position[0] * 100) / 100,
        Math.round(position[1] * 100) / 100,
        Math.round(position[2] * 100) / 100,
      ],
      color: '#f0c040',
      own: true,
    };
    this.set({ markers: [...ui.markers, marker] });
    this.sound('mark');
    this.notice(de.replay.notices.markerSet(name));
  }

  removeMarker(id: string): void {
    this.set({ markers: this.ui.markers.filter((marker) => marker.id !== id) });
  }

  renameMarker(id: string, name: string): void {
    this.set({ markers: this.ui.markers.map((marker) => (marker.id === id ? { ...marker, name } : marker)) });
  }

  /** Event pins in the window and the own markers. */
  allMarkers(): Marker[] {
    const { from, to, markers } = this.ui;
    return [...this.pins.filter((pin) => pin.t >= from && pin.t <= to), ...markers];
  }

  // ---------------------------------------------------------------- scene

  scene(t: number): SceneState {
    if (this.sceneCache?.t !== t) this.sceneCache = { t, state: sceneAt(this.data, this.tracks, t) };
    return this.sceneCache.state;
  }

  figure(name: string, t: number): ReturnType<typeof poseAt> | null {
    const track = this.tracks.get(name);
    return track ? poseAt(track.samples, t) : null;
  }

  /** Reference of the witness radar: point, eye and time. */
  radarReference(): { t: number; position: Vec3; eye: Vec3; exclude: string | null } {
    const ui = this.ui;
    if (ui.radarRef !== 'now') {
      const fixed = this.data.radarFixed.find((entry) => entry.id === ui.radarRef);
      if (fixed) {
        const p = fixed.position;
        // The chest is a block: its middle; the drop point lies on the floor.
        const point: Vec3 = ui.radarRef === 'take' ? [p[0] + 0.5, p[1] + 0.5, p[2] + 0.5] : p;
        return {
          t: fixed.t,
          position: point,
          eye: [point[0], point[1] + 0.5, point[2]],
          exclude: this.actorAt(ui.radarRef),
        };
      }
    }
    const pose = this.figure(ui.target, ui.t);
    if (pose && pose.inScene)
      return { t: ui.t, position: [pose.x, pose.y, pose.z], eye: eyeOf(pose), exclude: ui.target };
    const item = itemDrawPos(this.data, this.tracks, ui.t);
    return { t: ui.t, position: item, eye: item, exclude: null };
  }

  private actorAt(ref: 'take' | 'drop'): string | null {
    return this.data.events.find((event) => event.kind === ref)?.actor ?? null;
  }

  /** Rows of the witness radar for the chosen reference. */
  radar(): RadarRow[] {
    const ui = this.ui;
    const key = ui.radarRef === 'now' ? `now:${ui.target}:${Math.round(ui.t / 100)}` : ui.radarRef;
    if (this.radarCache?.key === key) return this.radarCache.rows;
    const rows =
      ui.radarRef === 'now'
        ? computeRadar(this.data, this.tracks, this.world, this.radarReference())
        : fixedRadar(this.data, ui.radarRef, this.tracks);
    this.radarCache = { key, rows };
    return rows;
  }

  // ---------------------------------------------------------------- checks

  /** `window.__replay.getState()` (PLAN 11.10). */
  getState(): Record<string, unknown> {
    const ui = this.ui;
    const t = ui.t;
    const figures: Record<
      string,
      { position: Vec3; yaw: number; pitch: number; gait: Gait; inScene: boolean }
    > = {};
    for (const [name, track] of this.tracks) {
      const pose = poseAt(track.samples, t);
      figures[name] = {
        position: [pose.x, pose.y, pose.z],
        yaw: pose.yaw,
        pitch: pose.pitch,
        gait: pose.gait,
        inScene: pose.inScene,
      };
    }
    const item = itemAt(this.data, this.tracks, t);
    const scene = this.scene(t);
    return {
      t,
      time: clockText(t),
      from: ui.from,
      to: ui.to,
      playing: ui.playing,
      speed: ui.speed,
      camera: ui.camera,
      target: ui.camera === 'marker' ? (this.cameras.marker.target ?? ui.target) : ui.target,
      xray: ui.xray,
      xrayShown: this.xrayShown,
      auto: ui.auto,
      layers: { ...ui.layers },
      quality: this.quality,
      figures,
      item: { state: item.state, holder: item.holder, slot: item.slot, pos: item.pos },
      door: scene.door,
      lamp: scene.lamp ? 'on' : 'off',
      cameraPose: this.pose,
      signalLost: this.cameras.lost,
    };
  }
}
