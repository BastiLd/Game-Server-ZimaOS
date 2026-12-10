// Own terrain generator for KARTE.exe (PLAN 9.16): value noise with forest, meadows, a
// river, a mountain and the buildings of the case. Computed once per theme into an
// off-screen canvas at one pixel per block.
import { MOCK_SEED, type ThemeName } from '@/config/brand';

export type Biome = 'river' | 'shore' | 'meadow' | 'forest' | 'mountain' | 'snow' | 'building';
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
  },
  watercolor: {
    river: [169, 212, 232],
    shore: [241, 227, 184],
    meadow: [207, 227, 180],
    forest: [143, 192, 154],
    mountain: [205, 198, 216],
    snow: [255, 253, 247],
    building: [233, 180, 150],
  },
  pixel: {
    river: [0, 0, 170],
    shore: [255, 255, 85],
    meadow: [0, 170, 0],
    forest: [0, 85, 0],
    mountain: [170, 170, 170],
    snow: [255, 255, 255],
    building: [170, 85, 0],
  },
};
const INK: Rgb = [70, 62, 96];

const cache = new Map<string, HTMLCanvasElement>();

/** The terrain picture of a theme, one pixel per block. Built on first use, then reused. */
export function terrainCanvas(
  theme: ThemeName,
  bounds: Bounds,
  buildings: readonly BuildingBox[],
): HTMLCanvasElement {
  const id = `${theme}:${bounds.minX}:${bounds.maxX}:${bounds.minZ}:${bounds.maxZ}:${buildings.length}`;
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
      const biome = biomeAt(x, z, buildings);
      let [r, g, b] = colors[biome];
      if (theme === 'realistic') {
        // Hill shading from the north-west plus a little texture in the tree tops.
        const slope = heightAt(x, z) - heightAt(x - 1.5, z - 1.5);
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
        if (biomeAt(x + 1, z, buildings) !== biome || biomeAt(x, z + 1, buildings) !== biome) {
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
