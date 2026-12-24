// Trace objects (PLAN 11.3, 11.5 and 12.6): chest, lamp, lever, piston door, tripwire,
// signal line, sign and torches. (Opus 5.5) They are meshes of their own because they move
// and because the X-ray view keeps them opaque.
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { SceneState } from '../choreo/state';
import { TILE } from './blocks';
import type { World } from './generate';
import type { LightField } from './light';
import { CHEST, DOOR, FRAME, LAMP, LEVER, TRIPWIRE } from './layout';
import { tileUv } from './mesh';

type Tiles = { top: number; bottom: number; side: number; front?: number };
type Part = readonly [x0: number, y0: number, x1: number, y1: number];

/** A box with atlas tiles per face, light and AO attributes like the chunk meshes. */
export function tileBox(
  size: [number, number, number],
  tiles: Tiles,
  light: [number, number],
  /** (Opus 5.6) The part of the tile on the four sides and on top, in 16ths from the upper left. */
  part?: { sides: Part; top: Part },
): BufferGeometry {
  const geometry = new BoxGeometry(size[0], size[1], size[2]);
  geometry.translate(size[0] / 2, size[1] / 2, size[2] / 2);
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z; four vertices each.
  const order = [tiles.side, tiles.side, tiles.top, tiles.bottom, tiles.front ?? tiles.side, tiles.side];
  const uv = geometry.getAttribute('uv');
  for (let face = 0; face < 6; face += 1) {
    let [u0, v0, u1, v1] = tileUv(order[face] as number);
    if (part) {
      const [x0, y0, x1, y1] = face === 2 || face === 3 ? part.top : part.sides;
      const [du, dv] = [(u1 - u0) / 16, (v1 - v0) / 16];
      [u0, v0, u1, v1] = [u0 + x0 * du, v1 - y1 * dv, u0 + x1 * du, v1 - y0 * dv];
    }
    for (let k = 0; k < 4; k += 1) {
      const i = face * 4 + k;
      uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    }
  }
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  const lights = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    lights[i * 2] = light[0];
    lights[i * 2 + 1] = light[1];
  }
  geometry.setAttribute('aLight', new Float32BufferAttribute(lights, 2));
  return geometry;
}

function lightAt(world: World, field: LightField, p: readonly number[]): [number, number] {
  const x = Math.floor(p[0] as number);
  const y = Math.floor(p[1] as number);
  const z = Math.floor(p[2] as number);
  if (!world.inside(x, y, z)) return [1, 0];
  const i = world.index(x, y, z);
  return [(field.sky[i] as number) / 15, (field.block[i] as number) / 15];
}

export interface TraceMaterials {
  world: Material;
  lampOn: Material;
  string: Material;
  signal: Material;
  signalOn: Material;
  torch: Material;
}

/** The meshes of the trace objects and how they follow the scene state. */
export class TraceRig {
  readonly root = new Group();
  readonly torches: InstancedMesh;
  private readonly chestLid: Group;
  private readonly lampOff: Mesh;
  private readonly lampOn: Mesh;
  private readonly leverStick: Group;
  private readonly pushers: Mesh[] = [];
  private readonly string: Mesh;
  private readonly signLabel: Mesh;
  private readonly signTexture: CanvasTexture;
  private readonly geometries: BufferGeometry[] = [];
  private readonly meshes: Mesh[] = [];

