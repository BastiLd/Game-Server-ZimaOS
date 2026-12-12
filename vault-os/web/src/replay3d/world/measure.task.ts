// (Opus 5.5) Round after stage 10, part C: `npm run scene:measure` measures the vaultscene
// format with a large synthetic world (made here, never stored): 32 × 32 chunk columns
// (512 × 512 blocks) from Y -64 to 320 with terrain, water, stone variants, ore veins,
// caves (cave_air, lava at the bottom), trees and a few houses. Prints the file sizes (text
// and gzip, chunk columns and 16-high sections), the times to read, decode, light and mesh
// and the triangles at radius 4, radius 8 and all chunks; then the same for a file of only
// 32 chunk columns with 4, 8 and all 32 columns built. Results: docs/WELTFORMAT.md.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { it } from 'vitest';
import { BUILD_BUDGET, buildScene, limitColumns } from './build';
import { hash3, valueNoise } from './generate';
import { computeLight } from './light';
import { buildMeshes, Mesher } from './mesh';
import {
  decodeScene,
  encodeCells,
  readScene,
  selectColumns,
  type Selection,
  stringifyScene,
  type VaultScene,
} from './vaultscene';

const PALETTE = [
  'minecraft:air',
  'minecraft:bedrock',
  'minecraft:deepslate[axis=y]',
  'minecraft:stone',
  'minecraft:dirt',
  'minecraft:grass_block[snowy=false]',
  'minecraft:andesite',
  'minecraft:granite',
  'minecraft:diorite',
  'minecraft:tuff',
  'minecraft:gravel',
  'minecraft:coal_ore',
  'minecraft:iron_ore',
  'minecraft:copper_ore',
  'minecraft:deepslate_iron_ore',
  'minecraft:deepslate_diamond_ore',
  'minecraft:redstone_ore[lit=false]',
  'minecraft:water[level=0]',
  'minecraft:sand',
  'minecraft:oak_log[axis=y]',
  'minecraft:oak_leaves[distance=1,persistent=false,waterlogged=false]',
  'minecraft:cobblestone',
  'minecraft:oak_planks',
  'minecraft:glass',
  'minecraft:wall_torch[facing=north]',
  'minecraft:cave_air',
  'minecraft:lava[level=0]',
  'minecraft:spruce_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]',
] as const;
type Name = (typeof PALETTE)[number];
const P = Object.fromEntries(PALETTE.map((name, i) => [name, i])) as Record<Name, number>;

const SEED = 4242;
const B = { x0: 0, x1: 512, y0: -64, y1: 320, z0: 0, z1: 512 };
const SX = B.x1 - B.x0;
const SZ = B.z1 - B.z0;
const SY = B.y1 - B.y0;
const WATER = 62;

const smooth = (t: number): number => t * t * (3 - 2 * t);
function noise3(x: number, y: number, z: number, cell: number, seed: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const gz = Math.floor(z / cell);
  const fx = smooth(x / cell - gx);
  const fy = smooth(y / cell - gy);
  const fz = smooth(z / cell - gz);
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  const h = (dx: number, dy: number, dz: number): number => hash3(gx + dx, gy + dy, gz + dz, seed);
  return lerp(
    lerp(lerp(h(0, 0, 0), h(1, 0, 0), fx), lerp(h(0, 1, 0), h(1, 1, 0), fx), fy),
    lerp(lerp(h(0, 0, 1), h(1, 0, 1), fx), lerp(h(0, 1, 1), h(1, 1, 1), fx), fy),
    fz,
  );
}

