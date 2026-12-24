// Texture atlas of the replay world (PLAN 11.3 and 12.5). (Opus 5.5) 16 × 16 tiles of
// 16 px with a 2 px border that repeats the edge pixels, 320 × 320 px in all. Every tile is
// drawn in code from seeded noise; no game textures and no copies of known textures.
// Each theme paints its own version: realistic as drawn, watercolor washed and grained,
// pixel quantised to the EGA palette with a 4 × 4 Bayer dither.
// (Opus 5.5) Round after stage 10, part B: tiles that an active resource pack supplies are
// copied unchanged (no theme painting; the theme's post-processing still runs over the
// whole picture). The tile size grows to the largest pack resolution in use (at most
// 128 px); the layout keeps its proportions (border = tile / 8), so the UVs of the meshes
// stay the same. Smaller tiles are enlarged with nearest neighbour, never smoothed.
import type { ThemeName } from '@/config/brand';
import { EGA_PALETTE } from '@/theme/gfx/profiles';
import { tileSize, type PackTiles } from '@/textures/tiles';
import { hash3, valueNoise } from './generate';
import { TILE, TILE_COUNT } from './blocks';

type Rgba = [number, number, number, number];
type Painter = (x: number, y: number, seed: number) => Rgba;

const hex = (value: string): [number, number, number] => {
  const n = Number.parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** Picks from a ramp of colours by a value in [0, 1). */
const ramp = (colors: string[], t: number): Rgba => {
  const i = Math.max(0, Math.min(colors.length - 1, Math.floor(t * colors.length)));
  return [...hex(colors[i] as string), 255];
};
const shade = (c: Rgba, f: number): Rgba => [c[0] * f, c[1] * f, c[2] * f, c[3]];
const n2 = (x: number, y: number, seed: number, cell: number): number => valueNoise(x, y, cell, seed);
const grain = (x: number, y: number, seed: number): number => hash3(x, y, 17, seed);

const GRASS = ['#3f6b2a', '#4f8233', '#5f963c'];
const DIRT = ['#5a3d26', '#6b4a2f', '#7a5638'];
const STONE = ['#6d6f72', '#7d8083', '#8c8f92'];

const grassTop: Painter = (x, y, s) => ramp(GRASS, n2(x, y, s, 3) * 0.6 + grain(x, y, s) * 0.4);
const dirt: Painter = (x, y, s) => {
  const c = ramp(DIRT, n2(x, y, s, 4) * 0.5 + grain(x, y, s) * 0.5);
  return grain(x, y, s + 3) < 0.06 ? shade(c, 0.7) : c;
};
const grassSide: Painter = (x, y, s) => {
  const edge = 3 + Math.floor(grain(x, 0, s) * 2.4);
  return y < edge ? grassTop(x, y, s) : dirt(x, y, s);
};
const stone: Painter = (x, y, s) => {
  const c = ramp(STONE, n2(x, y, s, 3) * 0.55 + grain(x, y, s) * 0.45);
  // A few dark cracks.
  const crack =
    Math.abs(Math.sin((x + n2(x, y, s + 9, 5) * 6) * 0.9) * 6 - y + 8) < 0.6 && grain(x, y, s + 1) < 0.5;
  return crack ? shade(c, 0.6) : c;
};
const deepslate: Painter = (x, y, s) => {
  const streak = n2(x * 0.4, y * 2.2, s + 5, 3);
  return shade(ramp(['#33363f', '#3c3f4a', '#474b57'], streak * 0.7 + grain(x, y, s) * 0.3), 1);
};
const bedrock: Painter = (x, y, s) =>
  ramp(['#1c1c1e', '#2c2c30', '#45454a', '#5a5a5f'], grain(Math.floor(x / 2), Math.floor(y / 2), s));
const planks =
  (base: string[]): Painter =>
  (x, y, s) => {
    const board = Math.floor(y / 4);
    if (y % 4 === 3) return shade(ramp(base, 0.1), 0.62);
    const offset = (board * 7) % 16;
    if ((x + offset) % 16 === 0) return shade(ramp(base, 0.2), 0.7);
    const fiber = n2(x * 0.25, y * 1.5 + board * 9, s, 2);
    return ramp(base, fiber * 0.6 + grain(x, y, s) * 0.4);
  };
const PLANK = ['#7a5a34', '#8a673d', '#987447'];
const ROOF = ['#5a2e22', '#6a372a', '#7a4132'];
const logSide: Painter = (x, y, s) => {
  const stripe = n2(x * 1.8, y * 0.2, s, 2);
  return ramp(['#3b2a18', '#4b3520', '#5a4029'], stripe * 0.7 + grain(x, y, s) * 0.3);
};
const logTop: Painter = (x, y, s) => {
  const r = Math.hypot(x - 7.5, y - 7.5);
  if (r > 7) return logSide(x, y, s);
  return ramp(['#8a6a40', '#a07c4c'], (Math.sin(r * 1.9) + 1) / 2);
};
const leaves: Painter = (x, y, s) => {
  if (grain(x, y, s + 4) < 0.18) return [0, 0, 0, 0];
  return ramp(['#24451c', '#2f5824', '#3a6a2c'], n2(x, y, s, 3) * 0.5 + grain(x, y, s) * 0.5);
};
const glass: Painter = (x, y, s) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return [210, 230, 240, 255];
  const streak = Math.abs(x - y - 3) < 1 || Math.abs(x - y + 5) < 1;
  return streak ? [235, 245, 255, 140] : [170, 205, 225, 64 + grain(x, y, s) * 10];
};
// (Opus 5.6) The chest is 14 pixels wide and high; the outer pixel of its tiles is not shown.
const chestWood: Painter = (x, y, s) => {
  if (x <= 1 || y <= 1 || x >= 14 || y >= 14) return [52, 34, 18, 255];
  return planks(['#8a5a2a', '#9a6631', '#a8733a'])(x, y, s);
};
/** The lid ends after the first four rows. */
const chestSide: Painter = (x, y, s) => (y === 5 ? [52, 34, 18, 255] : chestWood(x, y, s));
const chestFront: Painter = (x, y, s) => {
  if (x >= 6 && x <= 9 && y >= 3 && y <= 7)
    return x === 6 || x === 9 || y === 3 || y === 7 ? [60, 60, 64, 255] : [190, 190, 196, 255];
  return chestSide(x, y, s);
};
const benchTop: Painter = (x, y, s) => {
  if (x % 5 === 0 || y % 5 === 0) return [70, 48, 26, 255];
  return planks(['#9a7444', '#a8804c', '#b48a54'])(x, y, s);
};
const benchSide: Painter = (x, y, s) => {
  if (y < 3) return benchTop(x, y, s);
  if ((x === 3 || x === 12) && y > 5) return [90, 90, 96, 255];
  return planks(PLANK)(x, y, s);
};
const benchFront: Painter = (x, y, s) => {
  if (y > 5 && y < 12 && x > 4 && x < 11)
    return x === 7 || x === 8 ? [140, 140, 148, 255] : [92, 64, 36, 255];
  return benchSide(x, y, s);
};
const torch: Painter = (x, y) => {
  if (x < 7 || x > 8) return [0, 0, 0, 0];
  if (y < 3) return [255, 214, 92, 255];
  if (y < 5) return [255, 150, 40, 255];
  return [110, 78, 40, 255];
};
const lava =
  (frame: number): Painter =>
  (x, y, s) => {
    const flow = n2(x + frame * 3, y + frame * 1.5, s, 4) * 0.6 + n2(x - frame, y, s + 2, 2) * 0.4;
    return ramp(['#b3260e', '#d9480f', '#f0730f', '#ffa31a', '#ffd34d'], flow);
  };
