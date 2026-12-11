// Procedural 64 × 64 skins (PLAN 11.4 and 12.5). (Opus 5.5) Painted from the skin spec of
// PLAN 5 into the usual 64 × 64 box layout; watercolor lightens towards the paper, pixel
// quantises to the EGA palette. Nothing is copied from any existing skin.
import type { ThemeName } from '@/config/brand';
import type { SkinSpec } from '@/data/types';
import { faceGrid } from '@/lib/skin';
import { egaDither } from '../world/atlas';

/**
 * (Opus 5.5) Brighter and more saturated before the EGA snap: muted clothes (the green-brown
 * jacket of SpielerY) otherwise all land on dark grey, the colour of the stone around them.
 */
function vivid(c: readonly [number, number, number, number]): [number, number, number, number] {
  const mean = (c[0] + c[1] + c[2]) / 3;
  const push = (v: number): number => Math.max(0, Math.min(255, (mean + (v - mean) * 1.6) * 1.2));
  return [push(c[0]), push(c[1]), push(c[2]), c[3]];
}

type Rgba = [number, number, number, number];

const hex = (value: string): Rgba => {
  const n = Number.parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
};
const shade = (c: Rgba, f: number): Rgba => [c[0] * f, c[1] * f, c[2] * f, c[3]];

/** Regions of a box in the 64 × 64 layout: origin (u, v) and box size w × h × d. */
export interface BoxUv {
  u: number;
  v: number;
  w: number;
  h: number;
  d: number;
}

export const PARTS = {
  head: { u: 0, v: 0, w: 8, h: 8, d: 8 },
  body: { u: 16, v: 16, w: 8, h: 12, d: 4 },
  rightArm: { u: 40, v: 16, w: 4, h: 12, d: 4 },
  leftArm: { u: 32, v: 48, w: 4, h: 12, d: 4 },
  rightLeg: { u: 0, v: 16, w: 4, h: 12, d: 4 },
  leftLeg: { u: 16, v: 48, w: 4, h: 12, d: 4 },
} as const satisfies Record<string, BoxUv>;
export type PartName = keyof typeof PARTS;

/** Second layer (hood, collar) one box size further in the layout. */
export const OVERLAY: Record<PartName, BoxUv> = {
  head: { u: 32, v: 0, w: 8, h: 8, d: 8 },
  body: { u: 16, v: 32, w: 8, h: 12, d: 4 },
  rightArm: { u: 40, v: 32, w: 4, h: 12, d: 4 },
  leftArm: { u: 48, v: 48, w: 4, h: 12, d: 4 },
  rightLeg: { u: 0, v: 32, w: 4, h: 12, d: 4 },
  leftLeg: { u: 0, v: 48, w: 4, h: 12, d: 4 },
};

type Face = 'top' | 'bottom' | 'right' | 'front' | 'left' | 'back';
/** Pixel rectangle of one face of a box: x, y, width, height. */
export function faceRect(box: BoxUv, face: Face): [number, number, number, number] {
  const { u, v, w, h, d } = box;
  switch (face) {
    case 'top':
      return [u + d, v, w, d];
    case 'bottom':
      return [u + d + w, v, w, d];
    case 'right':
      return [u, v + d, d, h];
    case 'front':
      return [u + d, v + d, w, h];
    case 'left':
      return [u + d + w, v + d, d, h];
    default:
      return [u + d + w + d, v + d, w, h];
  }
}

const FACES: Face[] = ['top', 'bottom', 'right', 'front', 'left', 'back'];

class Painter {
  readonly px = new Uint8ClampedArray(64 * 64 * 4);

  set(x: number, y: number, c: Rgba): void {
    if (x < 0 || y < 0 || x >= 64 || y >= 64) return;
    const i = (y * 64 + x) * 4;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
    this.px[i + 3] = c[3];
  }

  /** Fills every face of a box; `pick` gets the face and the pixel inside it. */
  box(box: BoxUv, pick: (face: Face, x: number, y: number, w: number, h: number) => Rgba | null): void {
    for (const face of FACES) {
      const [fx, fy, fw, fh] = faceRect(box, face);
      for (let y = 0; y < fh; y += 1)
        for (let x = 0; x < fw; x += 1) {
          const c = pick(face, x, y, fw, fh);
          if (c) this.set(fx + x, fy + y, c);
        }
    }
  }
}