function makeWorld(): { grid: Uint8Array; height: Int16Array } {
  const grid = new Uint8Array(SX * SY * SZ);
  const at = (x: number, y: number, z: number): number => x - B.x0 + SX * (z - B.z0 + SZ * (y - B.y0));
  const height = new Int16Array(SX * SZ);
  for (let z = 0; z < SZ; z += 1)
    for (let x = 0; x < SX; x += 1) {
      const h =
        68 +
        Math.round((valueNoise(x, z, 96, SEED) - 0.5) * 34 + (valueNoise(x, z, 24, SEED + 1) - 0.5) * 10);
      height[x + SX * z] = h;
      for (let y = B.y0; y <= Math.max(h, WATER); y += 1) {
        let v: number;
        if (y > h) v = P['minecraft:water[level=0]'];
        else if (y === B.y0 || (y < B.y0 + 4 && hash3(x, y, z, SEED + 2) < 0.5)) v = P['minecraft:bedrock'];
        else if (y < -4 || (y < 4 && hash3(x, y, z, SEED + 3) < (4 - y) / 8))
          v = P['minecraft:deepslate[axis=y]'];
        else v = P['minecraft:stone'];
        if (y <= h && y > h - 4)
          v =
            h < WATER + 2
              ? P['minecraft:sand']
              : y === h
                ? P['minecraft:grass_block[snowy=false]']
                : P['minecraft:dirt'];
        grid[at(x, y, z)] = v;
      }
    }
  // Stone variants, gravel and ore veins (blobs on a 3D noise, ores on a coarse hash grid).
  for (let y = B.y0 + 1; y < 120; y += 1)
    for (let z = 0; z < SZ; z += 1)
      for (let x = 0; x < SX; x += 1) {
        const i = at(x, y, z);
        const v = grid[i] as number;
        if (v !== P['minecraft:stone'] && v !== P['minecraft:deepslate[axis=y]']) continue;
        const deep = v === P['minecraft:deepslate[axis=y]'];
        const blob = noise3(x, y, z, 12, SEED + 4);
        if (blob > 0.86) grid[i] = deep ? P['minecraft:tuff'] : P['minecraft:andesite'];
        else if (blob < 0.1 && !deep) grid[i] = y > 40 ? P['minecraft:gravel'] : P['minecraft:granite'];
        else if (blob > 0.8 && blob < 0.82 && !deep) grid[i] = P['minecraft:diorite'];
        const vein = hash3(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3), SEED + 5);
        if (vein < 0.02 && hash3(x, y, z, SEED + 6) < 0.6) {
          if (deep)
            grid[i] =
              y < -48 && vein < 0.003
                ? P['minecraft:deepslate_diamond_ore']
                : P['minecraft:deepslate_iron_ore'];
          else if (y < 16 && vein < 0.006) grid[i] = P['minecraft:redstone_ore[lit=false]'];
          else if (vein < 0.009) grid[i] = P['minecraft:iron_ore'];
          else if (vein < 0.013) grid[i] = P['minecraft:copper_ore'];
          else grid[i] = P['minecraft:coal_ore'];
        }
      }
  // Caves: noodles (two noise bands crossing) and cheese caves below Y 40, cave_air inside,
  // lava below Y -54. They stay 6 blocks below the ground and below the sea.
  for (let z = 0; z < SZ; z += 1)
    for (let x = 0; x < SX; x += 1) {
      const top = Math.min((height[x + SX * z] as number) - 6, WATER - 4);
      for (let y = B.y0 + 5; y < top; y += 1) {
        const a = noise3(x, y * 1.6, z, 16, SEED + 7);
        if (Math.abs(a - 0.5) > 0.06) {
          if (y > 40) continue;
          const cheese = noise3(x, y * 1.8, z, 24, SEED + 9);
          if (cheese < 0.82) continue;
        } else if (Math.abs(noise3(x, y * 1.6, z, 16, SEED + 8) - 0.5) > 0.06) continue;
        grid[at(x, y, z)] = y < -54 ? P['minecraft:lava[level=0]'] : P['minecraft:cave_air'];
      }
    }
  // Trees: one chance per 7 × 7 cell, on grass above the sea.
  for (let gz = 0; gz < SZ / 7 - 1; gz += 1)
    for (let gx = 0; gx < SX / 7 - 1; gx += 1) {
      if (hash3(gx, 0, gz, SEED + 10) > 0.45) continue;
      const x = gx * 7 + 3;
      const z = gz * 7 + 3;
      const h = height[x + SX * z] as number;
      if (h <= WATER + 1) continue;
      const trunk = 4 + Math.floor(hash3(gx, 1, gz, SEED + 10) * 3);
      for (let dy = -2; dy <= 1; dy += 1) {
        const r = dy < 0 ? 2 : 1;
        for (let dz = -r; dz <= r; dz += 1)
          for (let dx = -r; dx <= r; dx += 1) {
            if (Math.abs(dx) === r && Math.abs(dz) === r && hash3(x + dx, dy, z + dz, SEED) < 0.5) continue;
            grid[at(x + dx, h + trunk + dy, z + dz)] =
              P['minecraft:oak_leaves[distance=1,persistent=false,waterlogged=false]'];
          }
      }
      for (let y = h + 1; y <= h + trunk; y += 1) grid[at(x, y, z)] = P['minecraft:oak_log[axis=y]'];
    }
  // Houses: cobblestone base, plank walls, glass windows, stair roof and a torch.
  for (let n = 0; n < 12; n += 1) {
    const x0 = 40 + Math.floor(hash3(n, 0, 0, SEED + 11) * 420);
    const z0 = 40 + Math.floor(hash3(n, 1, 0, SEED + 11) * 420);
    const base = height[x0 + SX * z0] as number;
    if (base <= WATER) continue;
    for (let y = base; y <= base + 6; y += 1)
      for (let z = z0; z < z0 + 9; z += 1)
        for (let x = x0; x < x0 + 9; x += 1) {
          const wall = x === x0 || x === x0 + 8 || z === z0 || z === z0 + 8;
          let v: number = P['minecraft:air'];
          if (y === base) v = P['minecraft:cobblestone'];
          else if (y === base + 6)
            v = P['minecraft:spruce_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]'];
          else if (wall)
            v =
              y === base + 3 && (x === x0 + 4 || z === z0 + 4)
                ? P['minecraft:glass']
                : P['minecraft:oak_planks'];
          grid[at(x, y, z)] = v;
        }
    grid[at(x0 + 4, base + 3, z0 + 7)] = P['minecraft:wall_torch[facing=north]'];
  }
  return { grid, height };
}