  constructor(world: World, field: LightField, signText: string) {
    const add = (
      geometry: BufferGeometry,
      x: number,
      y: number,
      z: number,
      parent: Group = this.root,
    ): Mesh => {
      const mesh = new Mesh(geometry);
      mesh.position.set(x, y, z);
      mesh.userData.trace = true;
      this.geometries.push(geometry);
      this.meshes.push(mesh);
      parent.add(mesh);
      return mesh;
    };
    // Chest: body and a lid hinged at the back (north) edge, front to the south.
    const chestLight = lightAt(world, field, [CHEST[0], CHEST[1] + 1, CHEST[2] + 1]);
    const chestTiles = {
      top: TILE.chestTop,
      bottom: TILE.chestTop,
      side: TILE.chestSide,
      front: TILE.chestFront,
    };
    // The chest is 14 pixels wide; the first four rows of its sides belong to the lid.
    const whole = [1, 1, 15, 15] as const;
    add(
      tileBox([0.875, 0.625, 0.875], chestTiles, chestLight, { sides: [1, 5, 15, 15], top: whole }),
      CHEST[0] + 0.0625,
      CHEST[1],
      CHEST[2] + 0.0625,
    );
    this.chestLid = new Group();
    this.chestLid.position.set(CHEST[0] + 0.0625, CHEST[1] + 0.625, CHEST[2] + 0.0625);
    this.root.add(this.chestLid);
    add(
      tileBox([0.875, 0.25, 0.875], chestTiles, chestLight, { sides: [1, 1, 15, 5], top: whole }),
      0,
      0,
      0,
      this.chestLid,
    );

    // Lamp: off and lit version of the block.
    const lampLight = lightAt(world, field, [LAMP[0], LAMP[1], LAMP[2] + 1]);
    this.lampOff = add(
      tileBox([1, 1, 1], { top: TILE.lampOff, bottom: TILE.lampOff, side: TILE.lampOff }, lampLight),
      LAMP[0],
      LAMP[1],
      LAMP[2],
    );
    this.lampOn = add(
      tileBox([1.002, 1.002, 1.002], { top: TILE.lampOn, bottom: TILE.lampOn, side: TILE.lampOn }, [0, 1]),
      LAMP[0] - 0.001,
      LAMP[1] - 0.001,
      LAMP[2] - 0.001,
    );
    this.lampOn.userData.glow = true;

    // Lever on the south face of the wall block, tilting from up to down.
    const leverLight = lightAt(world, field, [LEVER[0], LEVER[1], LEVER[2] + 1]);
    const stoneTiles = { top: TILE.stone, bottom: TILE.stone, side: TILE.stone };
    add(
      tileBox([0.375, 0.5, 0.1875], stoneTiles, leverLight),
      LEVER[0] + 0.3125,
      LEVER[1] + 0.25,
      LEVER[2] + 1,
    );
    this.leverStick = new Group();
    this.leverStick.position.set(LEVER[0] + 0.5, LEVER[1] + 0.5, LEVER[2] + 1.15);
    this.root.add(this.leverStick);
    const stick = add(
      tileBox([0.12, 0.55, 0.12], { top: TILE.planks, bottom: TILE.planks, side: TILE.planks }, leverLight),
      -0.06,
      0,
      -0.06,
      this.leverStick,
    );
    stick.userData.trace = true;

    // Piston door: two pistons in the north wall, each pushes a stone into the doorway.
    for (let i = 0; i < 2; i += 1) {
      const y = DOOR.y0 + i;
      const light = lightAt(world, field, [DOOR.x, y, DOOR.z]);
      add(
        tileBox(
          [1, 1, 1],
          { top: TILE.pistonSide, bottom: TILE.pistonSide, side: TILE.pistonSide, front: TILE.pistonHead },
          light,
        ),
        DOOR.x,
        y,
        DOOR.pistonZ,
      );
      const pusher = add(
        tileBox([0.998, 0.998, 1], stoneTiles, light),
        DOOR.x + 0.001,
        y + 0.001,
        DOOR.z - 1,
      );
      pusher.visible = false;
      this.pushers.push(pusher);
    }

    // Tripwire: a thread across the tunnel between two hooks.
    const wireLight = lightAt(world, field, [TRIPWIRE.x, TRIPWIRE.y, TRIPWIRE.z0]);
    const span = TRIPWIRE.z1 + 1 - TRIPWIRE.z0;
    this.string = add(
      tileBox([0.03, 0.03, span], { top: TILE.string, bottom: TILE.string, side: TILE.string }, wireLight),
      TRIPWIRE.x + 0.485,
      TRIPWIRE.y + 0.12,
      TRIPWIRE.z0,
    );
    for (const z of [TRIPWIRE.z0, TRIPWIRE.z1 + 1 - 0.12]) {
      add(
        tileBox([0.18, 0.3, 0.12], { top: TILE.planks, bottom: TILE.planks, side: TILE.planks }, wireLight),
        TRIPWIRE.x + 0.41,
        TRIPWIRE.y + 0.02,
        z,
      );
    }

    // Sign "ALTE MINE" on the lintel of the frame.
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#b48f57';
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = '#5a3a1c';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 250, 58);
      ctx.fillStyle = '#2a1a0c';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(signText, 128, 34);
    }
    this.signTexture = new CanvasTexture(canvas);
    this.signTexture.colorSpace = SRGBColorSpace;
    const signGeometry = new PlaneGeometry(2, 0.5);
    this.signLabel = new Mesh(signGeometry, new MeshBasicMaterial({ map: this.signTexture }));
    this.signLabel.position.set((FRAME.x0 + FRAME.x1 + 1) / 2, FRAME.top + 1.5, FRAME.z - 0.02);
    this.signLabel.rotation.y = Math.PI;
    this.geometries.push(signGeometry);
    this.root.add(this.signLabel);

    // Torches: one instanced mesh (stick with flame), tilted against their wall.
    const torchGeometry = new BufferGeometry();
    const [u0, v0, u1, v1] = tileUv(TILE.torch);
    const quads: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    for (const angle of [0, Math.PI / 2]) {
      const cx = Math.cos(angle) * 0.25;
      const cz = Math.sin(angle) * 0.25;
      const base = quads.length / 3;
      quads.push(-cx, -0.45, -cz, cx, -0.45, cz, cx, 0.15, cz, -cx, 0.15, -cz);
      uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    torchGeometry.setAttribute('position', new Float32BufferAttribute(quads, 3));
    torchGeometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    torchGeometry.setIndex(index);
    this.geometries.push(torchGeometry);
    this.torches = new InstancedMesh(torchGeometry, undefined, world.torches.length);
    const matrix = new Matrix4();
    const q = new Quaternion();
    world.torches.forEach((torch, i) => {
      const tilt = new Vector3(-torch.facing[1], 0, torch.facing[0]);
      if (tilt.lengthSq() > 0) q.setFromAxisAngle(tilt.normalize(), -0.35);
      else q.identity();
      matrix.compose(new Vector3(...torch.position), q, new Vector3(1, 1, 1));
      this.torches.setMatrixAt(i, matrix);
    });
    this.torches.instanceMatrix.needsUpdate = true;
    this.root.add(this.torches);
  }

  applyMaterials(m: TraceMaterials): void {
    for (const mesh of this.meshes) mesh.material = mesh.userData.glow ? m.lampOn : m.world;
    this.string.material = m.string;
    this.torches.material = m.torch;
  }

  update(state: SceneState): void {
    this.chestLid.rotation.x = -state.chestLid * 1.3;
    this.lampOn.visible = state.lamp;
    this.lampOff.visible = !state.lamp;
    this.leverStick.rotation.x = 0.7 - state.lever * 1.4;
    for (const pusher of this.pushers) {
      pusher.visible = state.piston > 0;
      pusher.position.z = DOOR.z - 1 + state.piston;
    }
    this.string.position.y = TRIPWIRE.y + (state.tripwire ? 0.06 : 0.12);
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    (this.signLabel.material as Material).dispose();
    this.signTexture.dispose();
    this.torches.dispose();
  }
}
