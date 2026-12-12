// (Opus 5.5) Round after stage 10, part C: from a vaultscene to the parts of the 3D world.
// Decode the selected chunk columns, light them and mesh them nearest first until the
// budget is reached. Pure code without the DOM: it runs in build.worker.ts, in the tests and,
// where no worker starts, on the main thread.
import { computeLight, type LightField } from './light';
import { buildMeshes, type MeshBudget, type MeshData, Mesher } from './mesh';
import type { World } from './generate';
import {
  decodeScene,
  type SceneReport,
  selectColumns,
  type Selection,
  selectionBounds,
  type VaultScene,
} from './vaultscene';

/**
 * Budget of one build at "Hoch". The frame draws the surface meshes twice (moon shadow) and
 * adds figures, sky and effects: with 68,376 world triangles and 57 meshes the demo frame
 * peaked at 98,574 triangles and 118 draw calls. 100,000 world triangles and 100 meshes keep
 * the frame inside PLAN 12.8 (150,000 triangles, 250 draw calls).
 */
export const BUILD_BUDGET: MeshBudget = { triangles: 100_000, calls: 100 };

/**
 * At most this many cells in the raster of one build (1 byte of blocks plus 2 bytes of light
 * and 1 byte for the mesher each, so about 160 MB). Radius 8 of a world from -64 to 320
 * (17 × 17 columns, 28.4 million cells) still fits.
 */
export const MAX_BUILD_CELLS = 40_000_000;

/** The nearest columns whose box stays within the cell limit (columns come nearest first). */
export function limitColumns(
  scene: VaultScene,
  columns: readonly [number, number][],
  maxCells: number = MAX_BUILD_CELLS,
): [number, number][] {
  const out: [number, number][] = [];
  const height = scene.bounds.y1 - scene.bounds.y0;
  for (const column of columns) {
    const b = selectionBounds(
      scene,
      [...out, column].map(([cx, cz]) => ({ cx, cz })),
    );
    if (out.length > 0 && (b.x1 - b.x0) * (b.z1 - b.z0) * height > maxCells) break;
    out.push(column);
  }
  return out;
}

export interface BuildOptions {
  selection: Selection;
  /** Chunk columns with events of the case (they get a margin of one column). */
  important?: readonly [number, number][];
  budget?: MeshBudget | null;
}

export type BuildPhase = 'decode' | 'light' | 'mesh';

export interface BuildProgress {
  phase: BuildPhase;
  done: number;
  total: number;
  triangles: number;
}

export interface BuildReport extends SceneReport {
  /** Columns the selection asked for, and the columns that got meshes. */
  selected: number;
  built: [number, number][];
  /** True when the budget stopped the build before the farthest columns. */
  stopped: boolean;
  /** What stopped it: the triangle and mesh budget, or the cell limit of the raster. */
  limit: 'budget' | 'memory' | null;
  triangles: number;
  meshes: number;
  ms: { decode: number; light: number; mesh: number };
  /** Where it ran: in the Web Worker or, as the fallback, on the main thread. */
  where: 'worker' | 'main';
}

export interface BuiltWorld {
  world: World;
  field: LightField;
  meshes: MeshData[];
  report: BuildReport;
}

export function buildScene(
  scene: VaultScene,
  options: BuildOptions,
  onProgress: (progress: BuildProgress) => void = () => undefined,
): BuiltWorld {
  const selected = selectColumns(scene, options.selection, options.important ?? []);
  const columns = limitColumns(scene, selected);
  const memory = columns.length < selected.length;
  const t0 = performance.now();
  const all = columns.length === scene.chunks.length && options.selection.mode === 'all';
  const { world, report } = decodeScene(scene, all ? null : columns, (done, total) =>
    onProgress({ phase: 'decode', done, total, triangles: 0 }),
  );
  const t1 = performance.now();
  onProgress({ phase: 'light', done: 0, total: 1, triangles: 0 });
  const field = computeLight(world);
  const t2 = performance.now();
  const mesher = new Mesher(world, field);
  const budget = options.budget === undefined ? BUILD_BUDGET : options.budget;
  const result = buildMeshes(mesher, columns, budget, (done, total, triangles) =>
    onProgress({ phase: 'mesh', done, total, triangles }),
  );
  const t3 = performance.now();
  // Columns the budget left out are not part of the world: figures there become markers.
  if (result.stopped) world.loaded = new Set(result.built.map(([cx, cz]) => `${cx},${cz}`));
  return {
    world,
    field,
    meshes: result.meshes,
    report: {
      ...report,
      selected: selected.length,
      built: result.built,
      stopped: result.stopped || memory,
      limit: memory ? 'memory' : result.stopped ? 'budget' : null,
      triangles: result.triangles,
      meshes: result.meshes.length,
      ms: { decode: t1 - t0, light: t2 - t1, mesh: t3 - t2 },
      where: 'main',
    },
  };
}
