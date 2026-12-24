// Own terrain generator for KARTE.exe (PLAN 9.16): value noise with forest, meadows, a
// river, a mountain and the buildings of the case. Computed once per theme into an
// off-screen canvas at one pixel per block.
import { MOCK_SEED, type ThemeName } from '@/config/brand';
import type { WorldName } from '@/data/types';

export type Biome =
  | 'river'
  | 'shore'
  | 'meadow'
  | 'forest'
  | 'mountain'
  | 'snow'
  | 'building'
  // (Opus 5.6) Nether and End
  | 'lava'
  | 'wastes'
  | 'crimson'
  | 'warped'
  | 'soul'
  | 'basalt'
  | 'void'
  | 'endstone'
  | 'pillar';
export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export interface BuildingBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function hash(x: number, z: number, salt: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(MOCK_SEED + salt, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t: number): number => t * t * (3 - 2 * t);
function noise(x: number, z: number, salt: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = smooth(x - x0);
  const fz = smooth(z - z0);
  const a = hash(x0, z0, salt);
  const b = hash(x0 + 1, z0, salt);
  const c = hash(x0, z0 + 1, salt);
  const d = hash(x0 + 1, z0 + 1, salt);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
const fbm = (x: number, z: number, salt: number): number =>
  noise(x, z, salt) * 0.57 +
  noise(x * 2.1, z * 2.1, salt + 1) * 0.29 +
  noise(x * 4.3, z * 4.3, salt + 2) * 0.14;

const riverCenter = (x: number): number => 108 + 26 * Math.sin(x / 55) + 12 * Math.sin(x / 23 + 1);

export function heightAt(x: number, z: number): number {
  const bump = Math.max(0, 1 - Math.hypot(x - 198, z + 62) / 82);
  const river = Math.abs(z - riverCenter(x));
  const base = 60 + fbm(x / 95, z / 95, 11) * 14 + bump ** 1.5 * 44;
  return river < 9 ? Math.min(base, 60 + river * 0.4) : base;
}

export function biomeAt(x: number, z: number, buildings: readonly BuildingBox[] = []): Biome {
  for (const b of buildings) if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return 'building';
  const river = Math.abs(z - riverCenter(x));
  if (river < 5) return 'river';
  if (river < 8) return 'shore';
  const h = heightAt(x, z);
  if (h > 98) return 'snow';
  if (h > 86) return 'mountain';
  // A forest patch around the old mine (the entrance lies between trees).
  const patch = Math.max(0, 1 - Math.hypot(x - 136, z + 14) / 46) * 0.5;
  return fbm(x / 42, z / 42, 31) + patch > 0.56 ? 'forest' : 'meadow';
}

/** (Opus 5.6) The ten obsidian pillars around the exit portal of the End. */
export const END_PILLARS: ReadonlyArray<readonly [x: number, z: number]> = Array.from(
  { length: 10 },
  (_, i) => [
    Math.round(42 * Math.cos((i / 10) * 2 * Math.PI)),
    Math.round(42 * Math.sin((i / 10) * 2 * Math.PI)),
  ],
);

function netherAt(x: number, z: number): Biome {
  if (fbm(x / 58, z / 58, 211) < 0.4) return 'lava';
  const warm = fbm(x / 74, z / 74, 231);
  if (warm > 0.6) return 'crimson';
  if (warm < 0.4) return 'warped';
  const dry = fbm(x / 66, z / 66, 251);
  return dry > 0.6 ? 'soul' : dry < 0.38 ? 'basalt' : 'wastes';
}
function endAt(x: number, z: number): Biome {
  if (END_PILLARS.some(([px, pz]) => Math.hypot(x - px, z - pz) < 4.5)) return 'pillar';
  return Math.hypot(x, z) < 92 + fbm(x / 26, z / 26, 271) * 40 ? 'endstone' : 'void';
}
/** Biome of any world; buildings only stand in the overworld. */
export const biomeIn = (
  world: WorldName,
  x: number,
  z: number,
  buildings: readonly BuildingBox[] = [],
): Biome =>
  world === 'world_nether'
    ? netherAt(x, z)
    : world === 'world_the_end'
      ? endAt(x, z)
      : biomeAt(x, z, buildings);
const reliefIn = (world: WorldName, x: number, z: number): number =>
  world === 'world'
    ? heightAt(x, z)
    : world === 'world_nether'
      ? fbm(x / 34, z / 34, 291) * 34
      : fbm(x / 22, z / 22, 295) * 16;

type Rgb = readonly [number, number, number];
const PALETTE: Record<ThemeName, Record<Biome, Rgb>> = {
  realistic: {
    river: [61, 104, 134],
    shore: [186, 174, 132],
    meadow: [112, 140, 92],
    forest: [62, 102, 70],
    mountain: [134, 134, 128],
    snow: [226, 228, 230],
    building: [170, 150, 126],
    lava: [204, 92, 30],
    wastes: [112, 52, 50],
    crimson: [142, 34, 44],
    warped: [38, 112, 110],
    soul: [92, 74, 62],
    basalt: [78, 78, 86],
    void: [22, 18, 32],
    endstone: [214, 214, 160],
    pillar: [44, 34, 62],
  },
  watercolor: {
    river: [169, 212, 232],
    shore: [241, 227, 184],
    meadow: [207, 227, 180],
    forest: [143, 192, 154],
    mountain: [205, 198, 216],
    snow: [255, 253, 247],
    building: [233, 180, 150],
    lava: [250, 190, 120],
    wastes: [222, 160, 156],
    crimson: [232, 134, 144],
    warped: [146, 208, 204],
    soul: [206, 188, 172],
    basalt: [186, 184, 200],
    void: [150, 140, 182],
    endstone: [246, 242, 200],
    pillar: [74, 60, 112],
  },
  pixel: {
    river: [0, 0, 170],
    shore: [255, 255, 85],
    meadow: [0, 170, 0],
    forest: [0, 85, 0],
    mountain: [170, 170, 170],
    snow: [255, 255, 255],
    building: [170, 85, 0],
    lava: [255, 170, 0],
    wastes: [170, 0, 0],
    crimson: [255, 85, 85],
    warped: [0, 170, 170],
    soul: [170, 85, 0],
    basalt: [85, 85, 85],
    void: [0, 0, 0],
    endstone: [255, 255, 85],
    pillar: [85, 0, 170],
  },
};
/** (Opus 5.6) The colour of an area on the map, for the legend. */
export const biomeColor = (theme: ThemeName, biome: Biome): string =>
  `rgb(${PALETTE[theme][biome].join(' ')})`;

const INK: Rgb = [70, 62, 96];

const cache = new Map<string, HTMLCanvasElement>();

/** The terrain picture of a theme, one pixel per block. Built on first use, then reused. */
export function terrainCanvas(
  theme: ThemeName,
  bounds: Bounds,
  buildings: readonly BuildingBox[],
  world: WorldName = 'world',
): HTMLCanvasElement {
  const id = `${world}:${theme}:${bounds.minX}:${bounds.maxX}:${bounds.minZ}:${bounds.maxZ}:${buildings.length}`;
  const cached = cache.get(id);
  if (cached) return cached;
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxZ - bounds.minZ;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const image = ctx.createImageData(w, h);
  const colors = PALETTE[theme];
  const tile = theme === 'pixel' ? 4 : 1;
  for (let pz = 0; pz < h; pz += 1) {
    for (let px = 0; px < w; px += 1) {
      const x = bounds.minX + (theme === 'pixel' ? Math.floor(px / tile) * tile + 2 : px);
      const z = bounds.minZ + (theme === 'pixel' ? Math.floor(pz / tile) * tile + 2 : pz);
      const biome = biomeIn(world, x, z, buildings);
      let [r, g, b] = colors[biome];
      if (theme === 'realistic') {
        // Hill shading from the north-west plus a little texture in the tree tops.
        const slope =
          biome === 'void' || biome === 'lava'
            ? 0
            : reliefIn(world, x, z) - reliefIn(world, x - 1.5, z - 1.5);
        const texture =
          biome === 'forest' ? (hash(px >> 1, pz >> 1, 71) - 0.5) * 22 : (hash(px, pz, 72) - 0.5) * 8;
        const shade = Math.max(-34, Math.min(30, slope * 26)) + texture;
        r += shade;
        g += shade;
        b += shade;
      } else if (theme === 'watercolor') {
        const grain = (hash(px, pz, 81) - 0.5) * 12 + (noise(px / 18, pz / 18, 82) - 0.5) * 14;
        r += grain;
        g += grain;
        b += grain;
        // Ink line where two washes meet.
        if (biomeIn(world, x + 1, z, buildings) !== biome || biomeIn(world, x, z + 1, buildings) !== biome) {
          r = r * 0.45 + INK[0] * 0.55;
          g = g * 0.45 + INK[1] * 0.55;
          b = b * 0.45 + INK[2] * 0.55;
        }
      }
      const i = (pz * w + px) * 4;
      image.data[i] = Math.max(0, Math.min(255, r));
      image.data[i + 1] = Math.max(0, Math.min(255, g));
      image.data[i + 2] = Math.max(0, Math.min(255, b));
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  cache.set(id, canvas);
  return canvas;
}
