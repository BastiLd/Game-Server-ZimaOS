// The diorama of REPLAY.exe (PLAN 11.3): 68 × 68 × 88 blocks, built deterministically
// from the seed when the window opens. (Opus 5.5)
import type { Vec3 } from '@/data/types';
import { B, BLOCKS, type BlockId, TORCH_LIGHT } from './blocks';
import {
  BENCH,
  BOUNDS,
  CHAMBER,
  CHEST,
  DOOR,
  FRAME,
  HUT,
  LAMP,
  LAVA,
  NICHE,
  PATH,
  RAMP,
  RAMP_ANGLE,
  rampAngle,
  rampFeet,
  rampPoint,
  SHAFT,
  SIZE,
  SURFACE,
  type TorchSpot,
  TUNNEL,
} from './layout';

/** Small seeded hash in [0, 1). */
export function hash3(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Value noise on a coarse grid, in [0, 1). */
export function valueNoise(x: number, z: number, cell: number, seed: number): number {
  const gx = Math.floor(x / cell);
  const gz = Math.floor(z / cell);
  const fx = smooth(x / cell - gx);
  const fz = smooth(z / cell - gz);
  const a = hash3(gx, 0, gz, seed);
  const b = hash3(gx + 1, 0, gz, seed);
  const c = hash3(gx, 0, gz + 1, seed);
  const d = hash3(gx + 1, 0, gz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function segmentDistance(px: number, pz: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = dx * dx + dz * dz;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / len));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

export function polylineDistance(px: number, pz: number, line: readonly [number, number][]): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < line.length; i += 1) {
    best = Math.min(
      best,
      segmentDistance(px, pz, line[i - 1] as [number, number], line[i] as [number, number]),
    );
  }
  return best;
}

/** Surface stretches that stay flat: walks of the figures above ground (see `choreo/paths.ts`). */
const FLAT_LINES: [number, number][][] = [
  PATH,
  [
    [150, -10],
    [148.5, -24.5],
    [140.6, -24.6],
  ],
  [
    [118, -52],
    [118, -54],
  ],
];

export class World {
  readonly data = new Uint8Array(SIZE.x * SIZE.y * SIZE.z);
  /** Highest solid block of each column (for the sky light and the fallback map). */
  readonly height = new Int16Array(SIZE.x * SIZE.z);
  readonly torches: TorchSpot[] = [];
  readonly trees: Vec3[] = [];

  index(x: number, y: number, z: number): number {
    return x - BOUNDS.x0 + SIZE.x * (z - BOUNDS.z0 + SIZE.z * (y - BOUNDS.y0));
  }

  inside(x: number, y: number, z: number): boolean {
    return (
      x >= BOUNDS.x0 && x < BOUNDS.x1 && y >= BOUNDS.y0 && y < BOUNDS.y1 && z >= BOUNDS.z0 && z < BOUNDS.z1
    );
  }

  get(x: number, y: number, z: number): BlockId {
    if (!this.inside(x, y, z)) return B.air;
    return this.data[this.index(x, y, z)] as BlockId;
  }

  set(x: number, y: number, z: number, block: BlockId): void {
    if (this.inside(x, y, z)) this.data[this.index(x, y, z)] = block;
  }

  solid(x: number, y: number, z: number): boolean {
    return BLOCKS[this.get(Math.floor(x), Math.floor(y), Math.floor(z))].solid;
  }

  /**
   * Feet height of a figure standing at x/z near a height: the top of the floor block
   * under that point. Starts inside a block: climbs out; starts in the air: falls down.
   */
  feet(x: number, z: number, near: number): number {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    let y = Math.floor(near + 0.5);
    if (BLOCKS[this.get(bx, y, bz)].solid) {
      while (y < BOUNDS.y1 && BLOCKS[this.get(bx, y, bz)].solid) y += 1;
      return y;
    }
    while (y > BOUNDS.y0 && !BLOCKS[this.get(bx, y - 1, bz)].solid) y -= 1;
    return y;
  }

  top(x: number, z: number): number {
    return this.height[x - BOUNDS.x0 + SIZE.x * (z - BOUNDS.z0)] ?? SURFACE;
  }
}

function fillBox(
  world: World,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  block: BlockId,
): void {
  for (let y = y0; y <= y1; y += 1)
    for (let z = z0; z <= z1; z += 1) for (let x = x0; x <= x1; x += 1) world.set(x, y, z, block);
}

