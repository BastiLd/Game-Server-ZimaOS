// Chunk meshing (PLAN 11.3). (Opus 5.5) Only visible faces, ambient occlusion at the
// corners, sky and block light averaged per vertex. Chunks of 16³ are meshed and then
// joined per column of chunks and per material, which keeps the draw calls low (12.8).
import { BLOCKS, type BlockId, TILE, type DrawKind } from './blocks';
import type { World } from './generate';
import type { LightField } from './light';
import { CHUNK } from './layout';

export type MeshKind = 'opaque' | 'cutout' | 'lava' | 'roof';

export interface MeshData {
  kind: MeshKind;
  /** Column of chunks (x, z) the data belongs to; the roof has its own mesh. */
  column: [number, number];
  /**
   * (Opus 5.5) Opaque blocks are split at Y 56: only the surface band casts the moon shadow,
   * which keeps the shadow pass inside the triangle budget of PLAN 12.8.
   */
  band: 'surface' | 'deep';
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** Ambient occlusion as grey vertex colour. */
  colors: Float32Array;
  /** Sky and block light, 0 to 1. */
  light: Float32Array;
  indices: Uint32Array;
  faces: number;
}

interface Face {
  n: [number, number, number];
  u: [number, number, number];
  v: [number, number, number];
  o: [number, number, number];
  dir: 'top' | 'bottom' | 'side';
  front: boolean;
}

// u × v = n, so the corners (0,0) (1,0) (1,1) (0,1) run counter-clockwise seen from outside.
const FACES: Face[] = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], o: [1, 0, 1], dir: 'side', front: false },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], o: [0, 0, 0], dir: 'side', front: false },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], o: [0, 0, 1], dir: 'side', front: true },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], o: [1, 0, 0], dir: 'side', front: false },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], o: [0, 1, 1], dir: 'top', front: false },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], o: [0, 0, 0], dir: 'bottom', front: false },
];
const AO_LEVELS = [0.42, 0.62, 0.8, 1];
export const ATLAS_SIZE = 320;
export const TILE_CELL = 20;

/** Inner 16 × 16 region of an atlas tile in UV space (v points up). */
export function tileUv(tile: number): [number, number, number, number] {
  const col = tile % 16;
  const row = Math.floor(tile / 16);
  const u0 = (col * TILE_CELL + 2) / ATLAS_SIZE;
  const u1 = (col * TILE_CELL + 18) / ATLAS_SIZE;
  const v1 = 1 - (row * TILE_CELL + 2) / ATLAS_SIZE;
  const v0 = 1 - (row * TILE_CELL + 18) / ATLAS_SIZE;
  return [u0, v0, u1, v1];
}

class Builder {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  light: number[] = [];
  indices: number[] = [];
  faces = 0;

  /** Lengths of all arrays, to take back what one column added (budget stop). */
  mark(): number[] {
    return [
      this.positions.length,
      this.normals.length,
      this.uvs.length,
      this.colors.length,
      this.light.length,
      this.indices.length,
      this.faces,
    ];
  }

  reset(mark: readonly number[]): void {
    const [p, n, u, c, l, i, f] = mark as [number, number, number, number, number, number, number];
    this.positions.length = p;
    this.normals.length = n;
    this.uvs.length = u;
    this.colors.length = c;
    this.light.length = l;
    this.indices.length = i;
    this.faces = f;
  }

  data(kind: MeshKind, column: [number, number], band: 'surface' | 'deep'): MeshData {
    return {
      kind,
      column,
      band,
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      uvs: new Float32Array(this.uvs),
      colors: new Float32Array(this.colors),
      light: new Float32Array(this.light),
      indices: new Uint32Array(this.indices),
      faces: this.faces,
    };
  }
}

const KIND_OF: Partial<Record<DrawKind, MeshKind>> = {
  opaque: 'opaque',
  cutout: 'cutout',
  lava: 'lava',
  roof: 'roof',
};

/** Opaque blocks below this height go into the deep meshes (no shadow casting). */
export const SHADOW_BAND = 56;

/**
 * (Opus 5.5) Round after stage 10, part C: limits of one build. The build stops before the
 * column that would exceed them (the columns come nearest first).
 */
export interface MeshBudget {
  triangles: number;
  calls: number;
}

export class Mesher {
  /** Per cell: 1 opaque, 2 opaque but not hiding (roof). Outside the world everything is air. */
  private readonly opq: Uint8Array;
  private readonly roofBuilder = new Builder();
  /** Index offsets of the six neighbours, in the order of FACES. */
  private readonly neighbour: number[];

