// (Opus 5.5) The sample scene of /styleguide/gfx (PLAN 12.10): steel box, atlas cube, figure
// and glass pane in the materials of one theme, on a floor in front of a wall, lit with the light presets of the
// theme profile. The objects come from the same libraries as the archive and the replay, so
// the page shows what the windows draw.
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  type BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  NoToneMapping,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  RectAreaLight,
  type Scene,
  SpotLight,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { ThemeName } from '@/config/brand';
import { playerByName } from '@/data/mock/players';
import { ReplayMaterials } from '@/replay3d/fx/materials';
import { createFigureGeometry, FigureRig } from '@/replay3d/players/figure';
import { TILE } from '@/replay3d/world/blocks';
import { tileBox } from '@/replay3d/world/trace';
import { GFX_PROFILES } from '@/theme/gfx/profiles';
import { MaterialLibrary } from '@/theme/gfx/materials';

const SEED = 88492;

/** A box with white vertex colours: the steel slot multiplies them in (baked shading). */
function shadedBox(width: number, height: number, depth: number): BoxGeometry {
  const geometry = new BoxGeometry(width, height, depth);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  geometry.translate(0, height / 2, 0);
  return geometry;
}

export class GfxSample {
  readonly root = new Group();
  private readonly library: MaterialLibrary;
  private readonly replay = new ReplayMaterials(SEED);
  private readonly geometries: BufferGeometry[] = [];
  private readonly lights: { dispose(): void }[] = [];
  private environment: Texture | null = null;

  constructor(
    readonly theme: ThemeName,
    anisotropy: number,
  ) {
    this.library = new MaterialLibrary({ anisotropy });
    const profile = GFX_PROFILES[theme];
    const shadows = profile.shadows;

    const floorGeometry = new PlaneGeometry(7, 3.2);
    floorGeometry.rotateX(-Math.PI / 2);
    const floor = new Mesh(floorGeometry, this.library.get('floor', theme));
    floor.receiveShadow = shadows;

    // A back wall like the office, so that the steel has something to stand against.
    const wallGeometry = new PlaneGeometry(7, 3.4);
    wallGeometry.translate(0, 1.7, -1.4);
    const wall = new Mesh(wallGeometry, this.library.get('wall', theme));
    wall.receiveShadow = shadows;

    const steelGeometry = shadedBox(0.9, 1.4, 0.7);
    const steel = new Mesh(steelGeometry, this.library.get('steel', theme));
    steel.position.set(-2.1, 0, 0);
    steel.rotation.y = -0.3;

    // One grass block with full sky light and no block light, like the surface of the replay.
    const cubeGeometry = tileBox(
      [1, 1, 1],
      { top: TILE.grassTop, bottom: TILE.dirt, side: TILE.grassSide },
      [1, 0],
    );
    cubeGeometry.translate(-0.5, 0, -0.5);
    const cube = new Mesh(cubeGeometry, this.replay.world(theme, { kind: 'opaque' }));
    cube.position.set(-0.7, 0, 0);
    cube.rotation.y = 0.5;

    const player = playerByName('SpielerX');
    const figureGeometry = createFigureGeometry();
    const rig = new FigureRig(
      player.name,
      figureGeometry,
      this.replay.figure(theme, player.name, player.skin),
      this.replay.silhouette(theme, 'suspect'),
    );
    rig.root.position.set(0.7, 0, 0.1);
    rig.root.rotation.y = -0.3;

    const paneGeometry = new PlaneGeometry(1.1, 1.4);
    paneGeometry.translate(0, 0.7, 0);
    const pane = new Mesh(paneGeometry, this.replay.glass(theme));
    pane.position.set(2.1, 0, 0);
    pane.rotation.y = -0.35;
    pane.renderOrder = 2;

    for (const mesh of [steel, cube, rig.mesh]) {
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
    }

    const hemi = new HemisphereLight(
      profile.ambient.color,
      profile.ambient.ground,
      profile.ambient.intensity,
    );
    // The office key light is about 2,8 m from the desk; here it is about 3,4 m from the
    // objects, so it gets the intensity that gives the same light on them (inverse square).
    const keyScale = 1.5;
    if (profile.pointLights) {
      const key = new PointLight(profile.key.color, profile.key.intensity * keyScale, 0, 2);
      key.position.set(0.9, 3, 2.2);
      this.root.add(key);
      this.lights.push(key);
    } else {
      const key = new SpotLight(profile.key.color, profile.key.intensity * keyScale, 0, 0.9, 0.7, 2);
      key.position.set(0.9, 3, 2.2);
      key.target.position.set(0, 0.5, 0);
      key.castShadow = shadows;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0015;
      key.shadow.normalBias = 0.01;
      key.shadow.radius = 4;
      this.root.add(key, key.target);
      this.lights.push(key);
    }
    // The neon tube of the office as an area light (only standard materials react to it),
    // here a row of tubes as wide as the four objects.
    if (profile.area.intensity > 0) {
      RectAreaLightUniformsLib.init();
      const area = new RectAreaLight(profile.area.color, profile.area.intensity, 4.4, 0.12);
      area.position.set(0, 2.6, 1.2);
      area.lookAt(0, 0.6, 0);
      this.root.add(area);
      this.lights.push(area);
    }
    this.root.add(hemi, floor, wall, steel, cube, rig.root, pane);
    this.lights.push(hemi);
    this.geometries.push(
      floorGeometry,
      wallGeometry,
      steelGeometry,
      cubeGeometry,
      figureGeometry,
      paneGeometry,
    );
  }

  /** Renderer and scene settings of the theme (PLAN 12.1), with or without a composer. */
  attach(gl: WebGLRenderer, scene: Scene, composer: boolean): void {
    const profile = GFX_PROFILES[this.theme];
    gl.toneMapping = profile.toneMapping === 'aces' && !composer ? ACESFilmicToneMapping : NoToneMapping;
    gl.toneMappingExposure = profile.exposure;
    gl.shadowMap.enabled = profile.shadows;
    gl.shadowMap.type = PCFShadowMap;
    gl.shadowMap.needsUpdate = true;
    if (profile.environment > 0 && !this.environment) {
      const pmrem = new PMREMGenerator(gl);
      const room = new RoomEnvironment();
      this.environment = pmrem.fromScene(room, 0.04).texture;
      room.dispose();
      pmrem.dispose();
    }
    scene.background = new Color(profile.background);
    scene.environment = this.environment;
    scene.environmentIntensity = profile.environment;
  }

  /** The exposure slider: the ACES tone mapping of the chain reads the renderer's value. */
  setExposure(gl: WebGLRenderer, exposure: number): void {
    gl.toneMappingExposure = exposure;
  }

  /** The pixel theme snaps its vertices to the grid of the small picture. */
  setRenderSize(width: number, height: number): void {
    this.library.setRenderSize(width, height);
    this.replay.setRenderSize(width, height);
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const light of this.lights) light.dispose();
    this.environment?.dispose();
    this.library.dispose();
    this.replay.dispose();
  }
}
