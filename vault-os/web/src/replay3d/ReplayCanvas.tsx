'use client';

// The WebGL side of REPLAY.exe (PLAN 11.2, 11.9, 12): one R3F canvas with frameloop
// "demand". Every frame runs the engine, places the camera, moves the scene and projects
// the screen labels into a pool of at most twelve HTML elements. (Opus 5.5)
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { NoToneMapping, PCFShadowMap, type PerspectiveCamera, Vector3, type WebGLRenderer } from 'three';
import { useStore } from 'zustand';
import type { ThemeName } from '@/config/brand';
import type { Vec3 } from '@/data/types';
import { PostChain } from '@/theme/gfx/post/chains';
import { GFX_PROFILES } from '@/theme/gfx/profiles';
import { QUALITY_SPECS, type QualitySpec } from '@/theme/gfx/quality';
import { precompile } from '@/theme/gfx/compile';
import { watchContext } from '@/theme/gfx/context';
import { debugMode, frameDone, registerCanvas } from '@/theme/gfx/registry';
import { lineOfSight } from './choreo/radar';
import type { ReplayEngine } from './engine';
import h from './hud/hud.module.css';
import { type MeterMode, QualityMeter } from '@/theme/gfx/autoQuality';
import { ReplayScene, type SceneLabel, type SceneLevel } from './scene';
import { textures } from '@/textures';
import { itemPicture } from '@/textures/draw';
import { TILE_SOURCES } from '@/textures/map';

export interface ReplayCanvasProps {
  engine: ReplayEngine;
  theme: ThemeName;
  level: SceneLevel;
  still: boolean;
  /** False while the window is minimized or the tab is hidden: nothing is drawn. */
  visible: boolean;
  /** (Opus 5.5) The window is the active one: only then does the idle watercolor wobble run. */
  active: boolean;
  /** (Opus 5.5) What the frame meter of the auto quality may do (PLAN 12.8). */
  meter: MeterMode;
  /** Element that holds the label pool (above the canvas). */
  labels: RefObject<HTMLDivElement | null>;
  onReady: (info: { meshMs: number; triangles: number }) => void;
  /** (Opus 5.6) Canvas over the picture: the last frame of the old camera fades out on it. */
  cover: RefObject<HTMLCanvasElement | null>;
  onContext: (lost: boolean) => void;
}

const RAD = Math.PI / 180;
const MAX_LABELS = 12;
const LIVE_MS = 100;
/** A single mouse move of more pixels than this is an error of the browser. */
const MOUSE_LEAP = 300;

/** Block hit by a ray from the camera (status bar coordinate under the pointer). */
function pick(engine: ReplayEngine, origin: Vector3, direction: Vector3): Vec3 | null {
  const world = engine.world;
  const p = origin.clone();
  const step = direction.clone().normalize().multiplyScalar(0.08);
  for (let i = 0; i < 2500; i += 1) {
    p.add(step);
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    const z = Math.floor(p.z);
    if (world.inside(x, y, z) && world.solid(x, y, z)) return [x, y, z];
  }
  return null;
}

/** The parts of the HUD that labels stay clear of. */
const HUD_BOXES = [
  ...[h.chip, h.card, h.compass, h.hotbar, h.banner, h.serverBanner, h.adminNotice].map(
    // A class with `composes` is a list; the first one is its own.
    (name) => `.${name?.split(' ')[0]}`,
  ),
  '[data-minimap]',
].join(', ');

class LabelPool {
  private readonly nodes: {
    root: HTMLDivElement;
    text: HTMLSpanElement;
    sub: HTMLSpanElement;
    key: string;
  }[] = [];
  private readonly sizes = new Map<string, [number, number]>();
  private boxes: [number, number, number, number][] = [];
  private boxesAt = -Infinity;

  constructor(private readonly host: HTMLDivElement) {
    for (let i = 0; i < MAX_LABELS; i += 1) {
      const root = document.createElement('div');
      root.className = h.label ?? '';
      root.hidden = true;
      const text = document.createElement('span');
      text.className = h.labelText ?? '';
      const sub = document.createElement('span');
      sub.className = h.labelSub ?? '';
      root.append(text, sub);
      host.append(root);
      this.nodes.push({ root, text, sub, key: '' });
    }
  }