  constructor(
    private readonly world: World,
    private readonly field: LightField,
  ) {
    this.opq = new Uint8Array(world.data.length);
    for (let i = 0; i < world.data.length; i += 1) {
      const def = BLOCKS[world.data[i] as BlockId];
      this.opq[i] = def.opaque ? (def.draw === 'roof' ? 2 : 1) : 0;
    }
    const { x, z } = world.size;
    this.neighbour = [1, -1, x, -x, x * z, -x * z];
  }

  /** Local cell index or -1 outside. */
  private at(x: number, y: number, z: number): number {
    const { bounds, size } = this.world;
    const lx = x - bounds.x0;
    const ly = y - bounds.y0;
    const lz = z - bounds.z0;
    if (lx < 0 || ly < 0 || lz < 0 || lx >= size.x || ly >= size.y || lz >= size.z) return -1;
    return lx + size.x * (lz + size.z * ly);
  }

  private occludes(x: number, y: number, z: number): boolean {
    const i = this.at(x, y, z);
    return i >= 0 && (this.opq[i] as number) > 0;
  }

  private emit(b: Builder, id: BlockId, x: number, y: number, z: number, face: Face, kind: MeshKind): void {
    const def = BLOCKS[id];
    const tile =
      face.dir === 'top'
        ? def.tiles.top
        : face.dir === 'bottom'
          ? def.tiles.bottom
          : face.front && def.tiles.front !== undefined
            ? def.tiles.front
            : def.tiles.side;
    const [u0, v0, u1, v1] = tileUv(tile);
    const { n, u, v, o } = face;
    const fx = x + n[0];
    const fy = y + n[1];
    const fz = z + n[2];
    const base = b.positions.length / 3;
    const { sky: skyField, block: blockField } = this.field;
    // Lava sits a little lower than a full block.
    const lavaTop = kind === 'lava' ? 0.875 : 1;
    let ao0 = 0;
    let ao1 = 0;
    let ao2 = 0;
    let ao3 = 0;
    for (let k = 0; k < 4; k += 1) {
      const cu = k === 1 || k === 2 ? 1 : 0;
      const cv = k >= 2 ? 1 : 0;
      const su = cu ? 1 : -1;
      const sv = cv ? 1 : -1;
      const ax = fx + u[0] * su;
      const ay = fy + u[1] * su;
      const az = fz + u[2] * su;
      const bx = fx + v[0] * sv;
      const by = fy + v[1] * sv;
      const bz = fz + v[2] * sv;
      const cx = ax + v[0] * sv;
      const cy = ay + v[1] * sv;
      const cz = az + v[2] * sv;
      const o1 = this.occludes(ax, ay, az);
      const o2 = this.occludes(bx, by, bz);
      const oc = this.occludes(cx, cy, cz);
      const level = o1 && o2 ? 0 : 3 - Number(o1) - Number(o2) - Number(oc);
      if (k === 0) ao0 = level;
      else if (k === 1) ao1 = level;
      else if (k === 2) ao2 = level;
      else ao3 = level;
      let sky = 0;
      let block = 0;
      let count = 0;
      const add = (px: number, py: number, pz: number): void => {
        const i = this.at(px, py, pz);
        if (i < 0) {
          sky += 15;
          count += 1;
          return;
        }
        if ((this.opq[i] as number) > 0) return;
        sky += skyField[i] as number;
        block += blockField[i] as number;
        count += 1;
      };
      add(fx, fy, fz);
      add(ax, ay, az);
      add(bx, by, bz);
      if (!(o1 && o2)) add(cx, cy, cz);
      const px = x + o[0] + u[0] * cu + v[0] * cv;
      let py = y + o[1] + u[1] * cu + v[1] * cv;
      const pz = z + o[2] + u[2] * cu + v[2] * cv;
      if (py > y) py = y + lavaTop;
      b.positions.push(px, py, pz);
      b.normals.push(n[0], n[1], n[2]);
      b.uvs.push(cu ? u1 : u0, cv ? v1 : v0);
      const shade = AO_LEVELS[level] as number;
      b.colors.push(shade, shade, shade);
      b.light.push(count ? sky / count / 15 : 0, count ? block / count / 15 : 0);
    }
    // Flip the diagonal so that the darker corners do not bleed across the quad.
    if (ao0 + ao2 < ao1 + ao3) b.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    else b.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    b.faces += 1;
  }

