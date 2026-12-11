// Room, desk, props and lights of the dark office (PLAN 10.1).
import {
  type BufferGeometry,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  PlaneGeometry,
  PointLight,
  RectAreaLight,
  SphereGeometry,
  SpotLight,
} from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { GfxProfile } from '@/theme/gfx/profiles';
import { DESK, PAD, ROOM, SPREAD } from '../dims';
import type { Hit } from './cabinet';
import { crtCaseGeometry } from './crt';
import { box, cylinder, merge, metricUv } from './geo';

export interface OfficeMaterials {
  wall: Material;
  floor: Material;
  wood: Material;
  pad: Material;
  prop: Material;
  lampGlow: Material;
  neonGlow: Material;
}

const LAMP = { x: DESK.x + 0.42, z: DESK.z - 0.2, headY: DESK.h + 0.36 };

function deskGeometry(): BufferGeometry {
  const { x, z, w, d, h } = DESK;
  const leg = (dx: number, dz: number): BufferGeometry =>
    box([0.05, h - 0.04, 0.05], [x + dx, (h - 0.04) / 2, z + dz], { uvScale: 3 });
  return merge([
    box([w, 0.04, d], [x, h - 0.02, z], { uvScale: 3, radius: 0.004 }),
    leg(-w / 2 + 0.05, -d / 2 + 0.05),
    leg(-w / 2 + 0.05, d / 2 - 0.05),
    leg(w / 2 - 0.05, -d / 2 + 0.05),
    leg(w / 2 - 0.05, d / 2 - 0.05),
    box([w - 0.14, 0.32, 0.02], [x, h - 0.2, z - d / 2 + 0.06], { uvScale: 3 }),
    // Pedestal with two drawer fronts on the right.
    box([0.36, 0.5, d - 0.14], [x + w / 2 - 0.24, h - 0.29, z], { uvScale: 3 }),
  ]);
}

function propGeometry(): BufferGeometry {
  const top = DESK.h;
  const dark = '#22262c';
  const green = '#2f6b4f';
  const brass = '#b08d4a';
  const wood = '#5a2d1a';
  return merge([
    // Desk lamp: base, arm and shade.
    cylinder(0.07, 0.08, 0.018, [LAMP.x, top + 0.009, LAMP.z], { color: dark }),
    box([0.014, 0.36, 0.014], [LAMP.x, top + 0.19, LAMP.z], { color: brass }),
    box([0.2, 0.012, 0.012], [LAMP.x - 0.09, LAMP.headY + 0.01, LAMP.z + 0.04], {
      color: brass,
      rotation: [0, 0.4, 0],
    }),
    cylinder(0.035, 0.09, 0.09, [LAMP.x - 0.19, LAMP.headY - 0.02, LAMP.z + 0.085], { color: green }, true),
    // Pen holder with three pens.
    cylinder(0.034, 0.034, 0.09, [DESK.x - 0.5, top + 0.045, DESK.z - 0.2], { color: dark }),
    box([0.008, 0.14, 0.008], [DESK.x - 0.51, top + 0.09, DESK.z - 0.2], {
      color: '#b01818',
      rotation: [0, 0, 0.12],
    }),
    box([0.008, 0.15, 0.008], [DESK.x - 0.49, top + 0.09, DESK.z - 0.21], {
      color: '#2030a0',
      rotation: [0.1, 0, -0.1],
    }),
    box([0.008, 0.13, 0.008], [DESK.x - 0.5, top + 0.085, DESK.z - 0.19], {
      color: '#d8c8a0',
      rotation: [-0.12, 0, 0],
    }),
    // Stamp and ink pad.
    box([0.06, 0.02, 0.03], [DESK.x + 0.42, top + 0.01, DESK.z + 0.12], { color: wood }),
    cylinder(0.012, 0.014, 0.05, [DESK.x + 0.42, top + 0.045, DESK.z + 0.12], { color: wood }),
    cylinder(0.02, 0.016, 0.02, [DESK.x + 0.42, top + 0.078, DESK.z + 0.12], { color: wood }),
    box([0.11, 0.014, 0.075], [DESK.x + 0.55, top + 0.007, DESK.z + 0.12], { color: dark }),
    box([0.095, 0.004, 0.06], [DESK.x + 0.55, top + 0.015, DESK.z + 0.12], { color: '#8a1a1a' }),
    // Skirting board along the back wall.
    box([ROOM.w, 0.08, 0.015], [ROOM.centerX, 0.04, ROOM.backZ + 0.008], { color: '#1b1d21' }),
    // Housing of the neon tube under the ceiling.
    box([1.3, 0.05, 0.14], [0.1, 2.62, 0.9], { color: '#3a3f46' }),
    // (Opus 5.5) Case of the CRT monitor (P2); its screen is a mesh of the CrtRig.
    ...crtCaseGeometry(),
  ]);
}

export class OfficeRig {
  readonly root = new Group();
  private readonly walls: Mesh;
  private readonly floor: Mesh;
  private readonly desk: Mesh;
  private readonly pad: Mesh;
  private readonly props: Mesh;
  private readonly bulb: Mesh;
  private readonly tube: Mesh;
  readonly backdrop: Mesh;
  private readonly hemi = new HemisphereLight();
  private readonly area = new RectAreaLight('#ffffff', 1, 1.2, 0.12);
  private readonly key = new SpotLight('#ffffff', 1, 0, 0.8, 0.7, 2);
  private readonly keyPoint = new PointLight('#ffffff', 1, 0, 2);
  private readonly lamp = new SpotLight('#ffffff', 1, 2.2, 0.95, 0.8, 2);
  private readonly lampPoint = new PointLight('#ffffff', 1, 2.2, 2);
  private profile: GfxProfile | null = null;
  private shadows = false;

