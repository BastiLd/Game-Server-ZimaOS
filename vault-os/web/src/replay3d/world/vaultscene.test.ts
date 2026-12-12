// (Opus 5.5) Round after stage 10, part C: the crime scene as text (vaultscene).
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { CASE_IDS } from '@/config/brand';
import { buildReplay } from '@/data/mock/replay';
import { B } from './blocks';
import { BUILD_BUDGET, buildScene, limitColumns } from './build';
import { demoScene } from './demoScene';
import { generateWorld, World } from './generate';
import { computeLight } from './light';
import { Mesher } from './mesh';
import {
  decodeScene,
  encodeScene,
  readScene,
  SceneError,
  selectColumns,
  stringifyScene,
  validateScene,
  type VaultScene,
} from './vaultscene';

const data = buildReplay(CASE_IDS.item);
const original = generateWorld(data.seed);
const scene = demoScene(data, original);
const text = stringifyScene(scene);

const codeOf = async (input: string | Uint8Array): Promise<string> => {
  try {
    await readScene(input);
    return 'ok';
  } catch (error) {
    return error instanceof SceneError ? error.code : String(error);
  }
};

describe('vaultscene round trip', () => {
  it('gives back the same raster, heights, torches and trees', async () => {
    const read = await readScene(text);
    const { world, report } = decodeScene(read);
    expect(world.data.length).toBe(406_912);
    expect(Buffer.from(world.data).equals(Buffer.from(original.data))).toBe(true);
    expect(Array.from(world.height)).toEqual(Array.from(original.height));
    expect(world.torches).toEqual(original.torches);
    expect(world.torches.length).toBeGreaterThan(10);
    expect(world.trees).toEqual(original.trees);
    expect(world.bounds).toEqual(original.bounds);
    expect(report).toMatchObject({ chunks: 25, loaded: 25, unknown: 0 });
  });

  it('gives the same light and meshes as the generator', () => {
    const { world } = decodeScene(scene);
    const a = computeLight(original);
    const b = computeLight(world);
    expect(Buffer.from(b.sky).equals(Buffer.from(a.sky))).toBe(true);
    expect(Buffer.from(b.block).equals(Buffer.from(a.block))).toBe(true);
    const ma = new Mesher(original, a).build();
    const mb = new Mesher(world, b).build();
    expect(mb.map((m) => m.faces)).toEqual(ma.map((m) => m.faces));
  });

  it('reads gzip and leaves air layers and air columns out', async () => {
    const gz = new Uint8Array(gzipSync(text));
    const read = await readScene(gz);
    expect(read.chunks.length).toBe(25);
    // Above the hut roof and the trees nothing is stored.
    expect(Math.max(...scene.chunks.map((c) => c.y1))).toBeLessThan(original.bounds.y1);
    const empty = new World({ x0: 0, x1: 32, y0: 0, y1: 8, z0: 0, z1: 16 });
    empty.set(1, 2, 1, B.stone);
    const small = encodeScene(empty, { focus: [0, 0, 0] });
    expect(small.chunks).toEqual([{ cx: 0, cz: 0, y0: 2, y1: 3, runs: [17, 0, 1, 1, 238, 0] }]);
  });
});

describe('vaultscene errors', () => {
  it('names broken files', async () => {
    expect(await codeOf('{ "format": ')).toBe('json');
    expect(await codeOf(JSON.stringify({ ...scene, format: 'schematic' }))).toBe('format');
    expect(await codeOf(JSON.stringify({ ...scene, version: 2 }))).toBe('version');
    expect(await codeOf(JSON.stringify({ ...scene, bounds: { x0: 0 } }))).toBe('field');
    expect(await codeOf(new Uint8Array([0x1f, 0x8b, 1, 2, 3]))).toBe('gzip');
  });

  it('stops at a palette index outside the palette and at wrong run lengths', () => {
    const broken = structuredClone(scene) as VaultScene;
    (broken.chunks[0] as { runs: number[] }).runs[1] = broken.palette.length + 3;
    expect(() => decodeScene(validateScene(broken))).toThrow(/palette/);
    const short = structuredClone(scene) as VaultScene;
    (short.chunks[0] as { runs: number[] }).runs.splice(-2, 2);
    expect(() => decodeScene(short)).toThrow(SceneError);
  });

  it('counts unknown blocks and draws them as grey crates', () => {
    const odd = structuredClone(scene) as VaultScene;
    const at = odd.palette.indexOf('minecraft:stone');
    odd.palette[at] = 'minecraft:ancient_debris';
    const { world, report } = decodeScene(odd);
    expect(report.unknown).toBeGreaterThan(1000);
    expect(report.unknownNames['minecraft:ancient_debris']).toBe(report.unknown);
    expect(world.data.includes(B.unknown)).toBe(true);
  });
});

