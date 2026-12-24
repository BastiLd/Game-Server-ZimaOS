// The figures of the replay (PLAN 11.4). (Opus 5.5) Six boxes plus a second layer 6 %
// larger, 1 unit = 0.05625 blocks, 1.8 blocks tall. Each figure is one SkinnedMesh with
// eight bones, so it costs one draw call (PLAN 12.8); the animation is procedural.
import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  type Material,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
} from 'three';
import type { ReplayActionKind } from '@/data/types';
import type { Sample } from '../choreo/generate';
import { type BoxUv, faceRect, OVERLAY, type PartName, PARTS } from './skin';

export const UNIT = 0.05625;

/** Bone order: root, hip, body, head, right arm, left arm, right leg, left leg. */
const BONE = { root: 0, hip: 1, body: 2, head: 3, rightArm: 4, leftArm: 5, rightLeg: 6, leftLeg: 7 } as const;

interface PartSpec {
  bone: number;
  /** Box minimum and size in units, in model space (facing +z, the right side is -x). */
  min: [number, number, number];
  size: [number, number, number];
}

const PART_SPECS: Record<PartName, PartSpec> = {
  head: { bone: BONE.head, min: [-4, 24, -4], size: [8, 8, 8] },
  body: { bone: BONE.body, min: [-4, 12, -2], size: [8, 12, 4] },
  rightArm: { bone: BONE.rightArm, min: [-8, 12, -2], size: [4, 12, 4] },
  leftArm: { bone: BONE.leftArm, min: [4, 12, -2], size: [4, 12, 4] },
  rightLeg: { bone: BONE.rightLeg, min: [-4, 0, -2], size: [4, 12, 4] },
  leftLeg: { bone: BONE.leftLeg, min: [0, 0, -2], size: [4, 12, 4] },
};

/** Bone positions relative to their parent, in units. */
const BONE_POSITIONS: [number, number, number][] = [
  [0, 0, 0],
  [0, 12, 0],
  [0, 0, 0],
  [0, 12, 0],
  [-5, 10, 0],
  [5, 10, 0],
  [-2, 12, 0],
  [2, 12, 0],
];
const BONE_PARENTS = [-1, 0, 1, 2, 2, 2, 0, 0];

interface Buffers {
  position: number[];
  uv: number[];
  normal: number[];
  skinIndex: number[];
  skinWeight: number[];
  index: number[];
}

function addBox(out: Buffers, spec: PartSpec, uv: BoxUv, grow: number): void {
  const [mx, my, mz] = spec.min;
  const [sx, sy, sz] = spec.size;
  const g = (grow - 1) / 2;
  const x0 = (mx - sx * g) * UNIT;
  const x1 = (mx + sx * (1 + g)) * UNIT;
  const y0 = (my - sy * g) * UNIT;
  const y1 = (my + sy * (1 + g)) * UNIT;
  const z0 = (mz - sz * g) * UNIT;
  const z1 = (mz + sz * (1 + g)) * UNIT;
  type P = [number, number, number];
  // Corners in the order top-left, top-right, bottom-right, bottom-left as seen from outside.
  const faces: { face: Parameters<typeof faceRect>[1]; n: P; c: [P, P, P, P] }[] = [
    {
      face: 'front',
      n: [0, 0, 1],
      c: [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y0, z1],
        [x0, y0, z1],
      ],
    },
    {
      face: 'back',
      n: [0, 0, -1],
      c: [
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y0, z0],
        [x1, y0, z0],
      ],
    },
    {
      face: 'right',
      n: [-1, 0, 0],
      c: [
        [x0, y1, z0],
        [x0, y1, z1],
        [x0, y0, z1],
        [x0, y0, z0],
      ],
    },
    {
      face: 'left',
      n: [1, 0, 0],
      c: [
        [x1, y1, z1],
        [x1, y1, z0],
        [x1, y0, z0],
        [x1, y0, z1],
      ],
    },
    {
      face: 'top',
      n: [0, 1, 0],
      c: [
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
    },
    {
      face: 'bottom',
      n: [0, -1, 0],
      c: [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y0, z0],
        [x0, y0, z0],
      ],
    },
  ];
  for (const { face, n, c } of faces) {
    const [fx, fy, fw, fh] = faceRect(uv, face);
    const base = out.position.length / 3;
    const uvs: [number, number][] = [
      [fx, fy],
      [fx + fw, fy],
      [fx + fw, fy + fh],
      [fx, fy + fh],
    ];
    c.forEach((p, i) => {
      out.position.push(...p);
      out.normal.push(...n);
      const [u, v] = uvs[i] as [number, number];
      out.uv.push(u / 64, 1 - v / 64);
      out.skinIndex.push(spec.bone, 0, 0, 0);
      out.skinWeight.push(1, 0, 0, 0);
    });
    out.index.push(base, base + 3, base + 2, base, base + 2, base + 1);
  }
}

