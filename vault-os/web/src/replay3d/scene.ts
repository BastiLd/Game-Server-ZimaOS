// All three.js objects of the replay in one place (PLAN 11.3, 11.4, 12): the chunk meshes
// with their X-ray ghosts, the figures, the item, trace objects, sky, particles, overlay
// lines and the lights. `update` moves everything to the scene time. (Opus 5.5)
import {
  BufferGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  FogExp2,
  Group,
  HemisphereLight,
  LineSegments,
  type Material,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  type Scene,
  Uint32BufferAttribute,
  Vector3,
} from 'three';
import type { ThemeName } from '@/config/brand';
import type { Vec3 } from '@/data/types';
import { de } from '@/i18n/de';
import type { QualitySpec } from '@/theme/gfx/quality';
import { bodyYaw, pacing } from './cameras/follow';
import { type CameraPose, facing } from './cameras/rig';
import { actionProgress, drawnAt, EYE, poseAt, type Sample } from './choreo/generate';
import { lineOfSight } from './choreo/radar';
import { itemAt, itemDrawPos, type SceneState } from './choreo/state';
import type { LayerKey, ReplayEngine, ReplayUi } from './engine';
import { EffectsRig } from './fx/effects';
import { ReplayMaterials, SHIELD } from './fx/materials';
import { OverlayRig } from './fx/overlays';
import { createArmGeometry, createFigureGeometry, FigureRig, UNIT } from './players/figure';
import { createItemGeometry, paintItem, type PackItem } from './players/item';
import { cavityEdges } from './world/cavity';
import { CHUNK, HUT, LAMP } from './world/layout';
import { type MeshData, Mesher } from './world/mesh';
import { SkyRig } from './world/sky';
import { TraceRig } from './world/trace';

export type SceneLevel = 'high' | 'medium' | 'low';

interface Look {
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  moon: string;
  moonIntensity: number;
  fog:
    | { kind: 'exp'; color: string; density: number }
    | { kind: 'linear'; color: string; near: number; far: number };
  blockTint: string;
  torch: string;
  lava: string;
  self: string;
}

const LOOK: Record<ThemeName, Look> = {
  realistic: {
    hemiSky: '#7f95d8',
    hemiGround: '#2a2018',
    hemi: 0.9,
    moon: '#b6c6ff',
    moonIntensity: 0.9,
    fog: { kind: 'exp', color: '#1b2a55', density: 0.0065 },
    blockTint: '#ffb066',
    torch: '#ffad5c',
    lava: '#ff6a1a',
    self: '#ffd7a1',
  },
  watercolor: {
    hemiSky: '#fff1c4',
    hemiGround: '#9d8cf0',
    hemi: 1.6,
    moon: '#fff4c2',
    moonIntensity: 0.8,
    fog: { kind: 'linear', color: '#f6f0e4', near: 70, far: 240 },
    blockTint: '#ffd27a',
    torch: '#ffd27a',
    lava: '#f4a6c0',
    self: '#fff1c4',
  },
  pixel: {
    hemiSky: '#aaaaaa',
    hemiGround: '#555555',
    hemi: 1.3,
    moon: '#aaaaff',
    moonIntensity: 0.7,
    fog: { kind: 'linear', color: '#000000', near: 40, far: 80 },
    // (Opus 5.5) pale warm light: pure EGA yellow speckled every lit wall after the palette snap.
    blockTint: '#ffeeaa',
    torch: '#ffeeaa',
    lava: '#ff5555',
    self: '#ffffff',
  },
};

/** Point lights and particles per level (PLAN 12.8). */
const LEVEL: Record<
  SceneLevel,
  { lights: number; particles: number; selfLight: boolean; nearChunks: number | null }
> = {
  high: { lights: 8, particles: 300, selfLight: true, nearChunks: null },
  medium: { lights: 6, particles: 150, selfLight: true, nearChunks: null },
  low: { lights: 4, particles: 60, selfLight: false, nearChunks: 48 },
};

/** Columns of chunks with the trace places (ramp, tunnel, chamber, niche): drawn on "Niedrig" too. */
/**
 * The trace places stay visible on "Niedrig" whatever the distance: the mine, the tunnel and
 * the chamber. (Opus 5.5) Round after stage 10: chunk columns are aligned to world
 * coordinates, so the site is a box and every column touching it counts.
 */