function terrain(world: World, seed: number): void {
  const hutCx = (HUT.x0 + HUT.x1 + 1) / 2;
  const hutCz = (HUT.z0 + HUT.z1 + 1) / 2;
  for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 1) {
    for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 1) {
      const cx = x + 0.5;
      const cz = z + 0.5;
      // Flat within six blocks of the hut and the mine entrance and along the walks.
      const hut = Math.max(Math.abs(cx - hutCx) - 4.5, Math.abs(cz - hutCz) - 4.5, 0);
      const mine = Math.max(0, Math.hypot(cx - RAMP.cx, cz - RAMP.cz) - RAMP.outer);
      let near = Math.min(hut, mine);
      for (const line of FLAT_LINES) near = Math.min(near, polylineDistance(cx, cz, line));
      const mask = smooth(Math.max(0, Math.min(1, (near - 6) / 5)));
      const hill = (valueNoise(x, z, 11, seed) * 2 - 1) * 2.4 + (valueNoise(x, z, 5, seed + 7) - 0.5);
      const top = SURFACE + Math.max(-2, Math.min(2, Math.round(hill * mask)));
      for (let y = BOUNDS.y0; y <= top; y += 1) {
        let block: BlockId = B.stone;
        if (y === BOUNDS.y0) block = B.bedrock;
        else if (y <= -1) block = B.deepslate;
        else if (y === top) block = B.grass;
        else if (y >= top - 3) block = B.dirt;
        world.set(x, y, z, block);
      }
    }
  }
  // The dirt path, sunk by one block on the last stretch before the entrance.
  for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 1) {
    for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 1) {
      const d = polylineDistance(x + 0.5, z + 0.5, PATH);
      if (d > 1.1) continue;
      if (Math.hypot(x + 0.5 - 141, z + 0.5 + 22) < 8.5) {
        world.set(x, SURFACE, z, B.air);
        world.set(x, SURFACE - 1, z, B.path);
      } else world.set(x, SURFACE, z, B.path);
    }
  }
}

/** Carves the 2.5 turns of the spiral ramp (PLAN 11.3). */
function ramp(world: World): void {
  const reach = Math.ceil(RAMP.outer) + 1;
  for (let z = RAMP.cz - reach; z <= RAMP.cz + reach; z += 1) {
    for (let x = RAMP.cx - reach; x <= RAMP.cx + reach; x += 1) {
      const r = Math.hypot(x + 0.5 - RAMP.cx, z + 0.5 - RAMP.cz);
      if (r < RAMP.inner || r > RAMP.outer) continue;
      const base = rampAngle(x + 0.5, z + 0.5);
      for (let k = -1; k <= 3; k += 1) {
        const angle = base + k * 2 * Math.PI;
        if (angle < -0.5 || angle > RAMP_ANGLE + 0.5) continue;
        const feet = rampFeet(angle);
        world.set(x, feet - 1, z, world.get(x, feet - 1, z) === B.air ? B.stone : world.get(x, feet - 1, z));
        for (let y = feet; y < feet + RAMP.headroom; y += 1) world.set(x, y, z, B.air);
      }
    }
  }
  // A torch every eight blocks on the outer wall.
  for (let arc = 8; arc < RAMP_ANGLE * RAMP.radius; arc += 8) {
    const angle = arc / RAMP.radius;
    const [x, z] = rampPoint(angle, RAMP.outer - 0.15);
    world.torches.push({
      position: [x, rampFeet(angle) + 2.1, z],
      facing: [-Math.sin(angle), Math.cos(angle)],
    });
  }
}

function underground(world: World): void {
  fillBox(world, TUNNEL.x0, TUNNEL.x1, TUNNEL.y0, TUNNEL.y1, TUNNEL.z0, TUNNEL.z1, B.air);
  // The piston door narrows the tunnel to a doorway of 1 × 2 blocks.
  fillBox(world, DOOR.x, DOOR.x, TUNNEL.y0, TUNNEL.y1, TUNNEL.z0, TUNNEL.z1, B.stone);
  fillBox(world, DOOR.x, DOOR.x, DOOR.y0, DOOR.y1, DOOR.z, DOOR.z, B.air);
  fillBox(world, DOOR.x, DOOR.x, DOOR.y0, DOOR.y1, DOOR.pistonZ, DOOR.pistonZ, B.piston);
  fillBox(world, CHAMBER.x0, CHAMBER.x1, CHAMBER.y0, CHAMBER.y1, CHAMBER.z0, CHAMBER.z1, B.air);
  fillBox(world, LAVA.x0, LAVA.x1, LAVA.y, LAVA.y, LAVA.z0, LAVA.z1, B.lava);
  fillBox(world, NICHE.x0, NICHE.x1, NICHE.y0, NICHE.y1, NICHE.z0, NICHE.z1, B.air);
  fillBox(world, SHAFT.x, SHAFT.x, SHAFT.y0, SHAFT.y1, SHAFT.z, SHAFT.z, B.air);
  world.set(LAMP[0], LAMP[1], LAMP[2], B.lamp);
  const t = 14.3;
  world.torches.push(
    { position: [CHAMBER.x0 + 0.15, t, -11.5], facing: [1, 0] },
    { position: [CHAMBER.x1 + 0.85, t, -11.5], facing: [-1, 0] },
    { position: [152.5, t, CHAMBER.z0 + 0.15], facing: [0, 1] },
    { position: [151.5, t, CHAMBER.z1 + 0.85], facing: [0, -1] },
  );
}

