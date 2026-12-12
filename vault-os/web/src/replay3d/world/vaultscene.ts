// (Opus 5.5) Round after stage 10, part C: "vaultscene", the crime scene as text. A JSON file
// (also gzipped) with the bounds, a palette of Minecraft block states and, per chunk
// column, the blocks as palette indices with run lengths in the order y, z, x. Empty air
// layers at the top and the bottom of a column are left out; a missing column is air.
// The format is described in docs/WELTFORMAT.md. Nothing here touches the DOM, so it runs
// in the worker (build.worker.ts), in the tests and in the export task alike.
import type { Vec3 } from '@/data/types';
import { B, type BlockId } from './blocks';
import { resolveState, stateOf, torchState } from './blockNames';
import { finishWorld, type TorchFacing, World, type WorldBounds } from './generate';
import { CHUNK } from './layout';

export const SCENE_FORMAT = 'vaultscene';
export const SCENE_VERSION = 1;

export interface SceneChunk {
  /** Chunk column in world coordinates: cx = floor(x / 16), cz = floor(z / 16). */
  cx: number;
  cz: number;
  /** Layers with blocks, y0 inclusive, y1 exclusive; everything above and below is air. */
  y0: number;
  y1: number;
  /** count, palette index, count, palette index, … over y, then z, then x (inside the bounds). */
  runs: number[];
}

export interface SceneExtras {
  signs?: { pos: Vec3; lines: string[] }[];
  containers?: { pos: Vec3; kind: string; label?: string }[];
}

export interface VaultScene {
  format: typeof SCENE_FORMAT;
  version: typeof SCENE_VERSION;
  /** Name of the world on the server, for example "world". */
  world: string;
  /** "minecraft:overworld", "minecraft:the_nether", … */
  dimension: string;
  /** Exact block bounds of the snapshot (upper bounds exclusive). */
  bounds: WorldBounds;
  /** Minecraft block states, for example "minecraft:oak_log[axis=y]". */
  palette: string[];
  chunks: SceneChunk[];
  /** Middle of the crime scene. */
  focus: Vec3;
  /** Chunk columns with events of the case, written by the exporter. */
  important?: [number, number][];
  extras?: SceneExtras;
  /** Free text: where the snapshot comes from, when it was taken. */
  source?: string;
  createdAt?: string;
}

export type SceneErrorCode = 'json' | 'format' | 'version' | 'field' | 'palette' | 'runs' | 'gzip';

export class SceneError extends Error {
  constructor(
    readonly code: SceneErrorCode,
    detail = '',
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'SceneError';
  }
}

const columnKey = (cx: number, cz: number): string => `${cx},${cz}`;

/** x/z range of a chunk column inside the bounds (upper bounds exclusive). */
export function columnRange(bounds: WorldBounds, cx: number, cz: number) {
  return {
    x0: Math.max(bounds.x0, cx * CHUNK),
    x1: Math.min(bounds.x1, cx * CHUNK + CHUNK),
    z0: Math.max(bounds.z0, cz * CHUNK),
    z1: Math.min(bounds.z1, cz * CHUNK + CHUNK),
  };
}

// ---- export ---------------------------------------------------------------------------------

export interface ExportOptions {
  world?: string;
  dimension?: string;
  focus: Vec3;
  important?: [number, number][];
  extras?: SceneExtras;
  source?: string;
  createdAt?: string;
}

/**
 * Writes cells as chunk columns: `cell(x, y, z)` gives the palette index of a block inside
 * the bounds, palette index 0 must be air. Shared by encodeScene and the size measurement.
 */
