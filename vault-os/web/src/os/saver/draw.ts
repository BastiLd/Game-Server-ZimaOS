// (Opus 5.5) The three screensavers of PLAN 9.23, own designs. Drawing is a pure function of
// time, so the full-screen saver and the CRT monitor of the archive (PLAN 10.1) share it, and
// reduced motion simply draws one fixed moment.
import type { ThemeName } from '@/config/brand';

/** Moment drawn when motion is reduced: a calm, already patterned frame. */
export const STILL_MS = 14_000;

const hash = (a: number, b = 0): number => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};

/** Realistic: folder silhouettes drifting slowly upwards on a dark ground. */
function folders(ctx: CanvasRenderingContext2D, t: number, w: number, h: number): void {
  ctx.fillStyle = '#0a0e13';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.max(0.35, Math.min(w, h) / 720);
  const count = 14;
  for (let i = 0; i < count; i += 1) {
    const size = (70 + hash(i, 1) * 70) * scale;
    const speed = (0.006 + hash(i, 2) * 0.01) * scale;
    const span = h + size * 3;
    const y = span - ((hash(i, 3) * span + t * speed) % span) - size * 1.5;
    const x = hash(i, 4) * w + Math.sin(t * 0.00025 + i * 1.7) * 40 * scale;
    const angle = Math.sin(t * 0.00018 + i) * 0.35;
    const depth = 0.35 + hash(i, 5) * 0.65;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const bw = size;
    const bh = size * 0.74;
    ctx.globalAlpha = 0.18 + depth * 0.32;
    ctx.fillStyle = '#8f7a4e';
    ctx.strokeStyle = '#d9c38f';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(-bw / 2, -bh / 2);
    ctx.lineTo(-bw / 2 + bw * 0.32, -bh / 2);
    ctx.lineTo(-bw / 2 + bw * 0.38, -bh / 2 - bh * 0.14);
    ctx.lineTo(-bw / 2 + bw * 0.7, -bh / 2 - bh * 0.14);
    ctx.lineTo(-bw / 2 + bw * 0.76, -bh / 2);
    ctx.lineTo(bw / 2, -bh / 2);
    ctx.lineTo(bw / 2, bh / 2);
    ctx.lineTo(-bw / 2, bh / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha *= 0.6;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.36, -bh * 0.1);
    ctx.lineTo(bw * 0.2, -bh * 0.1);
    ctx.moveTo(-bw * 0.36, bh * 0.08);
    ctx.lineTo(bw * 0.3, bh * 0.08);
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

const INKS = ['#1f4e8c', '#3b2f7a', '#8a4a1c', '#1f6e5e', '#9a2a3c'];

/** Watercolour: ink drops that bloom on paper and run into petal patterns. */
function inkDrops(ctx: CanvasRenderingContext2D, t: number, w: number, h: number): void {
  ctx.fillStyle = '#f3ead7';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.max(0.35, Math.min(w, h) / 720);
  const period = 9000;
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const local = t + hash(i, 9) * period;
    const cycle = Math.floor(local / period);
    const phase = (local % period) / period;
    const cx = (0.08 + hash(i, cycle * 3 + 1) * 0.84) * w;
    const cy = (0.08 + hash(i, cycle * 3 + 2) * 0.84) * h;
    const ink = INKS[Math.floor(hash(i, cycle * 3 + 3) * INKS.length)] ?? '#1d3557';
    const grow = 1 - (1 - phase) ** 3;
    const radius = (40 + hash(i, cycle + 7) * 90) * scale * grow;
    const petals = 5 + Math.floor(hash(i, cycle + 11) * 4);
    const fade = phase < 0.85 ? 1 : (1 - phase) / 0.15;
    for (let ring = 0; ring < 4; ring += 1) {
      const r = radius * (1 - ring * 0.22);
      ctx.beginPath();
      for (let k = 0; k <= 64; k += 1) {
        const a = (k / 64) * Math.PI * 2;
        const wobble = 1 + 0.16 * Math.sin(a * petals + i + ring * 0.8) + 0.05 * Math.sin(a * 13 + cycle);
        const px = cx + Math.cos(a) * r * wobble;
        const py = cy + Math.sin(a) * r * wobble;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.globalAlpha = (0.1 + ring * 0.05) * fade;
      ctx.fillStyle = ink;
      ctx.fill();
      if (ring === 0) {
        ctx.globalAlpha = 0.45 * fade;
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1, 1.2 * scale);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

/** EGA colours only (PLAN 12.2), so the pixel theme stays inside its palette. */
const EGA_KEYS = ['#FFFF55', '#55FFFF', '#FF55FF', '#55FF55', '#FFFFFF'];
const KEY_SPRITE = ['.###......', '#...#######', '#...#.#.#..', '.###.......'];

/** Pixel: keys that wander cell by cell over a grid. */
function keys(ctx: CanvasRenderingContext2D, t: number, w: number, h: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  const cell = Math.max(8, Math.round(h / 24 / 4) * 4);
  ctx.fillStyle = '#0000AA';
  for (let x = 0; x < w; x += cell) ctx.fillRect(x, 0, 1, h);
  for (let y = 0; y < h; y += cell) ctx.fillRect(0, y, w, 1);
  const cols = Math.max(2, Math.floor(w / cell));
  const rows = Math.max(2, Math.floor(h / cell));
  const px = Math.max(1, Math.floor(cell / 6));
  const step = Math.floor(t / 300);
  for (let i = 0; i < 8; i += 1) {
    const ax = 0.0004 + hash(i, 1) * 0.0005;
    const ay = 0.0003 + hash(i, 2) * 0.0005;
    const ts = step * 300;
    const col = Math.round((Math.sin(ts * ax + hash(i, 3) * 6.28) * 0.5 + 0.5) * (cols - 3));
    const row = Math.round((Math.sin(ts * ay + hash(i, 4) * 6.28) * 0.5 + 0.5) * (rows - 2));
    ctx.fillStyle = EGA_KEYS[i % EGA_KEYS.length] ?? '#FFFF55';
    const ox = col * cell + 1;
    const oy = row * cell + Math.floor((cell - KEY_SPRITE.length * px) / 2);
    KEY_SPRITE.forEach((line, y) => {
      [...line].forEach((ch, x) => {
        if (ch === '#') ctx.fillRect(ox + x * px, oy + y * px, px, px);
      });
    });
  }
}

export function drawSaver(
  ctx: CanvasRenderingContext2D,
  theme: ThemeName,
  t: number,
  w: number,
  h: number,
): void {
  if (theme === 'watercolor') inkDrops(ctx, t, w, h);
  else if (theme === 'pixel') keys(ctx, t, w, h);
  else folders(ctx, t, w, h);
}