  constructor() {
    RectAreaLightUniformsLib.init();
    const floorGeometry = metricUv(new PlaneGeometry(ROOM.w, ROOM.d).rotateX(-Math.PI / 2), 1.6);
    floorGeometry.translate(ROOM.centerX, 0, ROOM.backZ + ROOM.d / 2);
    this.floor = new Mesh(floorGeometry);
    this.floor.receiveShadow = true;
    const back = metricUv(new PlaneGeometry(ROOM.w, ROOM.h), 1.2);
    back.translate(ROOM.centerX, ROOM.h / 2, ROOM.backZ);
    const left = metricUv(new PlaneGeometry(ROOM.d, ROOM.h).rotateY(Math.PI / 2), 1.2);
    left.translate(ROOM.centerX - ROOM.w / 2, ROOM.h / 2, ROOM.backZ + ROOM.d / 2);
    this.walls = new Mesh(merge([back, left]));
    this.walls.receiveShadow = true;
    this.desk = new Mesh(deskGeometry());
    this.desk.castShadow = true;
    this.desk.receiveShadow = true;
    this.pad = new Mesh(box([PAD.w, PAD.t, PAD.d], [PAD.x, DESK.h + PAD.t / 2, PAD.z], { uvScale: 4 }));
    this.pad.receiveShadow = true;
    this.props = new Mesh(propGeometry());
    this.props.castShadow = true;
    this.props.receiveShadow = true;
    this.bulb = new Mesh(new SphereGeometry(0.026, 12, 8));
    this.bulb.position.set(LAMP.x - 0.19, LAMP.headY - 0.03, LAMP.z + 0.085);
    this.tube = new Mesh(box([1.2, 0.03, 0.03], [0.1, 2.58, 0.9]));
    // Everything a pointer can miss into: a click there works like Escape.
    this.backdrop = new Mesh(new PlaneGeometry(40, 40));
    this.backdrop.position.set(0, 1, ROOM.backZ - 0.5);
    this.backdrop.visible = false;
    this.backdrop.userData.hit = { kind: 'background' } satisfies Hit;
    for (const mesh of [this.floor, this.walls]) mesh.userData.hit = { kind: 'background' } satisfies Hit;

    this.area.position.set(0.1, 2.56, 0.9);
    this.area.lookAt(0.1, 0, 0.9);
    this.key.position.set(0.5, 2.7, 1.9);
    this.key.target.position.set(0, 0.6, 0.1);
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.camera.near = 0.5;
    this.key.shadow.camera.far = 6;
    this.key.shadow.bias = -0.0015;
    this.key.shadow.normalBias = 0.01;
    this.key.shadow.radius = 4;
    this.keyPoint.position.copy(this.key.position);
    this.lamp.position.copy(this.bulb.position);
    this.lamp.target.position.set(SPREAD.x, SPREAD.y, SPREAD.z);
    this.lampPoint.position.copy(this.bulb.position);
    this.root.add(
      this.floor,
      this.walls,
      this.desk,
      this.pad,
      this.props,
      this.bulb,
      this.tube,
      this.backdrop,
      this.hemi,
      this.area,
      this.key,
      this.key.target,
      this.keyPoint,
      this.lamp,
      this.lamp.target,
      this.lampPoint,
    );
  }

  applyMaterials(materials: OfficeMaterials): void {
    this.walls.material = materials.wall;
    this.floor.material = materials.floor;
    this.desk.material = materials.wood;
    this.pad.material = materials.pad;
    this.props.material = materials.prop;
    this.bulb.material = materials.lampGlow;
    this.tube.material = materials.neonGlow;
  }

  applyProfile(profile: GfxProfile, shadows: boolean): void {
    this.profile = profile;
    this.shadows = shadows && profile.shadows;
    this.hemi.color.set(profile.ambient.color);
    this.hemi.groundColor.set(profile.ambient.ground);
    this.hemi.intensity = profile.ambient.intensity;
    this.area.visible = profile.area.intensity > 0;
    this.area.color.set(profile.area.color);
    this.key.visible = !profile.pointLights;
    this.keyPoint.visible = profile.pointLights;
    this.lamp.visible = !profile.pointLights;
    this.lampPoint.visible = profile.pointLights;
    for (const light of [this.key, this.keyPoint]) light.color.set(profile.key.color);
    for (const light of [this.lamp, this.lampPoint]) light.color.set(profile.lamp.color);
    this.key.castShadow = this.shadows;
    this.setNeon(1);
  }

  /** Brightness of the neon tube, 1 = normal; the flicker dips it for a moment. */
  setNeon(level: number): void {
    const profile = this.profile;
    if (!profile) return;
    this.area.intensity = profile.area.intensity * level;
    this.key.intensity = profile.key.intensity * level;
    this.keyPoint.intensity = profile.key.intensity * level;
    this.lamp.intensity = profile.lamp.intensity;
    this.lampPoint.intensity = profile.lamp.intensity;
    this.tube.visible = level > 0.5;
  }

  dispose(): void {
    for (const mesh of [
      this.floor,
      this.walls,
      this.desk,
      this.pad,
      this.props,
      this.bulb,
      this.tube,
      this.backdrop,
    ]) {
      mesh.geometry.dispose();
    }
    this.key.shadow.map?.dispose();
    this.key.dispose();
    this.lamp.dispose();
  }
}