const lamp =
  (on: boolean): Painter =>
  (x, y, s) => {
    const frame = x === 0 || y === 0 || x === 15 || y === 15 || x === 7 || y === 7;
    if (frame) return on ? [120, 70, 30, 255] : [60, 40, 28, 255];
    const g = grain(x, y, s);
    return on ? ramp(['#ffb347', '#ffd27a', '#fff0b3'], g) : ramp(['#4a2f1e', '#5c3a24', '#6b4529'], g);
  };
const lever: Painter = (x, y, s) => {
  if (y >= 11) return stone(x, y, s);
  if (x >= 7 && x <= 8 && y >= 1) return [120, 86, 50, 255];
  return [0, 0, 0, 0];
};
const pistonHead: Painter = (x, y, s) => {
  if (x < 2 || y < 2 || x > 13 || y > 13) return stone(x, y, s);
  return planks(PLANK)(x, y, s);
};
const pistonSide: Painter = (x, y, s) => (y < 4 ? planks(PLANK)(x, y, s) : stone(x, y, s));
const string: Painter = () => [225, 225, 230, 255];
const sign: Painter = (x, y, s) => planks(['#a8844e', '#b48f57', '#c09a60'])(x, y, s);
const path: Painter = (x, y, s) =>
  ramp(['#7c6a3c', '#8a7746', '#968250'], n2(x, y, s, 3) * 0.5 + grain(x, y, s) * 0.5);
