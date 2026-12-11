// The iron shovel (PLAN 11.4): an own 16 × 16 pixel drawing, extruded 1/16 block thick.
// (Opus 5.5) Every pixel becomes a small box face; colours sit in the vertices so that the
// theme only swaps one colour attribute.
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { ThemeName } from '@/config/brand';
import { egaDither } from '../world/atlas';

const DRAWING = [
  '............BB..',
  '...........BbbB.',
  '..........BbbebB',
  '..........BbbbeB',
  '...........BbbB.',
  '..........dBBB..',
  '.........dh.....',
  '........dh......',
  '.......dh.......',
  '......dh........',
  '.....dh.........',
  '....dh..........',
  '...dh...........',
  '..dh............',
  '.dh.............',
  '.d..............',
];
const COLORS: Record<string, string> = {
  b: '#c8ccd2',
  B: '#6e747c',
  e: '#f4f6f8',
  h: '#8a5a2b',
  d: '#5a3a1c',
};

/** Size of one pixel of the drawing in blocks: the entity is half a block wide. */
export const ITEM_PIXEL = 1 / 32;

const filled = (x: number, y: number): boolean => (DRAWING[y]?.[x] ?? '.') !== '.';

const PAPER = [246, 240, 228];
function colorOf(char: string, theme: ThemeName, x: number, y: number): [number, number, number] {
  const n = Number.parseInt((COLORS[char] ?? '#ffffff').slice(1), 16);
  let c: [number, number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  if (theme === 'watercolor')
    c = [
      c[0] + (PAPER[0]! - c[0]) * 0.2,
      c[1] + (PAPER[1]! - c[1]) * 0.2,
      c[2] + (PAPER[2]! - c[2]) * 0.2,
      255,
    ];
  if (theme === 'pixel') c = egaDither(c, x, y);
  // Vertex colours are linear; the drawing is sRGB.
  const lin = (v: number): number => (v / 255) ** 2.2;
  return [lin(c[0]), lin(c[1]), lin(c[2])];
}

/** Geometry of the shovel, centred on its middle, lying in the x/y plane. */
export function createItemGeometry(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const pixels: number[] = [];
  let current = 0;
  const p = ITEM_PIXEL;
  const half = 1 / 32;
  const quad = (corners: number[][], n: [number, number, number]): void => {
    const base = position.length / 3;
    for (const c of corners) {
      position.push(c[0] as number, c[1] as number, c[2] as number);
      normal.push(...n);
      pixels.push(current);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      if (!filled(x, y)) continue;
      current = y * 16 + x;
      const x0 = (x - 8) * p;
      const x1 = x0 + p;
      const y1 = (8 - y) * p;
      const y0 = y1 - p;
      quad(
        [
          [x0, y0, half],
          [x1, y0, half],
          [x1, y1, half],
          [x0, y1, half],
        ],
        [0, 0, 1],
      );
      quad(
        [
          [x1, y0, -half],
          [x0, y0, -half],
          [x0, y1, -half],
          [x1, y1, -half],
        ],
        [0, 0, -1],
      );
      if (!filled(x - 1, y))
        quad(
          [
            [x0, y0, -half],
            [x0, y0, half],
            [x0, y1, half],
            [x0, y1, -half],
          ],
          [-1, 0, 0],
        );
      if (!filled(x + 1, y))
        quad(
          [
            [x1, y0, half],
            [x1, y0, -half],
            [x1, y1, -half],
            [x1, y1, half],
          ],
          [1, 0, 0],
        );
      if (!filled(x, y - 1))
        quad(
          [
            [x0, y1, half],
            [x1, y1, half],
            [x1, y1, -half],
            [x0, y1, -half],
          ],
          [0, 1, 0],
        );
      if (!filled(x, y + 1))
        quad(
          [
            [x0, y0, -half],
            [x1, y0, -half],
            [x1, y0, half],
            [x0, y0, half],
          ],
          [0, -1, 0],
        );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(position.length), 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  geometry.userData.pixels = pixels;
  return geometry;
}

/** Paints the vertex colours of the shovel for a theme. */
export function paintItem(geometry: BufferGeometry, theme: ThemeName): void {
  const pixels = geometry.userData.pixels as number[];
  const color = geometry.getAttribute('color');
  for (let i = 0; i < color.count; i += 1) {
    const pixel = pixels[i] ?? 0;
    const px = pixel % 16;
    const py = Math.floor(pixel / 16);
    const [r, g, b] = colorOf(DRAWING[py]?.[px] ?? 'b', theme, px, py);
    color.setXYZ(i, r, g, b);
  }
  color.needsUpdate = true;
}