  /** (Opus 5.6) Where the HUD and the minimap lie on the picture, measured four times a second. */
  private hudBoxes(): [number, number, number, number][] {
    const now = performance.now();
    if (now - this.boxesAt < 250) return this.boxes;
    this.boxesAt = now;
    const area = this.host.getBoundingClientRect();
    const scale = area.width / (this.host.offsetWidth || 1) || 1;
    this.boxes = [...(this.host.parentElement?.querySelectorAll(HUD_BOXES) ?? [])].map((element) => {
      const r = element.getBoundingClientRect();
      const [x, y] = [(r.left - area.left) / scale, (r.top - area.top) / scale];
      return [x, y, x + r.width / scale, y + r.height / scale];
    });
    return this.boxes;
  }

  place(
    entries: { label: SceneLabel; x: number; y: number; depth: number }[],
    size: { width: number; height: number },
  ): void {
    // (Opus 5.6) The HUD counts as placed, otherwise a name tag lies half under it.
    const placed = [...this.hudBoxes()];
    let used = 0;
    for (const { label, x, y } of entries) {
      if (used >= MAX_LABELS) break;
      // (Opus 5.6) A label is there completely or not at all, the edge of the picture cuts none.
      if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
      const node = this.nodes[used] as (typeof this.nodes)[number];
      const key = `${label.kind}|${label.text}|${label.sub ?? ''}`;
      if (node.key !== key) {
        node.key = key;
        node.text.textContent = label.text;
        node.sub.textContent = label.sub ?? '';
        node.sub.hidden = !label.sub;
        node.root.dataset.kind = label.kind;
        node.root.dataset.labelId = label.id;
        if (label.pin) node.root.dataset.pin = label.pin;
        else delete node.root.dataset.pin;
      }
      node.root.dataset.speaker = label.speaker ? 'true' : 'false';
      node.root.style.setProperty('--label-color', label.color);
      node.root.style.opacity =
        label.fade !== undefined && label.fade > 0.75 ? String(Math.max(0, (1 - label.fade) / 0.25)) : '1';
      node.root.hidden = false;
      let box = this.sizes.get(key);
      if (!box) {
        box = [node.root.offsetWidth, node.root.offsetHeight];
        if (box[0] > 0) this.sizes.set(key, box);
      }
      const [w, hgt] = box;
      let top = Math.max(2, y - hgt);
      const left = Math.max(2, Math.min(size.width - w - 2, x - w / 2));
      // Labels never overlap: a label that hits one placed before moves up.
      for (let tries = 0; tries < 4; tries += 1) {
        const hit = placed.find(([l, t, r, b]) => left < r && left + w > l && top < b && top + hgt > t);
        if (!hit) break;
        // Upwards, and below the other one where the picture ends.
        top = hit[1] - hgt - 2 >= 2 ? hit[1] - hgt - 2 : hit[3] + 2;
      }
      placed.push([left, top, left + w, top + hgt]);
      node.root.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      used += 1;
    }
    for (let i = used; i < this.nodes.length; i += 1) {
      const node = this.nodes[i] as (typeof this.nodes)[number];
      node.root.hidden = true;
    }
  }

  dispose(): void {
    for (const node of this.nodes) node.root.remove();
  }
}

const KIND_ORDER: Record<SceneLabel['kind'], number> = { name: 0, item: 1, chat: 2, effect: 3, pin: 4 };

/** Renderer settings of a theme and level (outside React: three.js objects are mutable). */
function configureRenderer(gl: WebGLRenderer, shadows: boolean): void {
  gl.localClippingEnabled = true;
  gl.toneMapping = NoToneMapping;
  gl.shadowMap.enabled = shadows;
  gl.shadowMap.type = PCFShadowMap;
  gl.shadowMap.needsUpdate = true;
}

/** The work of every frame, before and after the picture is drawn. */
class FrameDriver {
  xray = 0;
  ready = false;
  pending: { resolve: () => void; ms: number } | null = null;
  pool: LabelPool | null = null;
  cursor: { x: number; y: number } | null = null;
  private lastLive = 0;
  private fading: Animation | null = null;
  private readonly fps = { frames: 0, since: 0, value: 0 };
  private readonly v = new Vector3();
  private readonly dir = new Vector3();

  constructor(
    private readonly engine: ReplayEngine,
    private readonly rigs: ReplayScene,
  ) {}

  setPool(pool: LabelPool | null): void {
    this.pool = pool;
  }