const redstone: Painter = (x, y, s) => ramp(['#7a0d08', '#b0160d', '#e02a16'], grain(x, y, s));
/** (Opus 5.5) Unknown block: a grey crate with a dark frame and a cross brace. */
const unknown: Painter = (x, y, s) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return [70, 70, 74, 255];
  if (x === y || x === 15 - y || x === 1 || y === 1 || x === 14 || y === 14) return [104, 104, 110, 255];
  return ramp(['#8e8e94', '#9a9aa0', '#a4a4aa'], grain(x, y, s));
};

const PAINTERS: Record<number, Painter> = {
  [TILE.grassTop]: grassTop,
  [TILE.grassSide]: grassSide,
  [TILE.dirt]: dirt,
  [TILE.stone]: stone,
  [TILE.deepslate]: deepslate,
  [TILE.bedrock]: bedrock,
  [TILE.planks]: planks(PLANK),
  [TILE.logSide]: logSide,
  [TILE.logTop]: logTop,
  [TILE.leaves]: leaves,
  [TILE.glass]: glass,
  [TILE.chestSide]: chestSide,
  [TILE.chestTop]: chestWood,
  [TILE.chestFront]: chestFront,
  [TILE.benchTop]: benchTop,
  [TILE.benchSide]: benchSide,
  [TILE.benchFront]: benchFront,
  [TILE.torch]: torch,
  [TILE.lava0]: lava(0),
  [TILE.lava1]: lava(1),
  [TILE.lava2]: lava(2),
  [TILE.lava3]: lava(3),
  [TILE.lampOff]: lamp(false),
  [TILE.lampOn]: lamp(true),
  [TILE.lever]: lever,
  [TILE.pistonHead]: pistonHead,
  [TILE.pistonSide]: pistonSide,
  [TILE.string]: string,
  [TILE.sign]: sign,
  [TILE.path]: path,
  [TILE.roof]: planks(ROOF),
  [TILE.redstone]: redstone,
  [TILE.unknown]: unknown,
};

const EGA = EGA_PALETTE.map(hex);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const PAPER = hex('#F6F0E4');

/**
 * (Opus 5.5) Brighter and more saturated before the EGA snap: muted clothes (the green-brown
 * jacket of SpielerY) otherwise all land on dark grey, the colour of the stone around them.
 * The atlas uses it without the gain, so that dirt lands on EGA brown instead of grey.
 */
export function vivid(c: readonly [number, number, number, number], saturation = 1.6, gain = 1.2): Rgba {
  const mean = (c[0] + c[1] + c[2]) / 3;
  const push = (v: number): number => Math.max(0, Math.min(255, (mean + (v - mean) * saturation) * gain));
  return [push(c[0]), push(c[1]), push(c[2]), c[3]];
}