export function encodeCells(
  bounds: WorldBounds,
  palette: string[],
  cell: (x: number, y: number, z: number) => number,
  options: ExportOptions,
): VaultScene {
  const b = bounds;
  const columns: [number, number][] = [];
  for (let cz = Math.floor(b.z0 / CHUNK); cz <= Math.floor((b.z1 - 1) / CHUNK); cz += 1)
    for (let cx = Math.floor(b.x0 / CHUNK); cx <= Math.floor((b.x1 - 1) / CHUNK); cx += 1)
      columns.push([cx, cz]);
  const chunks: SceneChunk[] = [];
  for (const [cx, cz] of columns) {
    const r = columnRange(b, cx, cz);
    const layerEmpty = (y: number): boolean => {
      for (let z = r.z0; z < r.z1; z += 1)
        for (let x = r.x0; x < r.x1; x += 1) if (cell(x, y, z) !== 0) return false;
      return true;
    };
    let y0 = b.y0;
    let y1 = b.y1;
    while (y0 < y1 && layerEmpty(y0)) y0 += 1;
    while (y1 > y0 && layerEmpty(y1 - 1)) y1 -= 1;
    if (y0 === y1) continue;
    const runs: number[] = [];
    let current = -1;
    let count = 0;
    for (let y = y0; y < y1; y += 1)
      for (let z = r.z0; z < r.z1; z += 1)
        for (let x = r.x0; x < r.x1; x += 1) {
          const v = cell(x, y, z);
          if (v === current) count += 1;
          else {
            if (count) runs.push(count, current);
            current = v;
            count = 1;
          }
        }
    if (count) runs.push(count, current);
    chunks.push({ cx, cz, y0, y1, runs });
  }
  const scene: VaultScene = {
    format: SCENE_FORMAT,
    version: SCENE_VERSION,
    world: options.world ?? 'world',
    dimension: options.dimension ?? 'minecraft:overworld',
    bounds: { ...b },
    palette,
    chunks,
    focus: options.focus,
  };
  if (options.important?.length) scene.important = options.important;
  if (options.extras) scene.extras = options.extras;
  if (options.source) scene.source = options.source;
  if (options.createdAt) scene.createdAt = options.createdAt;
  return scene;
}

/** Writes a world (blocks plus torches) as a vaultscene. */
export function encodeScene(world: World, options: ExportOptions): VaultScene {
  const palette: string[] = [];
  const indexOf = new Map<string, number>();
  const paletteIndex = (state: string): number => {
    let i = indexOf.get(state);
    if (i === undefined) {
      i = palette.length;
      palette.push(state);
      indexOf.set(state, i);
    }
    return i;
  };
  paletteIndex(stateOf(B.air));
  // Torches are no cells of the raster: they go back into their cells as torch states.
  const torches = new Map<number, number>();
  for (const torch of world.torches) {
    const [x, y, z] = torch.position.map(Math.floor) as unknown as Vec3;
    const [fx, fz] = torch.facing;
    const facing: TorchFacing =
      fx === 0 && fz === 0 ? 'up' : fx > 0 ? 'east' : fx < 0 ? 'west' : fz > 0 ? 'south' : 'north';
    if (world.inside(x, y, z)) torches.set(world.index(x, y, z), paletteIndex(torchState(facing)));
  }
  const byId = new Map<BlockId, number>();
  return encodeCells(
    world.bounds,
    palette,
    (x, y, z) => {
      const i = world.index(x, y, z);
      const torch = torches.get(i);
      if (torch !== undefined) return torch;
      const id = world.data[i] as BlockId;
      let p = byId.get(id);
      if (p === undefined) {
        p = paletteIndex(stateOf(id));
        byId.set(id, p);
      }
      return p;
    },
    options,
  );
}

/**
 * JSON with one chunk per line: still readable in an editor, and a diff shows which chunk
 * changed. About the size of a compact JSON.
 */
export function stringifyScene(scene: VaultScene): string {
  const { chunks, ...head } = scene;
  const body = JSON.stringify(head, null, 1).replace(/\n\s*/g, ' ');
  const lines = chunks.map((c) => JSON.stringify(c));
  return `${body.slice(0, -1).trimEnd()}, "chunks": [\n${lines.join(',\n')}\n]}\n`;
}