const kb = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KB`;
const mb = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const ms = (t: number): string => `${Math.round(t)} ms`;

/** The 16-high section variant: every section has its own palette (indices into the file palette). */
function sectionSize(scene: VaultScene): { text: number; gz: number } {
  const b = scene.bounds;
  const sections: unknown[] = [];
  for (const chunk of scene.chunks) {
    const width = Math.min(b.x1, chunk.cx * 16 + 16) - Math.max(b.x0, chunk.cx * 16);
    const depth = Math.min(b.z1, chunk.cz * 16 + 16) - Math.max(b.z0, chunk.cz * 16);
    const layer = width * depth;
    const cells: number[] = [];
    for (let i = 0; i < chunk.runs.length; i += 2)
      for (let k = 0; k < (chunk.runs[i] as number); k += 1) cells.push(chunk.runs[i + 1] as number);
    for (let y = Math.floor(chunk.y0 / 16) * 16; y < chunk.y1; y += 16) {
      const from = Math.max(chunk.y0, y);
      const to = Math.min(chunk.y1, y + 16);
      const part = cells.slice((from - chunk.y0) * layer, (to - chunk.y0) * layer);
      const local: number[] = [];
      const map = new Map<number, number>();
      const runs: number[] = [];
      let current = -1;
      let count = 0;
      for (const v of part) {
        let l = map.get(v);
        if (l === undefined) {
          l = local.length;
          local.push(v);
          map.set(v, l);
        }
        if (l === current) count += 1;
        else {
          if (count) runs.push(count, current);
          current = l;
          count = 1;
        }
      }
      if (count) runs.push(count, current);
      sections.push({
        cx: chunk.cx,
        cz: chunk.cz,
        sy: y / 16,
        y0: from,
        y1: to,
        palette: local,
        runs: local.length === 1 ? [] : runs,
      });
    }
  }
  const text = JSON.stringify({ ...scene, chunks: undefined, sections });
  return { text: text.length, gz: gzipSync(text).byteLength };
}

it('scene:measure', async () => {
  const lines: string[] = [];
  const log = (line: string): void => {
    lines.push(line);
    process.stdout.write(`[scene:measure] ${line}\n`);
  };
  let t = performance.now();
  const { grid } = makeWorld();
  log(
    `world 512 x 384 x 512 (${(grid.length / 1e6).toFixed(1)} million cells) made in ${ms(performance.now() - t)}`,
  );
  t = performance.now();
  const focus: [number, number, number] = [256, 70, 256];
  const scene = encodeCells(
    B,
    [...PALETTE],
    (x, y, z) => grid[x - B.x0 + SX * (z - B.z0 + SZ * (y - B.y0))] as number,
    {
      focus,
      important: [
        [16, 16],
        [17, 16],
      ],
      source: 'synthetic test world (scene:measure)',
    },
  );
  const text = stringifyScene(scene);
  const gz = gzipSync(text);
  log(
    `encoded in ${ms(performance.now() - t)}: ${scene.chunks.length} chunk columns, text ${mb(text.length)}, gzip ${mb(gz.byteLength)}`,
  );
  const perColumn = text.length / scene.chunks.length;
  log(`per chunk column: text ${kb(perColumn)}, gzip ${kb(gz.byteLength / scene.chunks.length)}`);
  const sections = sectionSize(scene);
  log(`16-high sections with own palettes: text ${mb(sections.text)}, gzip ${mb(sections.gz)}`);

  t = performance.now();
  const parsed = await readScene(text);
  log(`read (JSON.parse and check) ${ms(performance.now() - t)}`);
  t = performance.now();
  await readScene(new Uint8Array(gz));
  log(`read gzip (DecompressionStream, JSON.parse, check) ${ms(performance.now() - t)}`);

  const selections: [string, Selection][] = [
    ['important', { mode: 'important' }],
    ['radius 4', { mode: 'radius', radius: 4 }],
    ['radius 8', { mode: 'radius', radius: 8 }],
    ['all', { mode: 'all' }],
  ];
  for (const [name, selection] of selections) {
    const columns = selectColumns(parsed, selection);
    t = performance.now();
    const { world, report } = decodeScene(parsed, selection.mode === 'all' ? null : columns);
    const tDecode = performance.now() - t;
    t = performance.now();
    const field = computeLight(world);
    const tLight = performance.now() - t;
    t = performance.now();
    const free = buildMeshes(new Mesher(world, field), columns, null);
    const tMesh = performance.now() - t;
    log(
      `${name}: ${columns.length} columns, ${(world.data.length / 1e6).toFixed(1)} million cells, decode ${ms(tDecode)}, light ${ms(tLight)}, mesh ${ms(tMesh)}, ${free.triangles} triangles in ${free.meshes.length} meshes, ${report.unknown} unknown blocks`,
    );
    const built = buildScene(parsed, { selection });
    log(
      `${name} with the build budget (${BUILD_BUDGET.triangles} triangles, ${BUILD_BUDGET.calls} meshes) and the cell limit: ${built.report.built.length} of ${built.report.selected} columns, ${built.report.triangles} triangles, limit ${built.report.limit ?? 'none'}, decode ${ms(built.report.ms.decode)}, light ${ms(built.report.ms.light)}, mesh ${ms(built.report.ms.mesh)}`,
    );
  }
  log(`cell limit: ${limitColumns(parsed, selectColumns(parsed, { mode: 'all' })).length} columns at most`);

  // The literal reading of "32 chunk columns": a file with only 32 columns (8 × 4 around the
  // middle of the same world), built with the 4 and the 8 columns nearest the focus and all 32.
  const B32 = { x0: 192, x1: 320, y0: B.y0, y1: B.y1, z0: 224, z1: 288 };
  t = performance.now();
  const small = encodeCells(
    B32,
    [...PALETTE],
    (x, y, z) => grid[x - B.x0 + SX * (z - B.z0 + SZ * (y - B.y0))] as number,
    {
      focus,
      important: [
        [16, 16],
        [17, 16],
      ],
      source: 'synthetic test world, 32 columns (scene:measure)',
    },
  );
  const smallText = stringifyScene(small);
  const smallGz = gzipSync(smallText);
  log(
    `32 columns (8 x 4): encoded in ${ms(performance.now() - t)}, text ${mb(smallText.length)}, gzip ${kb(smallGz.byteLength)}`,
  );
  t = performance.now();
  const smallParsed = await readScene(smallText);
  const tRead = performance.now() - t;
  t = performance.now();
  await readScene(new Uint8Array(smallGz));
  log(`32 columns: read ${ms(tRead)}, read gzip ${ms(performance.now() - t)}`);
  const byDistance = [...smallParsed.chunks]
    .map((c): [number, number] => [c.cx, c.cz])
    .sort(
      (a, b) =>
        Math.hypot(a[0] * 16 + 8 - focus[0], a[1] * 16 + 8 - focus[2]) -
        Math.hypot(b[0] * 16 + 8 - focus[0], b[1] * 16 + 8 - focus[2]),
    );
  for (const count of [4, 8, 32]) {
    const columns = byDistance.slice(0, count);
    t = performance.now();
    const { world } = decodeScene(smallParsed, count === 32 ? null : columns);
    const tDecode = performance.now() - t;
    t = performance.now();
    const field = computeLight(world);
    const tLight = performance.now() - t;
    t = performance.now();
    const free = buildMeshes(new Mesher(world, field), columns, null);
    log(
      `32 columns, ${count} built: ${(world.data.length / 1e6).toFixed(1)} million cells, decode ${ms(tDecode)}, light ${ms(tLight)}, mesh ${ms(performance.now() - t)}, ${free.triangles} triangles in ${free.meshes.length} meshes`,
    );
  }
  writeFileSync('/tmp/scene-measure.txt', `${lines.join('\n')}\n`);
});