/** Nearest EGA colour after a Bayer offset of half a palette step (PLAN 12.3). */
export function egaDither(c: Rgba, x: number, y: number): Rgba {
  const offset = (((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16 - 0.5) * 48;
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  EGA.forEach((e, i) => {
    const d = (c[0] + offset - e[0]) ** 2 + (c[1] + offset - e[1]) ** 2 + (c[2] + offset - e[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  const e = EGA[best] as [number, number, number];
  return [e[0], e[1], e[2], c[3] < 128 ? 0 : 255];
}

/** Watercolor: lighter towards the paper, soft blotches, darker tile edges, paper grain. */
function wash(c: Rgba, x: number, y: number, seed: number, tile: number): Rgba {
  const blotch = 0.86 + n2(x, y, seed + tile * 13, 6) * 0.18;
  const edge = x === 0 || y === 0 || x === 15 || y === 15 ? 0.82 : 1;
  const paper = 0.96 + grain(x, y, seed + 99) * 0.06;
  const hatch = tile === TILE.stone || tile === TILE.deepslate ? ((x + y) % 5 === 0 ? 0.86 : 1) : 1;
  const k = blotch * edge * paper * hatch;
  const lift = 0.22;
  return [
    (c[0] + (PAPER[0] - c[0]) * lift) * k,
    (c[1] + (PAPER[1] - c[1]) * lift) * k,
    (c[2] + (PAPER[2] - c[2]) * lift) * k,
    c[3],
  ];
}

function tilePixels(tile: number, theme: ThemeName, seed: number): Uint8ClampedArray {
  const painter = PAINTERS[tile] ?? stone;
  const out = new Uint8ClampedArray(16 * 16 * 4);
  // Watercolor smooths the drawing a little: each pixel is averaged with its neighbours.
  const raw: Rgba[] = [];
  for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) raw.push(painter(x, y, seed + tile * 31));
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      let c = raw[y * 16 + x] as Rgba;
      if (theme === 'watercolor' && c[3] > 0) {
        const r = raw[y * 16 + Math.min(15, x + 1)] as Rgba;
        const d = raw[Math.min(15, y + 1) * 16 + x] as Rgba;
        c = [(c[0] * 2 + r[0] + d[0]) / 4, (c[1] * 2 + r[1] + d[1]) / 4, (c[2] * 2 + r[2] + d[2]) / 4, c[3]];
        c = wash(c, x, y, seed, tile);
      } else if (theme === 'pixel' && c[3] > 0) {
        // (Opus 5.5) dithered in 2 × 2 texel cells of the averaged colour: a texel-wide
        // checkerboard turned every distant wall into noise once the screen was dithered again.
        const bx = x & ~1;
        const by = y & ~1;
        const cell = [0, 1, 16, 17].map((o) => raw[by * 16 + bx + o] as Rgba);
        const mean = (k: 0 | 1 | 2): number => cell.reduce((sum, e) => sum + e[k], 0) / 4;
        c = egaDither(vivid([mean(0), mean(1), mean(2), c[3]], 1.6, 1), bx >> 1, by >> 1);
      }
      const i = (y * 16 + x) * 4;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
      out[i + 3] = c[3];
    }
  }
  return out;
}

/** (Opus 5.5) The theme's own 16 px placeholder of a tile, for the TEXTUREN preview. */
export function placeholderTile(
  tile: number,
  theme: ThemeName,
  seed = 88492,
): { width: number; height: number; data: Uint8Array; packId: string } {
  return { width: 16, height: 16, data: new Uint8Array(tilePixels(tile, theme, seed).buffer), packId: '' };
}

/**
 * Atlas pixels of a theme: placeholders painted per theme, pack tiles copied as they are.
 * Pure, so the tests can check the scaling without a canvas.
 */
export function paintAtlas(
  theme: ThemeName,
  seed: number,
  packs: PackTiles = {},
): { size: number; tile: number; data: Uint8ClampedArray } {
  const tile = tileSize(packs);
  const border = tile / 8;
  const cell = tile + 2 * border;
  const size = cell * 16;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let t = 0; t < TILE_COUNT; t += 1) {
    const pack = packs[t];
    const width = pack ? pack.width : 16;
    const height = pack ? pack.height : 16;
    const px = pack ? pack.data : tilePixels(t, theme, seed);
    const ox = (t % 16) * cell;
    const oy = Math.floor(t / 16) * cell;
    for (let y = 0; y < cell; y += 1) {
      // The border repeats the edge pixels against bleeding; nearest sampling scales the tile.
      const ty = Math.max(0, Math.min(tile - 1, y - border));
      const sy = Math.min(height - 1, Math.floor((ty * height) / tile));
      for (let x = 0; x < cell; x += 1) {
        const tx = Math.max(0, Math.min(tile - 1, x - border));
        const sx = Math.min(width - 1, Math.floor((tx * width) / tile));
        const si = (sy * width + sx) * 4;
        const di = ((oy + y) * size + ox + x) * 4;
        data[di] = px[si] as number;
        data[di + 1] = px[si + 1] as number;
        data[di + 2] = px[si + 2] as number;
        data[di + 3] = px[si + 3] as number;
      }
    }
  }
  return { size, tile, data };
}

/** Paints the atlas of a theme (about 50 ms at 16 px). Callers cache it per theme. */
export function drawAtlas(theme: ThemeName, seed: number, packs: PackTiles = {}): HTMLCanvasElement {
  const painted = paintAtlas(theme, seed, packs);
  const canvas = document.createElement('canvas');
  canvas.width = painted.size;
  canvas.height = painted.size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const image = ctx.createImageData(painted.size, painted.size);
  image.data.set(painted.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}