// ---- reading --------------------------------------------------------------------------------

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Checks the structure of a parsed file; throws SceneError with a code. */
export function validateScene(input: unknown): VaultScene {
  if (!input || typeof input !== 'object') throw new SceneError('format');
  const s = input as Partial<VaultScene>;
  if (s.format !== SCENE_FORMAT) throw new SceneError('format', String(s.format));
  if (s.version !== SCENE_VERSION) throw new SceneError('version', String(s.version));
  const b = s.bounds as WorldBounds | undefined;
  if (
    !b ||
    ![b.x0, b.x1, b.y0, b.y1, b.z0, b.z1].every(isInt) ||
    b.x1 <= b.x0 ||
    b.y1 <= b.y0 ||
    b.z1 <= b.z0
  )
    throw new SceneError('field', 'bounds');
  // A crime scene, not a whole world: at most 64 × 64 chunk columns and 4096 layers.
  if ((b.x1 - b.x0) * (b.z1 - b.z0) > 1024 * 1024 || b.y1 - b.y0 > 4096)
    throw new SceneError('field', 'bounds too large');
  if (typeof s.world !== 'string' || typeof s.dimension !== 'string') throw new SceneError('field', 'world');
  if (!Array.isArray(s.palette) || s.palette.length === 0 || !s.palette.every((p) => typeof p === 'string'))
    throw new SceneError('field', 'palette');
  if (!Array.isArray(s.focus) || s.focus.length !== 3 || !s.focus.every((v) => typeof v === 'number'))
    throw new SceneError('field', 'focus');
  if (!Array.isArray(s.chunks)) throw new SceneError('field', 'chunks');
  for (const c of s.chunks as SceneChunk[]) {
    if (!c || !isInt(c.cx) || !isInt(c.cz) || !isInt(c.y0) || !isInt(c.y1) || !Array.isArray(c.runs))
      throw new SceneError('field', 'chunk');
    if (c.y0 < b.y0 || c.y1 > b.y1 || c.y1 < c.y0)
      throw new SceneError('field', `chunk ${c.cx},${c.cz} layers`);
  }
  if (
    s.important !== undefined &&
    !(Array.isArray(s.important) && s.important.every((p) => Array.isArray(p) && p.length === 2))
  )
    throw new SceneError('field', 'important');
  return s as VaultScene;
}