  /** Time, camera and scene; true while something still moves. */
  before(
    camera: PerspectiveCamera,
    dtSeconds: number,
    look: { still: boolean; theme: ThemeName; level: SceneLevel },
  ): boolean {
    const engine = this.engine;
    const now = performance.now();
    const dt = dtSeconds * 1000;
    let busy = engine.frame(dt);
    const ui = engine.ui;
    // X-ray in and out in 300 ms (0 ms with reduced motion).
    const target = engine.xrayShown ? 1 : 0;
    if (this.xray !== target) {
      const step = look.still ? 1 : Math.min(1, dt / 300);
      this.xray = target > this.xray ? Math.min(1, this.xray + step) : Math.max(0, this.xray - step);
      busy = true;
    }
    const pose = engine.cameras.pose(ui.camera, ui.target, ui.t, {
      dtMs: dt,
      now,
      still: look.still,
    });
    engine.pose = pose;
    camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    camera.rotation.set(-pose.pitch * RAD, Math.PI - pose.yaw * RAD, pose.roll * RAD, 'YXZ');
    if (camera.fov !== pose.fov) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    this.rigs.update({
      t: ui.t,
      ui,
      pose,
      xray: this.xray,
      still: look.still,
      theme: look.theme,
      level: look.level,
    });
    return busy;
  }

  /**
   * (Opus 5.6) The cross-fade of a cut. The frame is copied right after it was drawn and lies
   * over the picture before the new camera draws; as an image it had to be decoded first, and
   * the new camera flashed up before the old one faded.
   */
  private fade(source: HTMLCanvasElement, cover: HTMLCanvasElement | null, ms: number): void {
    const context = cover?.getContext('2d');
    if (!cover || !context) return;
    if (cover.width !== source.width || cover.height !== source.height) {
      cover.width = source.width;
      cover.height = source.height;
    }
    context.drawImage(source, 0, 0);
    this.fading?.cancel();
    cover.hidden = false;
    const fading = cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms });
    this.fading = fading;
    fading.onfinish = () => {
      cover.hidden = true;
    };
  }

  /** Counters, the picture for the cross-fade, labels and the HUD values. */
  after(
    gl: WebGLRenderer,
    camera: PerspectiveCamera,
    size: { width: number; height: number },
    onReady: ReplayCanvasProps['onReady'],
    cover: HTMLCanvasElement | null,
  ): void {
    const engine = this.engine;
    frameDone('replay');
    engine.frames += 1;
    const ui = engine.ui;
    const now = performance.now();
    const f = this.fps;
    f.frames += 1;
    if (now - f.since >= 1000) {
      f.value = Math.round((f.frames * 1000) / Math.max(1, now - f.since));
      f.frames = 0;
      f.since = now;
    }
    if (!this.ready) {
      this.ready = true;
      onReady({ meshMs: this.rigs.meshTimeMs, triangles: this.rigs.triangles });
    }
    const done = this.pending;
    if (done) {
      this.pending = null;
      this.fade(gl.domElement, cover, done.ms);
      done.resolve();
    }

    // Screen labels (PLAN 11.2: projected every frame, at most twelve).
    if (this.pool) {
      const cam = camera.position;
      const entries: { label: SceneLabel; x: number; y: number; depth: number }[] = [];
      if (ui.hud) {
        for (const label of this.rigs.labels(ui.t, ui)) {
          const v = this.v.set(label.position[0], label.position[1], label.position[2]).project(camera);
          if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
          const depth = cam.distanceTo(this.dir.set(label.position[0], label.position[1], label.position[2]));
          if (depth > 90) continue;
          if (!label.through && lineOfSight(engine.world, [cam.x, cam.y, cam.z], label.position) !== 'clear')
            continue;
          entries.push({ label, x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height, depth });
        }
      }
      entries.sort((a, b) => KIND_ORDER[a.label.kind] - KIND_ORDER[b.label.kind] || a.depth - b.depth);
      this.pool.place(entries, size);
    }

    // HUD values about ten times a second.
    if (now - this.lastLive >= LIVE_MS) {
      this.lastLive = now;
      const target = engine.figure(ui.target, ui.t);
      let cursorAt: Vec3 | null = null;
      if (this.cursor) {
        const ndc = this.v.set(
          (this.cursor.x / size.width) * 2 - 1,
          -(this.cursor.y / size.height) * 2 + 1,
          0.5,
        );
        ndc.unproject(camera);
        const dir = ndc.sub(camera.position).normalize();
        cursorAt = pick(engine, camera.position, dir);
      }
      engine.live.setState({
        camera: {
          position: [...(engine.pose?.position ?? [0, 0, 0])],
          yaw: engine.pose?.yaw ?? 0,
          pitch: engine.pose?.pitch ?? 0,
        },
        target:
          target && target.inScene
            ? {
                x: target.x,
                y: target.y,
                z: target.z,
                yaw: target.yaw,
                pitch: target.pitch,
                gait: target.gait,
              }
            : null,
        lost: engine.cameras.lost,
        fps: f.value,
        cursor: cursorAt,
      });
    }
  }
}