  /**
   * Meshes of one chunk column (aligned to world coordinates, cx = floor(x / 16)), per kind
   * and band. Roof faces go into the shared roof mesh (`roof()`).
   */
  column(cx: number, cz: number): MeshData[] {
    const out: MeshData[] = [];
    const { bounds, size } = this.world;
    const SIZE = size;
    const NEIGHBOUR = this.neighbour;
    const data = this.world.data;
    const builders: Record<Exclude<MeshKind, 'roof'>, Builder> = {
      opaque: new Builder(),
      cutout: new Builder(),
      lava: new Builder(),
    };
    const deep = new Builder();
    const roof = this.roofBuilder;
    const x0 = Math.max(bounds.x0, cx * CHUNK);
    const z0 = Math.max(bounds.z0, cz * CHUNK);
    const xEnd = Math.min(cx * CHUNK + CHUNK, bounds.x1);
    const zEnd = Math.min(cz * CHUNK + CHUNK, bounds.z1);
    for (let ly = 0; ly < SIZE.y; ly += 1) {
      for (let z = z0; z < zEnd; z += 1) {
        const lz = z - bounds.z0;
        let i = x0 - bounds.x0 + SIZE.x * (lz + SIZE.z * ly);
        for (let x = x0; x < xEnd; x += 1, i += 1) {
          const id = data[i] as BlockId;
          if (id === 0) continue;
          const kind = KIND_OF[BLOCKS[id].draw];
          if (!kind) continue;
          const lx = x - bounds.x0;
          const b =
            kind === 'roof'
              ? roof
              : kind === 'opaque' && ly + bounds.y0 < SHADOW_BAND
                ? deep
                : builders[kind];
          const solidKind = kind === 'opaque' || kind === 'roof';
          for (let f = 0; f < 6; f += 1) {
            const face = FACES[f] as Face;
            const nx = lx + face.n[0];
            const ny = ly + face.n[1];
            const nz = lz + face.n[2];
            let show = true;
            if (nx >= 0 && ny >= 0 && nz >= 0 && nx < SIZE.x && ny < SIZE.y && nz < SIZE.z) {
              const ni = i + (NEIGHBOUR[f] as number);
              const o = this.opq[ni] as number;
              // The roof hides nothing, so the walls stay closed when it fades out.
              show = solidKind ? o !== 1 : o === 0 && data[ni] !== id;
            }
            if (show) this.emit(b, id, x, ly + bounds.y0, z, face, kind);
          }
        }
      }
    }
    for (const kind of ['opaque', 'cutout', 'lava'] as const) {
      if (builders[kind].faces > 0)
        out.push(builders[kind].data(kind, [cx, cz], kind === 'lava' ? 'deep' : 'surface'));
    }
    if (deep.faces > 0) out.push(deep.data('opaque', [cx, cz], 'deep'));
    return out;
  }

  /** Roof faces so far, and a way to take back the last column's (budget stop). */
  roofMark(): number[] {
    return this.roofBuilder.mark();
  }

  roofReset(mark: readonly number[]): void {
    this.roofBuilder.reset(mark);
  }

  /** The roof of every column built so far, or null without roof blocks. */
  roof(): MeshData | null {
    return this.roofBuilder.faces > 0 ? this.roofBuilder.data('roof', [-1, -1], 'surface') : null;
  }

  /** All meshes of the world: per column of chunks and kind, plus the roof. */
  build(): MeshData[] {
    return buildMeshes(this, this.world.columns()).meshes;
  }
}

/**
 * (Opus 5.5) Round after stage 10, part C: meshes column by column in the given order (nearest
 * first) until the budget would be exceeded. The roof counts as one more call.
 */
export function buildMeshes(
  mesher: Mesher,
  order: readonly [number, number][],
  budget: MeshBudget | null = null,
  onProgress?: (done: number, total: number, triangles: number) => void,
): { meshes: MeshData[]; built: [number, number][]; stopped: boolean; triangles: number } {
  const meshes: MeshData[] = [];
  const built: [number, number][] = [];
  let triangles = 0;
  let stopped = false;
  for (const [cx, cz] of order) {
    const mark = mesher.roofMark();
    const column = mesher.column(cx, cz);
    const roofMore = (mesher.roofMark()[6] as number) - (mark[6] as number);
    const more = column.reduce((sum, m) => sum + m.faces * 2, 0) + roofMore * 2;
    if (budget && (triangles + more > budget.triangles || meshes.length + column.length + 1 > budget.calls)) {
      mesher.roofReset(mark);
      stopped = true;
      break;
    }
    meshes.push(...column);
    built.push([cx, cz]);
    triangles += more;
    onProgress?.(built.length, order.length, triangles);
  }
  const roof = mesher.roof();
  if (roof) meshes.push(roof);
  return { meshes, built, stopped, triangles };
}

/** Lava frames are four tiles side by side; the shader shifts the U coordinate. */
export const LAVA_FRAME_STEP = TILE_CELL / ATLAS_SIZE;
export const LAVA_FIRST_TILE = TILE.lava0;