/** Text or gzip bytes to a checked scene. */
export async function readScene(input: string | Uint8Array): Promise<VaultScene> {
  let text: string;
  if (typeof input === 'string') text = input;
  else if (input[0] === 0x1f && input[1] === 0x8b) {
    try {
      const stream = new Blob([input as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
      text = await new Response(stream).text();
    } catch {
      throw new SceneError('gzip');
    }
  } else text = new TextDecoder().decode(input);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SceneError('json');
  }
  return validateScene(parsed);
}

export interface SceneInfo {
  chunks: number;
  /** Block kinds in the palette, without air. */
  kinds: number;
  bounds: WorldBounds;
}

export function sceneInfo(scene: VaultScene): SceneInfo {
  const kinds = new Set(scene.palette.map((p) => p.replace(/\[.*$/, '')));
  ['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air'].forEach((a) => kinds.delete(a));
  return { chunks: scene.chunks.length, kinds: kinds.size, bounds: scene.bounds };
}

// ---- selection ------------------------------------------------------------------------------

export type Selection = { mode: 'important' } | { mode: 'radius'; radius: number } | { mode: 'all' };

/** Chunk column of the focus. */
export const focusColumn = (scene: VaultScene): [number, number] => [
  Math.floor(scene.focus[0] / CHUNK),
  Math.floor(scene.focus[2] / CHUNK),
];

/**
 * The chunk columns a selection loads, nearest to the focus first. Important columns come
 * from the file and from the case (events, positions in the window, the witness radius)
 * and get a margin of one column.
 */
export function selectColumns(
  scene: VaultScene,
  selection: Selection,
  important: readonly [number, number][] = [],
): [number, number][] {
  const present = scene.chunks.map((c) => [c.cx, c.cz] as [number, number]);
  const [fx, fz] = focusColumn(scene);
  let keep: (cx: number, cz: number) => boolean;
  if (selection.mode === 'all') keep = () => true;
  else if (selection.mode === 'radius') {
    const r = selection.radius;
    keep = (cx, cz) => Math.max(Math.abs(cx - fx), Math.abs(cz - fz)) <= r;
  } else {
    const marked = new Set<string>();
    for (const [cx, cz] of [...(scene.important ?? []), ...important, [fx, fz] as [number, number]])
      for (let dz = -1; dz <= 1; dz += 1)
        for (let dx = -1; dx <= 1; dx += 1) marked.add(columnKey(cx + dx, cz + dz));
    keep = (cx, cz) => marked.has(columnKey(cx, cz));
  }
  const distance = ([cx, cz]: [number, number]): number => Math.hypot(cx - fx, cz - fz);
  return present.filter(([cx, cz]) => keep(cx, cz)).sort((a, b) => distance(a) - distance(b));
}

// ---- decoding -------------------------------------------------------------------------------

/**
 * Bounds of a selection: the box around its chunk columns inside the file's bounds, all
 * layers. A small selection of a large file keeps the raster (and the light) small.
 */
export function selectionBounds(
  scene: VaultScene,
  chunks: readonly { cx: number; cz: number }[],
): WorldBounds {
  const b = scene.bounds;
  if (chunks.length === 0) return { ...b, x1: b.x0 + 1, z1: b.z0 + 1 };
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const c of chunks) {
    const r = columnRange(b, c.cx, c.cz);
    x0 = Math.min(x0, r.x0);
    x1 = Math.max(x1, r.x1);
    z0 = Math.min(z0, r.z0);
    z1 = Math.max(z1, r.z1);
  }
  return { x0, x1, y0: b.y0, y1: b.y1, z0, z1 };
}

export interface SceneReport {
  /** Chunk columns in the file and loaded. */
  chunks: number;
  loaded: number;
  /** Blocks of unknown states (drawn as grey crates), per state name. */
  unknown: number;
  unknownNames: Record<string, number>;
  blocks: number;
}

/**
 * Builds the world of the selected chunk columns. Other columns stay air. Torches, trees and
 * heights follow from the blocks.
 */
export function decodeScene(
  scene: VaultScene,
  columns: readonly [number, number][] | null = null,
  onProgress?: (done: number, total: number) => void,
): { world: World; report: SceneReport } {
  const resolved = scene.palette.map(resolveState);
  const wanted = columns ? new Set(columns.map(([cx, cz]) => columnKey(cx, cz))) : null;
  const chunks = scene.chunks.filter((c) => !wanted || wanted.has(columnKey(c.cx, c.cz)));
  const world = new World(wanted ? selectionBounds(scene, chunks) : scene.bounds);
  const torches = new Map<number, TorchFacing>();
  const report: SceneReport = {
    chunks: scene.chunks.length,
    loaded: 0,
    unknown: 0,
    unknownNames: {},
    blocks: 0,
  };
  const b = scene.bounds;
  chunks.forEach((chunk, n) => {
    const r = columnRange(b, chunk.cx, chunk.cz);
    const width = r.x1 - r.x0;
    const depth = r.z1 - r.z0;
    if (width <= 0 || depth <= 0)
      throw new SceneError('field', `chunk ${chunk.cx},${chunk.cz} outside the bounds`);
    const total = width * depth * (chunk.y1 - chunk.y0);
    let cell = 0;
    const runs = chunk.runs;
    for (let i = 0; i < runs.length; i += 2) {
      const count = runs[i] as number;
      const index = runs[i + 1] as number;
      if (!isInt(count) || count <= 0 || !isInt(index))
        throw new SceneError('runs', `chunk ${chunk.cx},${chunk.cz}`);
      const state = resolved[index];
      if (!state) throw new SceneError('palette', `index ${index} in chunk ${chunk.cx},${chunk.cz}`);
      if (cell + count > total) throw new SceneError('runs', `chunk ${chunk.cx},${chunk.cz} too long`);
      if (!state.known) {
        report.unknown += count;
        const name = scene.palette[index] as string;
        report.unknownNames[name] = (report.unknownNames[name] ?? 0) + count;
      }
      if (state.id !== B.air || state.torch) {
        for (let k = 0; k < count; k += 1) {
          const c = cell + k;
          const x = r.x0 + (c % width);
          const z = r.z0 + (Math.floor(c / width) % depth);
          const y = chunk.y0 + Math.floor(c / (width * depth));
          const at = world.index(x, y, z);
          if (state.torch) torches.set(at, state.torch);
          else world.data[at] = state.id;
        }
        if (!state.torch) report.blocks += count;
      }
      cell += count;
    }
    if (cell !== total) throw new SceneError('runs', `chunk ${chunk.cx},${chunk.cz} too short`);
    report.loaded += 1;
    onProgress?.(n + 1, chunks.length);
  });
  // A selection marks its columns as loaded; without one the whole bounds are (columns the
  // file leaves out are air, which is what they hold).
  world.loaded = wanted ? new Set(chunks.map((c) => columnKey(c.cx, c.cz))) : null;
  finishWorld(world, torches);
  return { world, report };
}