const SITE_BOX = { x0: 136, x1: 168, z0: -32, z1: 0 };
const inSite = (cx: number, cz: number): boolean =>
  cx * CHUNK < SITE_BOX.x1 &&
  cx * CHUNK + CHUNK > SITE_BOX.x0 &&
  cz * CHUNK < SITE_BOX.z1 &&
  cz * CHUNK + CHUNK > SITE_BOX.z0;

interface ChunkMesh {
  data: MeshData;
  mesh: Mesh;
  ghost: Mesh;
  center: Vec3;
}

interface LightSource {
  position: Vec3;
  color: 'torch' | 'lava' | 'lamp' | 'self';
  intensity: number;
  distance: number;
  /** For the lamp: only while it is on. */
  when?: (state: SceneState) => boolean;
}

function geometryOf(data: MeshData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(data.normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(data.uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(data.colors, 3));
  geometry.setAttribute('aLight', new Float32BufferAttribute(data.light, 2));
  geometry.setIndex(new Uint32BufferAttribute(data.indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

const RAD = Math.PI / 180;

export interface FrameInput {
  t: number;
  ui: ReplayUi;
  pose: CameraPose;
  /** X-ray strength 0 to 1 (animated over 300 ms). */
  xray: number;
  still: boolean;
  theme: ThemeName;
  level: SceneLevel;
}

export class ReplayScene {
  readonly root = new Group();
  readonly materials: ReplayMaterials;
  readonly meshTimeMs: number;
  readonly triangles: number;
  private readonly chunks: ChunkMesh[] = [];
  private roof: ChunkMesh | null = null;
  private roofOpacity = 1;
  private readonly figures = new Map<string, FigureRig>();
  private readonly figureGeometry = createFigureGeometry();
  private readonly armGeometry = createArmGeometry();
  private readonly arm: Mesh;
  private readonly armItem: Mesh;
  private itemGeometry = createItemGeometry();
  private readonly item: Mesh;
  private readonly blobGeometry = new CircleGeometry(0.4, 12);
  private readonly blobMaterial = new MeshBasicMaterial({
    color: '#000000',
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  private readonly blobs = new Map<string, Mesh>();
  private readonly trace: TraceRig;
  private readonly sky: SkyRig;
  private readonly effects: EffectsRig;
  private readonly overlays: OverlayRig;
  private readonly cavity: LineSegments;
  private readonly cavityGeometry = new BufferGeometry();
  private readonly hemi = new HemisphereLight();
  private readonly moon = new DirectionalLight();
  private readonly pool: PointLight[] = [];
  private readonly sources: LightSource[] = [];
  private theme: ThemeName = 'realistic';
  private level: SceneLevel = 'high';
  private readonly colors = new Map<string, Color>();
  private readonly itemColor = new Color('#4fd8ff');

  constructor(
    private readonly engine: ReplayEngine,
    seed: number,
  ) {
    this.materials = new ReplayMaterials(seed);
    const start = performance.now();
    // (Opus 5.5) Round after stage 10, part C: a world built in the worker brings its meshes.
    const meshes = engine.meshes ?? new Mesher(engine.world, engine.field).build();
    this.meshTimeMs = performance.now() - start;
    let triangles = 0;
    for (const data of meshes) {
      triangles += data.faces * 2;
      const geometry = geometryOf(data);
      const mesh = new Mesh(geometry);
      const ghost = new Mesh(geometry);
      ghost.renderOrder = 2;
      ghost.visible = false;
      mesh.receiveShadow = data.kind !== 'lava';
      mesh.castShadow = data.band === 'surface' && data.kind !== 'lava';
      const box = geometry.boundingBox;
      const center: Vec3 = box
        ? [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2]
        : [0, 0, 0];
      const entry = { data, mesh, ghost, center };
      if (data.kind === 'roof') {
        this.roof = entry;
        mesh.renderOrder = 1;
      } else this.chunks.push(entry);
      this.root.add(mesh, ghost);
    }
    this.triangles = triangles;

    // Cavity outlines of the X-ray view.
    this.cavityGeometry.setAttribute('position', new Float32BufferAttribute(cavityEdges(engine.world), 3));
    this.cavity = new LineSegments(this.cavityGeometry);
    this.cavity.renderOrder = 3;
    this.cavity.visible = false;
    this.cavity.frustumCulled = false;
    this.root.add(this.cavity);

    // Figures (one skinned mesh each) and the pixel theme's blob shadows.
    for (const figure of engine.data.figures) {
      if (!figure.inScene) continue;
      const rig = new FigureRig(figure.name, this.figureGeometry, this.blobMaterial, this.blobMaterial);
      this.figures.set(figure.name, rig);
      this.root.add(rig.root);
      const blob = new Mesh(this.blobGeometry, this.blobMaterial);
      blob.rotation.x = -Math.PI / 2;
      blob.renderOrder = 1;
      this.blobs.set(figure.name, blob);
      this.root.add(blob);
    }
    paintItem(this.itemGeometry, 'realistic');
    this.item = new Mesh(this.itemGeometry);
    this.item.castShadow = true;
    this.root.add(this.item);
    // First-person arm of the POV camera with its own copy of the item.
    this.arm = new Mesh(this.armGeometry);
    this.arm.renderOrder = 5;
    this.arm.frustumCulled = false;
    this.armItem = new Mesh(this.itemGeometry);
    this.armItem.frustumCulled = false;
    this.arm.add(this.armItem);
    this.armItem.position.set(-1 * UNIT, -11 * UNIT, 0);
    this.armItem.rotation.set(-Math.PI / 2, Math.PI / 2, -0.6);
    this.root.add(this.arm);

    this.trace = new TraceRig(engine.world, engine.field, de.replay.sign);
    this.sky = new SkyRig([138, 40, -30], seed);
    this.effects = new EffectsRig(engine.data);
    this.overlays = new OverlayRig(engine.data, engine.tracks, engine.world.bounds);
    this.root.add(this.trace.root, this.sky.root, this.effects.root, this.overlays.root);

    // Lights: hemisphere, the moon and a pool of point lights for the nearest sources.
    this.moon.position.set(138 - 150 * 0.6, 40 + 170 * 0.6, -30 - 140 * 0.6);
    this.moon.target.position.set(138, 40, -30);
    const shadow = this.moon.shadow;
    shadow.camera.left = -52;
    shadow.camera.right = 52;
    shadow.camera.top = 52;
    shadow.camera.bottom = -52;
    shadow.camera.near = 1;
    shadow.camera.far = 400;
    shadow.bias = -0.0006;
    shadow.normalBias = 0.04;
    this.root.add(this.hemi, this.moon, this.moon.target);
    for (let i = 0; i < 8; i += 1) {
      const light = new PointLight('#ffffff', 0, 10, 2);
      this.pool.push(light);
      this.root.add(light);
    }
    for (const torch of engine.world.torches)
      this.sources.push({ position: torch.position, color: 'torch', intensity: 6, distance: 12 });
    this.sources.push({ position: [154, 12.2, -9.5], color: 'lava', intensity: 9, distance: 12 });
    this.sources.push({
      position: [LAMP[0] + 0.5, LAMP[1] + 0.5, LAMP[2] + 1.4],
      color: 'lamp',
      intensity: 5,
      distance: 9,
      when: (state) => state.lamp,
    });
  }

  /**
   * (Opus 5.5) Round after stage 10, part B: a resource pack changed. The atlases are
   * repainted and the dropped item takes the pack's iron shovel (or the own drawing again).
   */
  applyTextures(item: PackItem | null): void {
    this.materials.refreshAtlases();
    const old = this.itemGeometry;
    if (!item && !old.userData.pack) return;
    this.itemGeometry = createItemGeometry(item);
    paintItem(this.itemGeometry, this.theme);
    this.item.geometry = this.itemGeometry;
    this.armItem.geometry = this.itemGeometry;
    old.dispose();
  }

  /** Materials, lights, fog and limits of a theme and level (PLAN 12.7: in one frame). */
  applyLook(scene: Scene, theme: ThemeName, spec: QualitySpec, level: SceneLevel, shadows: boolean): void {
    this.theme = theme;
    this.level = level;
    const m = this.materials;
    const look = LOOK[theme];
    for (const chunk of this.chunks) {
      chunk.mesh.material = m.world(theme, { kind: chunk.data.kind });
      chunk.ghost.material = m.ghost(theme);
    }
    if (this.roof) {
      this.roof.mesh.material = m.world(theme, { kind: 'roof' });
      this.roof.ghost.material = m.ghost(theme);
    }
    this.cavity.material = m.cavity(theme);
    for (const figure of this.engine.data.figures) {
      const rig = this.figures.get(figure.name);
      if (!rig) continue;
      rig.setMaterial(m.figure(theme, figure.name, figure.skin));
      rig.silhouette.material = m.silhouette(theme, figure.role);
      this.colors.set(figure.name, new Color(SHIELD[theme][figure.role] ?? '#ffffff'));
    }
    for (const figure of this.engine.data.figures)
      if (!this.colors.has(figure.name))
        this.colors.set(figure.name, new Color(SHIELD[theme][figure.role] ?? '#ffffff'));
    this.itemColor.set(theme === 'pixel' ? '#55FFFF' : theme === 'watercolor' ? '#7fd6d0' : '#4fd8ff');
    paintItem(this.itemGeometry, theme);
    this.item.material = m.item(theme);
    this.armItem.material = m.item(theme);
    this.trace.applyMaterials({
      world: m.world(theme, { kind: 'trace' }),
      lampOn: m.glow(theme, theme === 'pixel' ? '#FFFF55' : '#ffd27a'),
      string: m.glow(theme, theme === 'pixel' ? '#AAAAAA' : '#d8d0c0'),
      signal: m.glow(theme, '#aa2020'),
      signalOn: m.glow(theme, '#ff3020'),
      torch: m.torch(theme),
    });
    this.overlays.applyMaterials({ lines: m.lines('depth', true), linesThrough: m.lines('through', false) });
    this.sky.applyTheme(theme);
    this.effects.applyTheme(theme);
    this.blobMaterial.color.set('#000000');
    for (const blob of this.blobs.values()) blob.visible = theme === 'pixel';
    m.shared.blockTint.value.set(look.blockTint);
    m.shared.blockGain.value = theme === 'watercolor' ? 0.9 : theme === 'pixel' ? 0.85 : 1.2; // (Opus 5.5) pixel 0.85

    this.hemi.color.set(look.hemiSky);
    this.hemi.groundColor.set(look.hemiGround);
    this.hemi.intensity = look.hemi;
    this.moon.color.set(look.moon);
    this.moon.intensity = look.moonIntensity;
    this.moon.castShadow = shadows;
    this.moon.shadow.mapSize.set(2048, 2048);
    this.moon.shadow.map?.dispose();
    this.moon.shadow.map = null;
    for (const chunk of this.chunks)
      chunk.mesh.castShadow = shadows && chunk.data.band === 'surface' && chunk.data.kind !== 'lava';
    for (const rig of this.figures.values()) rig.mesh.castShadow = shadows;

    scene.fog =
      look.fog.kind === 'exp'
        ? new FogExp2(look.fog.color, look.fog.density)
        : new Fog(look.fog.color, look.fog.near, look.fog.far);
    scene.background = new Color(look.fog.color);
    const limits = LEVEL[level];
    for (let i = 0; i < this.pool.length; i += 1) (this.pool[i] as PointLight).visible = i < limits.lights;
    this.effects.limit = limits.particles;
    void spec;
  }

  /** The pixel theme snaps vertices to the grid of the small picture. */
  setRenderSize(width: number, height: number): void {
    this.materials.setRenderSize(width, height);
  }

  /** Draws the frame at time t. */
  update(input: FrameInput): void {
    const { t, ui, pose, xray, still, theme } = input;
    const engine = this.engine;
    const state = engine.scene(t);
    const shared = this.materials.shared;
    const layers = ui.layers;
    const ownView = ui.camera === 'pov' || ui.camera === 'bodycam';

    // Trace objects and the animated lava (four frames, steps in the pixel theme).
    this.trace.update(state);
    shared.lavaFrame.value = still ? 0 : Math.floor(t / 300) % 4;
    shared.traceGlow.value = xray * (theme === 'pixel' ? 0.2 : 0.35);

    // X-ray: ghost terrain, cavity lines, silhouettes and the cut (PLAN 12.6).
    shared.xray.value = xray;
    this.materials.cut.constant = xray > 0 ? ui.cutY : 1000;
    for (const chunk of this.chunks) {
      chunk.ghost.visible = xray > 0.001;
      chunk.mesh.visible = xray < 0.999;
    }
    const cavity = this.cavity.material as MeshBasicMaterial;
    cavity.opacity = xray * 0.9;
    this.cavity.visible = xray > 0.001;

    // Roof fade (PLAN 11.3): hidden when a camera other than POV and bodycam is close above the hut.
    if (this.roof) {
      const [px, py, pz] = pose.position;
      const dx = Math.max(HUT.x0 - px, 0, px - (HUT.x1 + 1));
      const dz = Math.max(HUT.z0 - pz, 0, pz - (HUT.z1 + 1));
      const near = !ownView && Math.hypot(dx, dz) < 10 && py > 66;
      const target = near ? 0 : 1;
      this.roofOpacity = still ? target : this.roofOpacity + (target - this.roofOpacity) * 0.25;
      const roofMaterial = this.roof.mesh.material as Material;
      roofMaterial.opacity = this.roofOpacity;
      this.roof.mesh.visible = this.roofOpacity > 0.02 && xray < 0.999;
      this.roof.ghost.visible = xray > 0.001;
    }

    // Chunks near the camera only on "Niedrig" (plus the trace places).
    const near = LEVEL[this.level].nearChunks;
    if (near !== null) {
      for (const chunk of this.chunks) {
        const [cx, cz] = chunk.data.column;
        const x0 = cx * CHUNK;
        const z0 = cz * CHUNK;
        const dx = Math.max(x0 - pose.position[0], 0, pose.position[0] - (x0 + CHUNK));
        const dz = Math.max(z0 - pose.position[2], 0, pose.position[2] - (z0 + CHUNK));
        const keep = Math.hypot(dx, dz) <= near || inSite(cx, cz);
        if (!keep) {
          chunk.mesh.visible = false;
          chunk.ghost.visible = false;
        }
      }
    }

    // Figures.
    const item = itemAt(engine.data, engine.tracks, t);
    const animT = theme === 'watercolor' && !still ? Math.floor(t / (1000 / 12)) * (1000 / 12) : t;
    const poses = new Map<string, Sample>();
    for (const [name, rig] of this.figures) {
      const track = engine.tracks.get(name);
      if (!track) continue;
      // (Opus 5.6) as drawn: a waypoint on the border of a block would put half of it in the wall.
      const p = drawnAt(track.samples, t);
      poses.set(name, p);
      const own = ownView && ui.target === name;
      const dissolving = state.dissolve?.name === name ? state.dissolve : null;
      // (Opus 5.5) a figure the camera is right inside of would fill the view: it steps aside.
      const [cx, cy, cz] = pose.position;
      const closest = Math.min(Math.max(cy, p.y), p.y + 1.8);
      const tooClose = !ownView && Math.hypot(cx - p.x, cy - closest, cz - p.z) < 0.7;
      // (Opus 5.5) Part C: outside the loaded chunks there is no ground: only the name marker.
      const loaded = engine.world.isLoaded(Math.floor(p.x), Math.floor(p.z));
      const shown =
        (p.inScene || dissolving !== null) && !ui.hidden.includes(name) && !own && !tooClose && loaded;
      rig.root.visible = shown;
      const blob = this.blobs.get(name);
      if (blob) {
        blob.visible = shown && theme === 'pixel';
        blob.position.set(p.x, p.y + 0.02, p.z);
      }
      if (!shown) continue;
      rig.apply(p, {
        t: animT,
        walked: poseAt(track.samples, animT).walked,
        action: actionProgress(track.actions, animT),
        bodyYaw: bodyYaw(track.samples, t),
        holding: item.state === 'held' && item.holder === name,
        still,
      });
      const s = dissolving ? Math.max(0.02, 1 - dissolving.f) : 1;
      rig.root.scale.set(s, s, s);
      // (Opus 5.5) silhouettes only where something lies in front (PLAN 12.6, step 4): a CPU
      // sight test instead of GreaterDepth, because the X-ray hides the opaque terrain.
      rig.silhouette.visible =
        xray > 0.01 && lineOfSight(this.engine.world, pose.position, [p.x, p.y + 1, p.z]) !== 'clear';
      const silhouette = rig.silhouette.material as MeshBasicMaterial;
      silhouette.opacity = (theme === 'pixel' ? 1 : theme === 'watercolor' ? 0.6 : 0.5) * xray;
    }

    // The item: in the chest (hidden), in a hand, on the ground (spinning), thrown, destroyed.
    const drawPos = itemDrawPos(engine.data, engine.tracks, t);
    const holderRig = item.holder ? this.figures.get(item.holder) : undefined;
    const pickupFlight =
      item.state === 'held' &&
      Math.hypot(drawPos[0] - item.pos[0], drawPos[1] - item.pos[1], drawPos[2] - item.pos[2]) > 0.01;
    const inHand = item.state === 'held' && holderRig && holderRig.root.visible && !pickupFlight;
    if (inHand && holderRig) {
      if (this.item.parent !== holderRig.hand) holderRig.hand.add(this.item);
      this.item.position.set(0, -2 * UNIT, -3 * UNIT);
      this.item.rotation.set(Math.PI / 2, 0, Math.PI * 0.75);
      this.item.visible = true;
    } else {
      if (this.item.parent !== this.root) this.root.add(this.item);
      this.item.rotation.set(0, 0, 0);
      const visible = item.state === 'entity' || item.state === 'thrown' || pickupFlight;
      this.item.visible = visible;
      if (visible) {
        const hover = item.resting && !still ? Math.sin((t / 1000) * Math.PI) * 0.05 : 0;
        this.item.position.set(drawPos[0], drawPos[1] + (item.resting ? 0.25 : 0) + hover, drawPos[2]);
        this.item.rotation.y = item.resting ? ((t % 3000) / 3000) * Math.PI * 2 : t / 200;
        if (item.state === 'thrown') this.item.rotation.z = t / 150;
      }
    }

    // First-person arm of the POV camera.
    const targetPose = poses.get(ui.target);
    const armShown = ui.camera === 'pov' && targetPose?.inScene === true && !engine.cameras.lost;
    this.arm.visible = armShown;
    if (armShown && targetPose) {
      const rig = this.figures.get(ui.target);
      const track = engine.tracks.get(ui.target);
      this.arm.material = rig ? (rig.mesh.material as Material) : this.blobMaterial;
      const f = facing(pose.yaw, pose.pitch);
      // (Opus 5.5) yaw + 90 is the right hand (yaw 0 faces south, west is on the right).
      const right = facing(pose.yaw + 90, 0);
      const down = new Vector3().crossVectors(new Vector3(...f), new Vector3(...right));
      const action = track ? actionProgress(track.actions, t) : null;
      const swing = action ? Math.sin(action.f * Math.PI) : 0;
      const walk =
        still || !track ? 0 : Math.sin(targetPose.walked * (Math.PI / 1.7)) * 0.03 * pacing(track.samples, t);
      const p = pose.position;
      this.arm.position.set(
        p[0] + f[0] * 0.45 + right[0] * 0.48 + down.x * 0.4,
        p[1] + f[1] * 0.45 + down.y * 0.4 + walk,
        p[2] + f[2] * 0.45 + right[2] * 0.48 + down.z * 0.4,
      );
      this.arm.rotation.set(0, 0, 0);
      this.arm.rotation.order = 'YXZ';
      this.arm.rotation.y = Math.PI - pose.yaw * RAD;
      this.arm.rotation.x = -pose.pitch * RAD + 1.15 - swing * 0.9;
      this.arm.rotation.z = -0.12;
      this.armItem.visible = item.state === 'held' && item.holder === ui.target;
    }

    // Particles, cage, voice rings.
    const voice = this.voiceAt(t, poses);
    this.effects.limit = still ? Math.min(60, LEVEL[this.level].particles) : LEVEL[this.level].particles;
    this.effects.update(state, t, voice, layers.V, still);

    // Lines of the layers.
    const radar = layers.S || layers.G ? engine.radarReference() : null;
    this.overlays.update({
      t,
      from: ui.from,
      colors: Object.fromEntries(this.colors),
      itemColor: this.itemColor,
      layers: layers as Record<LayerKey, boolean>,
      xray: xray > 0.5,
      powered: { wire: state.lamp, lever: state.lever > 0.5 },
      radar: radar && layers.S ? { eye: radar.eye, rows: engine.radar() } : null,
      gridAt: radar ? radar.position : null,
      radarBox: { radius: engine.data.radar.radius, height: engine.data.radar.heightWindow },
    });

    this.updateLights(state, pose, poses);
  }

  private voiceAt(t: number, poses: Map<string, Sample>): { speaker: Vec3; f: number; ms: number } | null {
    for (const event of this.engine.data.events) {
      if (event.kind !== 'voice' || !event.durationMs || !event.actor) continue;
      if (t < event.t || t > event.t + event.durationMs) continue;
      const p = poses.get(event.actor);
      if (!p) continue;
      return { speaker: [p.x, p.y + EYE.stand, p.z], f: (t - event.t) / event.durationMs, ms: t - event.t };
    }
    return null;
  }

  /** The nearest light sources to the camera get the point lights of the pool. */
  private updateLights(state: SceneState, pose: CameraPose, poses: Map<string, Sample>): void {
    const look = LOOK[this.theme];
    const limits = LEVEL[this.level];
    const candidates: LightSource[] = this.sources.filter((source) => !source.when || source.when(state));
    if (limits.selfLight) {
      // A hidden own figure (POV) still lights its surroundings.
      for (const p of poses.values()) {
        if (!p.inScene) continue;
        // (Opus 5.5) above the head and soft (PLAN 11.3), so the top of the head is not blown out.
        candidates.push({ position: [p.x, p.y + 2.6, p.z], color: 'self', intensity: 1.6, distance: 8 });
      }
    }
    const [cx, cy, cz] = pose.position;
    candidates.sort(
      (a, b) =>
        Math.hypot(a.position[0] - cx, a.position[1] - cy, a.position[2] - cz) -
        Math.hypot(b.position[0] - cx, b.position[1] - cy, b.position[2] - cz),
    );
    for (let i = 0; i < this.pool.length; i += 1) {
      const light = this.pool[i] as PointLight;
      const source = i < limits.lights ? candidates[i] : undefined;
      if (!source) {
        light.intensity = 0;
        continue;
      }
      light.position.set(...source.position);
      light.color.set(source.color === 'lamp' ? look.torch : look[source.color]);
      light.intensity = source.intensity;
      light.distance = source.distance;
    }
  }

  /** Screen labels of this frame (name tags, bubbles, item, effects, pins): projected by the canvas. */
  labels(t: number, ui: ReplayUi): SceneLabel[] {
    const engine = this.engine;
    const out: SceneLabel[] = [];
    const state = engine.scene(t);
    const ownView = ui.camera === 'pov' || ui.camera === 'bodycam';
    const voice = engine.data.events.find(
      (event) =>
        event.kind === 'voice' && event.durationMs && t >= event.t && t <= event.t + event.durationMs,
    );
    for (const figure of engine.data.figures) {
      if (!figure.inScene || ui.hidden.includes(figure.name)) continue;
      const track = engine.tracks.get(figure.name);
      const p = track ? drawnAt(track.samples, t) : null;
      if (!p || !p.inScene) continue;
      if (ownView && ui.target === figure.name) continue;
      const head: Vec3 = [p.x, p.y + (p.gait === 'sneak' ? 1.75 : 2.05), p.z];
      const outside = !engine.world.isLoaded(Math.floor(p.x), Math.floor(p.z));
      out.push({
        id: `name:${figure.name}`,
        kind: 'name',
        text: figure.name,
        sub: outside ? de.replay.world.outside : de.replay.gait[p.gait],
        color: this.hex(figure.name),
        position: head,
        through: ui.layers.N,
        speaker: Boolean(
          ui.layers.V && voice && (voice.actor === figure.name || voice.listeners?.includes(figure.name)),
        ),
      });
      if (ui.layers.C) {
        const line = engine.data.events.find(
          (event) =>
            event.kind === 'chat' && event.actor === figure.name && t >= event.t && t < event.t + 4000,
        );
        if (line)
          out.push({
            id: `chat:${line.id}`,
            kind: 'chat',
            text: line.text,
            color: this.hex(figure.name),
            position: [head[0], head[1] + 0.45, head[2]],
            through: true,
            fade: (t - line.t) / 4000,
          });
      }
    }
    const item = itemAt(engine.data, engine.tracks, t);
    if (ui.layers.I && item.state !== 'chest' && item.state !== 'destroyed') {
      const p = itemDrawPos(engine.data, engine.tracks, t);
      const label = state.labels.find((entry) => entry.kind === 'holder');
      out.push({
        id: 'item',
        kind: 'item',
        text: de.replay.labels.item,
        sub: label?.name
          ? de.replay.labels.holder(label.name)
          : item.state === 'entity'
            ? de.replay.labels.entity(engine.data.item.entityId)
            : undefined,
        color: `#${this.itemColor.getHexString()}`,
        position: [p[0], p[1] + (item.state === 'entity' ? 0.85 : 0.55), p[2]],
        through: true,
      });
    }
    if (ui.layers.E) {
      for (const label of state.labels) {
        if (label.kind === 'holder') continue;
        out.push({
          id: `effect:${label.kind}`,
          kind: 'effect',
          text: label.kind === 'destroyed' ? de.replay.labels.destroyed : de.replay.labels.teleported,
          color: label.kind === 'destroyed' ? '#ff6a1a' : '#b48cff',
          position: label.position,
          through: true,
          fade: label.f,
        });
      }
      if (state.cage)
        out.push({
          id: 'cage',
          kind: 'effect',
          text: de.replay.labels.cage,
          color: '#ff4d4d',
          position: [state.cage.at[0], state.cage.at[1] + 3.4, state.cage.at[2]],
          through: true,
        });
      // (Opus 5.5) pins belong to the marker camera (PLAN 11.4) and the free camera; event pins
      // only within 10 s of the playhead, own markers always.
      if (ui.camera === 'marker' || ui.camera === 'free') {
        for (const pin of engine.allMarkers()) {
          if (Math.abs(pin.t - t) > 10_000 && !pin.own) continue;
          out.push({
            id: `pin:${pin.id}`,
            kind: 'pin',
            text: pin.name,
            sub: clockShort(pin.t),
            color: pin.color,
            position: [pin.position[0], pin.position[1] + 1.2, pin.position[2]],
            // (Opus 5.5) behind walls only in the X-ray view.
            through: pin.own || engine.xrayShown,
            pin: pin.id,
          });
        }
      }
    }
    if (ui.layers.H)
      out.push({
        id: 'admin',
        kind: 'effect',
        text: de.replay.labels.admin,
        color: '#f0c040',
        position: [190, 76.2, 40],
        through: true,
      });
    return out;
  }

  private hex(name: string): string {
    return `#${(this.colors.get(name) ?? new Color('#ffffff')).getHexString()}`;
  }

  dispose(): void {
    for (const chunk of this.chunks) chunk.mesh.geometry.dispose();
    this.roof?.mesh.geometry.dispose();
    this.cavityGeometry.dispose();
    this.figureGeometry.dispose();
    this.armGeometry.dispose();
    this.itemGeometry.dispose();
    this.blobGeometry.dispose();
    this.blobMaterial.dispose();
    this.trace.dispose();
    this.sky.dispose();
    this.effects.dispose();
    this.overlays.dispose();
    this.moon.shadow.map?.dispose();
    this.moon.dispose();
    this.hemi.dispose();
    for (const light of this.pool) light.dispose();
    for (const rig of this.figures.values()) rig.mesh.skeleton.dispose();
    this.materials.dispose();
  }
}

export interface SceneLabel {
  id: string;
  kind: 'name' | 'chat' | 'item' | 'effect' | 'pin';
  text: string;
  sub?: string;
  color: string;
  position: Vec3;
  /** Shown behind walls too. */
  through: boolean;
  speaker?: boolean;
  /** 0 to 1 over its life (fades out at the end). */
  fade?: number;
  pin?: string;
}

const clockShort = (t: number): string => {
  const s = Math.floor(t / 1000);
  const pad = (v: number): string => String(v).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
};
