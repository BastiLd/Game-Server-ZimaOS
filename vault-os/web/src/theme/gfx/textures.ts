// Procedural textures of the furniture (PLAN 12.1: everything is painted in code, seeded).
import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RedFormat,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import type { ThemeName } from '@/config/brand';
import { createRng } from '@/data/mock/rng';

export type TextureName = 'steel' | 'wood' | 'floor' | 'wall' | 'pad';

type Painter = (ctx: CanvasRenderingContext2D, size: number, rng: () => number) => void;

const speckle = (
  ctx: CanvasRenderingContext2D,
  size: number,
  rng: () => number,
  count: number,
  alpha: number,
): void => {
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = rng() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
    ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 2, 1 + rng() * 2);
  }
};

const REALISTIC: Record<TextureName, Painter> = {
  // Brushed sheet steel: long horizontal streaks.
  steel: (ctx, size, rng) => {
    ctx.fillStyle = '#c9ccd1';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i += 1) {
      const y = rng() * size;
      const shade = 150 + rng() * 105;
      ctx.fillStyle = `rgba(${shade},${shade},${shade + 4},${0.05 + rng() * 0.1})`;
      ctx.fillRect(rng() * size - size / 2, y, size * (0.4 + rng()), 1);
    }
  },
  wood: (ctx, size, rng) => {
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i += 1) {
      const y = rng() * size;
      const dark = rng() < 0.6;
      ctx.strokeStyle = dark
        ? `rgba(40,24,12,${0.08 + rng() * 0.2})`
        : `rgba(190,140,90,${0.05 + rng() * 0.12})`;
      ctx.lineWidth = 0.5 + rng() * 2.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      const wave = 2 + rng() * 6;
      for (let x = 0; x <= size; x += 16) ctx.lineTo(x, y + Math.sin((x / size) * Math.PI * 2 + i) * wave);
      ctx.stroke();
    }
  },
  floor: (ctx, size, rng) => {
    ctx.fillStyle = '#2b2a28';
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, rng, 5000, 0.05);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
  },
  wall: (ctx, size, rng) => {
    ctx.fillStyle = '#4a4e4b';
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, rng, 7000, 0.035);
  },
  pad: (ctx, size, rng) => {
    ctx.fillStyle = '#1f3a2c';
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, rng, 3000, 0.04);
  },
};

/** A soft blot of colour, the basic stroke of the watercolor painters. */
function wash(
  ctx: CanvasRenderingContext2D,
  size: number,
  rng: () => number,
  colors: string[],
  count: number,
  alpha = '55',
): void {
  for (let i = 0; i < count; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const r = size * (0.08 + rng() * 0.22);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    const color = colors[Math.floor(rng() * colors.length)] ?? '#ffffff';
    gradient.addColorStop(0, `${color}${alpha}`);
    gradient.addColorStop(1, `${color}00`);
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function hatch(
  ctx: CanvasRenderingContext2D,
  size: number,
  rng: () => number,
  color: string,
  count: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < count; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const length = size * (0.05 + rng() * 0.12);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + length * 0.25 + (rng() - 0.5) * 4);
    ctx.stroke();
  }
}

const WATERCOLOR: Record<TextureName, Painter> = {
  steel: (ctx, size, rng) => {
    ctx.fillStyle = '#a9d2cf';
    ctx.fillRect(0, 0, size, size);
    wash(ctx, size, rng, ['#7fd6d0', '#c8e4e0', '#8fb8c4'], 26);
  },
  wood: (ctx, size, rng) => {
    ctx.fillStyle = '#c99a6b';
    ctx.fillRect(0, 0, size, size);
    wash(ctx, size, rng, ['#a8703f', '#e0b98a', '#b98250'], 30);
    hatch(ctx, size, rng, 'rgba(90,50,25,0.28)', 90);
  },
  floor: (ctx, size, rng) => {
    ctx.fillStyle = '#d8c4a4';
    ctx.fillRect(0, 0, size, size);
    wash(ctx, size, rng, ['#c0a680', '#e6d6b8', '#b7a7e8'], 24);
    hatch(ctx, size, rng, 'rgba(90,70,50,0.16)', 50);
  },
  wall: (ctx, size, rng) => {
    ctx.fillStyle = '#efe4cf';
    ctx.fillRect(0, 0, size, size);
    // (Opus 5.5) A tinted sheet of paper (PLAN 12.4), so the washes stay faint.
    wash(ctx, size, rng, ['#f4a6c0', '#f6f0e4', '#d9cff5', '#f7de87'], 22, '26');
  },
  pad: (ctx, size, rng) => {
    ctx.fillStyle = '#9d8cf0';
    ctx.fillRect(0, 0, size, size);
    wash(ctx, size, rng, ['#8472e0', '#b9aef5'], 18);
  },
};

/** Two-colour ordered dither on a small tile. */
const dither =
  (a: string, b: string, share: number): Painter =>
  (ctx, size) => {
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        ctx.fillStyle = ((bayer[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16 < share ? b : a;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  };

const PIXEL: Record<TextureName, Painter> = {
  steel: dither('#AAAAAA', '#555555', 0.12),
  wood: (ctx, size, rng) => {
    dither('#AA5500', '#000000', 0.2)(ctx, size, rng);
    ctx.fillStyle = '#000000';
    for (let y = 7; y < size; y += 8) ctx.fillRect(0, y, size, 1);
  },
  floor: dither('#555555', '#000000', 0.5),
  wall: dither('#555555', '#0000AA', 0.25),
  pad: dither('#00AA00', '#000000', 0.3),
};

const PAINTERS: Record<ThemeName, Record<TextureName, Painter>> = {
  realistic: REALISTIC,
  watercolor: WATERCOLOR,
  pixel: PIXEL,
};

const SEEDS: Record<TextureName, number> = { steel: 1, wood: 2, floor: 3, wall: 4, pad: 5 };

export function paintTexture(name: TextureName, theme: ThemeName, anisotropy: number): Texture {
  const size = theme === 'pixel' ? 32 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) PAINTERS[theme][name](ctx, size, createRng(1200 + SEEDS[name]).next);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  if (theme === 'pixel') {
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.generateMipmaps = false;
  } else {
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = anisotropy;
  }
  return texture;
}

/** The four-step ramp of the toon materials (PLAN 12.2). */
export function toonRamp(): Texture {
  const texture = new DataTexture(new Uint8Array([96, 150, 205, 255]), 4, 1, RedFormat);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/** 256 px of seeded noise for wobble, grain and paper in the post chain. */
export function noiseTexture(): Texture {
  const size = 256;
  const rng = createRng(1299).next;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.floor(rng() * 256);
  const texture = new DataTexture(data, size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