/** One geometry for all figures (they differ only in skin and bones). */
export function createFigureGeometry(): BufferGeometry {
  const out: Buffers = { position: [], uv: [], normal: [], skinIndex: [], skinWeight: [], index: [] };
  for (const name of Object.keys(PARTS) as PartName[]) {
    addBox(out, PART_SPECS[name], PARTS[name], 1);
    addBox(out, PART_SPECS[name], OVERLAY[name], 1.06);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(out.normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(out.uv, 2));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(out.skinIndex, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(out.skinWeight, 4));
  geometry.setIndex(out.index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** The right arm alone, for the first-person view of the POV camera. */
export function createArmGeometry(): BufferGeometry {
  const out: Buffers = { position: [], uv: [], normal: [], skinIndex: [], skinWeight: [], index: [] };
  const spec: PartSpec = { bone: 0, min: [-2, -12, -2], size: [4, 12, 4] };
  addBox(out, spec, PARTS.rightArm, 1);
  addBox(out, spec, OVERLAY.rightArm, 1.06);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(out.normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(out.uv, 2));
  geometry.setIndex(out.index);
  return geometry;
}

export interface PoseOptions {
  /** Time used for the animation (watercolor: on twos). */
  t: number;
  /** (Opus 5.6) Blocks walked at this time: the phase of the legs. */
  walked: number;
  action: { kind: ReplayActionKind; f: number } | null;
  /** Yaw of the body; the head turns the rest of the way. */
  bodyYaw: number;
  holding: boolean;
  /** Reduced motion: no breathing and no jitter. */
  still: boolean;
}

const RAD = Math.PI / 180;

export class FigureRig {
  readonly root = new Group();
  readonly mesh: SkinnedMesh;
  readonly silhouette: SkinnedMesh;
  readonly bones: Bone[];
  /** Where a held item sits. */
  readonly hand = new Group();

  constructor(
    readonly name: string,
    geometry: BufferGeometry,
    material: Material,
    silhouette: Material,
  ) {
    this.bones = BONE_POSITIONS.map((p) => {
      const bone = new Bone();
      bone.position.set(p[0] * UNIT, p[1] * UNIT, p[2] * UNIT);
      return bone;
    });
    BONE_PARENTS.forEach((parent, i) => {
      if (parent >= 0) (this.bones[parent] as Bone).add(this.bones[i] as Bone);
    });
    this.mesh = new SkinnedMesh(geometry, material);
    this.mesh.add(this.bones[0] as Bone);
    // The inverse bind matrices come from the world matrices of the bones in the bind pose.
    this.mesh.updateMatrixWorld(true);
    const skeleton = new Skeleton(this.bones);
    this.mesh.bind(skeleton);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.silhouette = new SkinnedMesh(geometry, silhouette);
    this.silhouette.bind(skeleton, this.mesh.bindMatrix);
    this.silhouette.frustumCulled = false;
    this.silhouette.renderOrder = 4;
    this.silhouette.visible = false;
    this.hand.position.set(-1 * UNIT, -10 * UNIT, 1 * UNIT);
    (this.bones[BONE.rightArm] as Bone).add(this.hand);
    this.root.add(this.mesh, this.silhouette);
    this.root.userData.figure = name;
  }

  setMaterial(material: Material): void {
    this.mesh.material = material;
  }

  apply(pose: Sample, options: PoseOptions): void {
    const b = this.bones;
    const [, hip, body, head, rArm, lArm, rLeg, lLeg] = b as [Bone, Bone, Bone, Bone, Bone, Bone, Bone, Bone];
    const t = options.t / 1000;
    let x = pose.x;
    if (pose.gait === 'frozen' && !options.still) x += Math.sin(t * 6 * 2 * Math.PI) * 0.012;
    this.root.position.set(x, pose.y, pose.z);
    this.root.rotation.set(0, -options.bodyYaw * RAD, 0);
    for (const bone of [body, head, rArm, lArm, rLeg, lLeg]) bone.rotation.set(0, 0, 0);
    hip.position.y = 12 * UNIT;

    const headYaw = Math.max(-70, Math.min(70, ((pose.yaw - options.bodyYaw + 540) % 360) - 180));
    head.rotation.set(pose.pitch * RAD, -headYaw * RAD, 0, 'YXZ');

    // Gait: lean forward and the leg swing that follows the real speed.
    if (pose.gait === 'sneak') {
      body.rotation.x = 25 * RAD;
      hip.position.y = 10.5 * UNIT;
      head.rotation.x -= 25 * RAD;
    } else if (pose.gait === 'sprint') {
      body.rotation.x = 10 * RAD;
      head.rotation.x -= 10 * RAD;
    }
    const speed = pose.gait === 'frozen' ? 0 : pose.speed;
    if (speed > 0.05) {
      // (Opus 5.6) By the way walked: time × speed jumped whenever the speed changed.
      const phase = options.walked * ((2 * Math.PI) / 1.7);
      const amp = Math.min(1.15, (speed / 4.3) * 0.75 + (pose.gait === 'sprint' ? 0.25 : 0));
      rLeg.rotation.x = Math.sin(phase) * amp;
      lLeg.rotation.x = -Math.sin(phase) * amp;
      rArm.rotation.x = -Math.sin(phase) * amp * 0.8;
      lArm.rotation.x = Math.sin(phase) * amp * 0.8;
    } else if (!options.still && pose.gait !== 'frozen') {
      const breath = 0.035 + Math.sin(t * 2.1) * 0.02;
      rArm.rotation.z = -breath;
      lArm.rotation.z = breath;
    }
    if (options.holding) rArm.rotation.x -= 0.3;

    const action = options.action;
    if (action) {
      const s = Math.sin(action.f * Math.PI);
      switch (action.kind) {
        case 'open':
        case 'swing':
        case 'lever':
        case 'build':
          rArm.rotation.x = -1.5 * s;
          rArm.rotation.z = -0.2 * s;
          break;
        case 'throw':
          rArm.rotation.x = action.f < 0.5 ? -2.4 * (action.f / 0.5) : -2.4 + 1.6 * ((action.f - 0.5) / 0.5);
          break;
        case 'pickup':
          body.rotation.x += 0.7 * s;
          head.rotation.x -= 0.3 * s;
          rArm.rotation.x = -1.3 * s;
          break;
        default:
          break;
      }
    }
  }
}