interface StageProps extends Omit<ReplayCanvasProps, 'visible' | 'onContext'> {
  spec: QualitySpec;
}

function Stage({ engine, theme, level, spec, still, active, meter, labels, onReady, cover }: StageProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const size = useThree((state) => state.size);
  const camName = useStore(engine.store, (ui) => ui.camera);
  const night = useStore(engine.store, (ui) => ui.night);
  const lookRef = useRef({ theme, level });
  useEffect(() => {
    lookRef.current = { theme, level };
  }, [theme, level]);

  const [rigs] = useState(() => new ReplayScene(engine, engine.data.seed));
  useEffect(() => () => rigs.dispose(), [rigs]);
  const [driver] = useState(() => new FrameDriver(engine, rigs));
  // (Opus 5.5) Round after stage 10, part B: resource packs. Every change of the packs (order,
  // on/off, a decoded texture) repaints the atlases at once, without a reload.
  useEffect(() => {
    const store = textures();
    let seen = -1;
    const apply = () => {
      if (store.getVersion() === seen) return;
      seen = store.getVersion();
      rigs.applyTextures(itemPicture(store, 'iron_shovel'));
      invalidate();
    };
    for (const tile of Object.values(TILE_SOURCES)) tile?.keys.forEach((key) => store.resolve(key));
    apply();
    const unsubscribe = store.subscribe(apply);
    if (process.env.NODE_ENV === 'development')
      (window as unknown as { __replayAtlas?: unknown }).__replayAtlas = (t: ThemeName) =>
        rigs.materials.atlasCanvas(t);
    return () => {
      unsubscribe();
      if (process.env.NODE_ENV === 'development')
        delete (window as unknown as { __replayAtlas?: unknown }).__replayAtlas;
    };
  }, [rigs, invalidate]);
  useEffect(() => {
    const host = labels.current;
    if (!host) return;
    const created = new LabelPool(host);
    driver.setPool(created);
    return () => {
      driver.setPool(null);
      created.dispose();
    };
  }, [labels, driver]);

  useEffect(() => {
    const release = registerCanvas('replay', {
      gl,
      theme: () => lookRef.current.theme,
      quality: () => lookRef.current.level,
    });
    return () => release?.();
  }, [gl]);

  // Theme and level: materials, lights, fog and shadows in one go.
  useEffect(() => {
    const shadows = spec.shadows && level === 'high' && GFX_PROFILES[theme].shadows;
    configureRenderer(gl, shadows);
    rigs.applyLook(scene, theme, spec, level, shadows);
    precompile(gl, scene, camera);
    invalidate();
  }, [rigs, gl, scene, camera, theme, spec, level, invalidate]);

  useEffect(() => {
    const dpr = gl.getPixelRatio();
    rigs.setRenderSize(size.width * dpr, size.height * dpr);
    invalidate();
  }, [rigs, gl, size, theme, level, invalidate]);

  useEffect(() => {
    engine.attach({
      snapshot: (ms) =>
        new Promise<void>((resolve) => {
          const timer = window.setTimeout(() => {
            driver.pending = null;
            resolve();
          }, 250);
          driver.pending = {
            ms,
            resolve: () => {
              window.clearTimeout(timer);
              resolve();
            },
          };
          invalidate();
        }),
      invalidate: () => invalidate(),
    });
    const unsubscribe = engine.store.subscribe(() => invalidate());
    return () => {
      unsubscribe();
      engine.attach(null);
    };
  }, [engine, driver, invalidate]);

  // Input in the viewport: drag, wheel, the capture mode of the free camera, the pointer.
  useEffect(() => {
    const canvas = gl.domElement;
    let drag: { x: number; y: number } | null = null;
    const down = (event: PointerEvent): void => {
      if (event.button !== 0) return;
      const ui = engine.ui;
      if (ui.camera === 'free' && !ui.capture) {
        void canvas.requestPointerLock?.();
        return;
      }
      if (ui.camera === 'free' && ui.capture) {
        document.exitPointerLock?.();
        return;
      }
      drag = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      driver.cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      if (engine.ui.capture) {
        // (Opus 5.6) With a captured pointer Chrome on Windows now and then reports one move of
        // several hundred pixels that never happened; the view must not whip around with it.
        if (Math.abs(event.movementX) > MOUSE_LEAP || Math.abs(event.movementY) > MOUSE_LEAP) return;
        engine.cameras.drag('free', event.movementX, event.movementY);
        invalidate();
        return;
      }
      if (!drag) {
        invalidate();
        return;
      }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag = { x: event.clientX, y: event.clientY };
      engine.dragView(dx, dy);
    };
    const up = (event: PointerEvent): void => {
      drag = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    const leave = (): void => {
      driver.cursor = null;
      engine.live.setState({ cursor: null });
    };
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      engine.wheelView(event.deltaY);
    };
    const lock = (): void => engine.setCapture(document.pointerLockElement === canvas);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: false });
    document.addEventListener('pointerlockchange', lock);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('wheel', wheel);
      document.removeEventListener('pointerlockchange', lock);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    };
  }, [gl, engine, driver, invalidate]);

  // Watercolor poses run on twos: twelve frames a second also while nothing else moves.
  // (Opus 5.5) Only in the active window: ten open windows with a replay in the background
  // made dragging stutter on a software renderer, and a covered window should not draw.
  const profile = GFX_PROFILES[theme];
  useEffect(() => {
    if (!profile.onTwos || still || !active) return;
    const timer = window.setInterval(() => invalidate(), 1000 / 12);
    return () => window.clearInterval(timer);
  }, [profile.onTwos, still, active, invalidate]);

  // (Opus 5.5) Frame meter of the auto quality; theme switches and camera cuts pause it.
  const [meterRig] = useState(() => new QualityMeter('replay', meter, level));
  useEffect(() => meterRig.update(meter, level), [meterRig, meter, level]);
  useEffect(() => {
    meterRig.attach(gl.domElement);
    return () => meterRig.attach(null);
  }, [meterRig, gl]);
  useEffect(() => meterRig.pause(performance.now()), [meterRig, theme]);
  useEffect(
    () =>
      engine.store.subscribe((ui, before) => {
        if (ui.camera !== before.camera || ui.target !== before.target) meterRig.pause(performance.now());
      }),
    [engine, meterRig],
  );

  useFrame((state, delta) => {
    if (driver.before(state.camera as PerspectiveCamera, delta, { still, theme, level })) state.invalidate();
  }, -1);
  useFrame((state) => {
    if (meterRig.frame(performance.now())) state.invalidate();
  }, 3);
  useFrame((state) => {
    driver.after(state.gl, state.camera as PerspectiveCamera, state.size, onReady, cover.current);
  }, 2);

  return (
    <>
      <primitive object={rigs.root} />
      <PostChain
        key={`${theme}:${level}:${still ? 's' : 'm'}`}
        theme={theme}
        spec={spec}
        scene="replay"
        still={still}
        bodycam={{ on: camName === 'bodycam', night }}
      />
    </>
  );
}

export default function ReplayCanvas(props: ReplayCanvasProps) {
  const { theme, level, visible, onContext } = props;
  const spec = QUALITY_SPECS[level];
  const profile = GFX_PROFILES[theme];
  const [epoch, setEpoch] = useState(0);
  const debug = useMemo(() => debugMode(), []);
  const pixelFactor = profile.pixelFactor === null ? null : profile.pixelFactor + spec.pixelFactorExtra;
  const dpr =
    pixelFactor !== null
      ? 1 / pixelFactor
      : Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio, spec.dprMax);
  return (
    <Canvas
      key={epoch}
      frameloop={visible ? 'demand' : 'never'}
      dpr={dpr}
      shadows={false}
      gl={{ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: debug }}
      camera={{ fov: 62, near: 0.05, far: 1200, position: [150, 30, -40] }}
      style={{ imageRendering: pixelFactor !== null ? 'pixelated' : 'auto' }}
      onCreated={({ gl }) => watchContext(gl, onContext, () => setEpoch((value) => value + 1))}
    >
      <Stage {...props} spec={spec} />
    </Canvas>
  );
}