function hut(world: World): void {
  const { x0, x1, z0, z1, floor, wallTop, roof } = HUT;
  fillBox(world, x0, x1, floor, floor, z0, z1, B.planks);
  fillBox(world, x0, x1, floor + 1, roof + 2, z0, z1, B.air);
  for (let y = floor + 1; y <= wallTop; y += 1) {
    for (let z = z0; z <= z1; z += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const edgeX = x === x0 || x === x1;
        const edgeZ = z === z0 || z === z1;
        if (!edgeX && !edgeZ) continue;
        world.set(x, y, z, edgeX && edgeZ ? B.log : B.planks);
      }
    }
  }
  // Door in the south wall, two windows.
  world.set(122, 64, z1, B.air);
  world.set(122, 65, z1, B.air);
  world.set(x0, 65, -40, B.glass);
  world.set(x1, 65, -40, B.glass);
  // Gable roof up to Y 68: eaves one lower on both long sides.
  fillBox(world, x0, x1, roof, roof, z0 - 1, z1 + 1, B.roof);
  fillBox(world, x0 - 1, x0 - 1, roof - 1, roof - 1, z0 - 1, z1 + 1, B.roof);
  fillBox(world, x1 + 1, x1 + 1, roof - 1, roof - 1, z0 - 1, z1 + 1, B.roof);
  world.set(BENCH[0], BENCH[1], BENCH[2], B.bench);
  world.set(CHEST[0], CHEST[1], CHEST[2], B.chest);
  world.torches.push(
    { position: [119.5, 66.3, z0 + 1.15], facing: [0, 1] },
    { position: [124.5, 66.3, z0 + 1.15], facing: [0, 1] },
  );
}

function mineEntrance(world: World): void {
  for (const x of [FRAME.x0, FRAME.x1]) fillBox(world, x, x, SURFACE - 1, FRAME.top, FRAME.z, FRAME.z, B.log);
  fillBox(world, FRAME.x0, FRAME.x1, FRAME.top + 1, FRAME.top + 1, FRAME.z, FRAME.z, B.log);
  world.torches.push(
    { position: [FRAME.x0 + 0.5, 65.6, FRAME.z - 0.15], facing: [0, -1] },
    { position: [FRAME.x1 + 0.5, 65.6, FRAME.z - 0.15], facing: [0, -1] },
  );
}

/** Six to eight trees around the hut, away from the walks. */
function trees(world: World, seed: number): void {
  const spots: [number, number][] = [
    [110, -47],
    [111, -37],
    [113, -28],
    [130, -47],
    [132, -40],
    [126, -57],
    [109, -57],
    [134, -53],
  ];
  spots.forEach(([sx, sz], i) => {
    if (i >= 6 + Math.floor(hash3(i, 1, 2, seed) * 3)) return;
    const x = sx + Math.floor(hash3(i, 3, 4, seed) * 3) - 1;
    const z = sz + Math.floor(hash3(i, 5, 6, seed) * 3) - 1;
    let ground = SURFACE + 3;
    while (ground > SURFACE - 4 && !BLOCKS[world.get(x, ground, z)].solid) ground -= 1;
    const height = 4 + Math.floor(hash3(i, 7, 8, seed) * 2);
    const top = ground + height;
    for (let y = top - 2; y <= top + 1; y += 1) {
      const radius = y >= top ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const corner = Math.abs(dx) === radius && Math.abs(dz) === radius;
          if (corner && (y === top + 1 || hash3(x + dx, y, z + dz, seed) < 0.5)) continue;
          if (world.get(x + dx, y, z + dz) === B.air) world.set(x + dx, y, z + dz, B.leaves);
        }
      }
    }
    for (let y = ground + 1; y <= top; y += 1) world.set(x, y, z, B.log);
    world.trees.push([x + 0.5, ground + 1, z + 0.5]);
  });
}

/** SpielerA's building loop: a wall of planks north of him that never gets finished. */
function ownerWall(world: World): void {
  fillBox(world, 116, 120, SURFACE + 1, SURFACE + 1, -54, -54, B.planks);
  fillBox(world, 117, 118, SURFACE + 2, SURFACE + 2, -54, -54, B.planks);
}

function heights(world: World): void {
  for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 1) {
    for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 1) {
      let y = BOUNDS.y1 - 1;
      while (y > BOUNDS.y0 && !BLOCKS[world.get(x, y, z)].opaque) y -= 1;
      world.height[x - BOUNDS.x0 + SIZE.x * (z - BOUNDS.z0)] = y;
    }
  }
}

export function generateWorld(seed: number): World {
  const world = new World();
  terrain(world, seed);
  ramp(world);
  underground(world);
  hut(world);
  mineEntrance(world);
  trees(world, seed);
  ownerWall(world);
  heights(world);
  return world;
}

/** Cells that give block light (PLAN 11.3: torch 14, lava 15; the lamp is a live light). */
export function lightSources(world: World): { index: number; level: number }[] {
  const out: { index: number; level: number }[] = [];
  for (const torch of world.torches) {
    const [x, y, z] = torch.position;
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (world.inside(bx, by, bz) && !BLOCKS[world.get(bx, by, bz)].opaque)
      out.push({ index: world.index(bx, by, bz), level: TORCH_LIGHT });
  }
  for (let i = 0; i < world.data.length; i += 1) {
    const light = BLOCKS[world.data[i] as BlockId].light;
    if (light > 0) out.push({ index: i, level: light });
  }
  return out;
}