function paint(spec: SkinSpec): Painter {
  const p = new Painter();
  const skin = hex(spec.skin);
  const hair = hex(spec.hair);
  const wear = hex(spec.headwearColor);
  const torso = hex(spec.torso);
  const accent = hex(spec.torsoAccent);
  const legs = hex(spec.legs);
  const shoes = hex(spec.shoes);
  const face = faceGrid(spec).map(hex);
  const top =
    spec.headwear === 'hood' || spec.headwear === 'cap' ? wear : spec.headwear === 'bald' ? skin : hair;

  p.box(PARTS.head, (side, x, y) => {
    if (side === 'front') return face[y * 8 + x] ?? skin;
    if (side === 'top') return top;
    if (side === 'bottom') return shade(skin, 0.85);
    if (side === 'back') return y < 6 ? top : shade(skin, 0.9);
    // Sides: hair or headwear over the ears.
    if (y < 2 || (y < 4 && (side === 'right' ? x < 4 : x > 3))) return top;
    return shade(skin, 0.95);
  });
  p.box(PARTS.body, (side, x, y, w) => {
    if (side === 'top' || side === 'bottom') return shade(torso, 0.85);
    if (spec.description.includes('Streifen') && y % 4 === 1) return accent;
    if (side === 'front') {
      if (spec.headwear === 'hood' && (x === 2 || x === 5) && y > 0 && y < 5) return accent;
      if (spec.headwear === 'hood' && y >= 7 && y <= 9 && x > 1 && x < 6) return shade(torso, 0.78);
      if (spec.headwear === 'cap' && x === w / 2) return accent;
      if (spec.description.includes('violett') && y >= 8) return accent;
      if (spec.description.includes('golden') && (y === 0 || x === 3 || x === 4)) return accent;
    }
    if (spec.description.includes('violett') && y >= 8) return accent;
    return side === 'back' ? shade(torso, 0.92) : torso;
  });
  for (const arm of [PARTS.rightArm, PARTS.leftArm]) {
    p.box(arm, (side, _x, y, _w, h) => {
      if (side === 'top') return torso;
      if (side === 'bottom') return skin;
      if (y >= h - 3) return skin;
      if (spec.description.includes('Streifen') && y % 4 === 1) return accent;
      if (spec.description.includes('golden') && y === h - 4) return accent;
      return side === 'back' ? shade(torso, 0.92) : torso;
    });
  }
  for (const leg of [PARTS.rightLeg, PARTS.leftLeg]) {
    p.box(leg, (side, _x, y, _w, h) => {
      if (side === 'bottom') return shoes;
      if (side === 'top') return legs;
      if (y >= h - 2) return shoes;
      return side === 'back' ? shade(legs, 0.9) : legs;
    });
  }
  // Second layer: the hood frames the face, everything else stays empty (transparent).
  if (spec.headwear === 'hood') {
    p.box(OVERLAY.head, (side, x, y) => {
      if (side === 'bottom') return null;
      if (side === 'front') return x === 0 || x === 7 || y === 0 ? shade(wear, 1.1) : null;
      if (side === 'right' || side === 'left') return y < 7 ? wear : null;
      return wear;
    });
  }
  if (spec.headwear === 'cap') {
    p.box(OVERLAY.head, (side, _x, y) => (side === 'top' || y === 0 ? wear : null));
  }
  // A collar on the body layer.
  p.box(OVERLAY.body, (side, _x, y) =>
    side !== 'bottom' && side !== 'top' && y === 0 ? shade(torso, 0.7) : null,
  );
  return p;
}

const PAPER: Rgba = [246, 240, 228, 255];

/** Paints the skin of a figure for a theme. */
export function drawSkin(theme: ThemeName, spec: SkinSpec): HTMLCanvasElement {
  const painter = paint(spec);
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const image = ctx.createImageData(64, 64);
  for (let y = 0; y < 64; y += 1) {
    for (let x = 0; x < 64; x += 1) {
      const i = (y * 64 + x) * 4;
      let c: Rgba = [
        painter.px[i] as number,
        painter.px[i + 1] as number,
        painter.px[i + 2] as number,
        painter.px[i + 3] as number,
      ];
      if (c[3] > 0 && theme === 'watercolor') {
        const lift = 0.2;
        c = [
          c[0] + (PAPER[0] - c[0]) * lift,
          c[1] + (PAPER[1] - c[1]) * lift,
          c[2] + (PAPER[2] - c[2]) * lift,
          c[3],
        ];
      } else if (c[3] > 0 && theme === 'pixel') c = egaDither(vivid(c), x, y);
      image.data[i] = c[0];
      image.data[i + 1] = c[1];
      image.data[i + 2] = c[2];
      image.data[i + 3] = c[3];
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