describe('chunk selection', () => {
  it('treats missing chunks as air', () => {
    const holes = { ...scene, chunks: scene.chunks.filter((c) => !(c.cx === 6 && c.cz === -4)) };
    const { world } = decodeScene(holes);
    expect(world.get(110, 0, -60)).toBe(B.air);
    expect(world.get(130, 0, -30)).not.toBe(B.air);
  });

  it('loads only the important chunks plus their margin', () => {
    const important = selectColumns(scene, { mode: 'important' });
    const all = selectColumns(scene, { mode: 'all' });
    const r1 = selectColumns(scene, { mode: 'radius', radius: 1 });
    expect(r1.length).toBe(9);
    expect(all.length).toBe(25);
    // The demo case leaves out four corners of the diorama, even with the margin.
    expect(important.length).toBe(21);
    expect(important[0]).toEqual([8, -2]);
    const lonely = {
      ...scene,
      important: [[6, -4] as [number, number]],
      focus: [104, 63, -64] as typeof scene.focus,
    };
    const few = selectColumns(lonely, { mode: 'important' });
    expect(few.length).toBe(4);
    const { world } = decodeScene(lonely, few);
    expect(world.bounds).toMatchObject({ x0: 104, x1: 128, z0: -64, z1: -32 });
    expect(world.isLoaded(110, -60)).toBe(true);
    expect(world.isLoaded(150, -10)).toBe(false);
    // A figure where nothing was loaded keeps its height (no fall to the bottom).
    expect(world.feet(150.5, -10.5, 64)).toBe(64);
  });

  it('builds fewer triangles for a smaller selection', () => {
    const all = buildScene(scene, { selection: { mode: 'all' } });
    const r1 = buildScene(scene, { selection: { mode: 'radius', radius: 1 } });
    expect(all.report).toMatchObject({ built: expect.any(Array), stopped: false, limit: null });
    expect(all.report.built.length).toBe(25);
    expect(r1.report.built.length).toBe(9);
    expect(r1.report.triangles).toBeLessThan(all.report.triangles);
    expect(all.report.triangles).toBeLessThanOrEqual(BUILD_BUDGET.triangles);
  });

  it('stops at the farthest chunks when the budget is reached', () => {
    const tight = buildScene(scene, {
      selection: { mode: 'all' },
      budget: { triangles: 20_000, calls: 100 },
    });
    expect(tight.report.stopped).toBe(true);
    expect(tight.report.limit).toBe('budget');
    expect(tight.report.triangles).toBeLessThanOrEqual(20_000);
    expect(tight.report.built.length).toBeLessThan(25);
    // The columns that were built are the ones nearest to the focus.
    const order = selectColumns(scene, { mode: 'all' });
    expect(tight.report.built).toEqual(order.slice(0, tight.report.built.length));
    const fx = Math.floor(scene.focus[0] / 16);
    const fz = Math.floor(scene.focus[2] / 16);
    expect(tight.report.built[0]).toEqual([fx, fz]);
    expect(
      tight.world.isLoaded(...((order.at(-1) as [number, number]).map((v) => v * 16) as [number, number])),
    ).toBe(false);
  });

  it('keeps the raster within the cell limit', () => {
    const order = selectColumns(scene, { mode: 'all' });
    const few = limitColumns(scene, order, 16 * 16 * 88 * 4);
    expect(few.length).toBeLessThanOrEqual(4);
    expect(few[0]).toEqual(order[0]);
  });
});
