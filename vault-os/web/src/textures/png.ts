// (Opus 5.5) PNG decoder for resource pack textures (round after stage 10, part B). Own code
// instead of a canvas so that pixels come out exact (no premultiplied alpha, no colour
// management) in the browser, in the worker and in the unit tests alike. Supports every
// colour type and bit depth of the PNG standard plus Adam7 interlacing; gamma and colour
// profiles are ignored, as the game itself does.

export interface RgbaImage {
  width: number;
  height: number;
  /** RGBA, 8 bit per channel, rows top to bottom. */
  data: Uint8Array;
}

export class PngError extends Error {
  constructor(
    readonly code: 'not-png' | 'corrupt' | 'too-large' | 'unsupported',
    detail = '',
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'PngError';
  }
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const be32 = (b: Uint8Array, at: number): number =>
  (((b[at] ?? 0) << 24) | ((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0)) >>> 0;

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 33 && SIGNATURE.every((v, i) => bytes[i] === v);
}

/** Width and height from the IHDR chunk, without decoding the image. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (!isPng(bytes) || be32(bytes, 12) !== 0x49484452) return null;
  return { width: be32(bytes, 16), height: be32(bytes, 20) };
}

async function inflate(data: Uint8Array, limit: number): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
    .getReader();
  const out = new Uint8Array(limit);
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (total + value.length > limit) {
        // Extra bytes after the last scanline are tolerated but not stored.
        out.set(value.subarray(0, limit - total), total);
        total = limit;
        await reader.cancel().catch(() => undefined);
        break;
      }
      out.set(value, total);
      total += value.length;
    }
  } catch {
    throw new PngError('corrupt', 'zlib');
  }
  if (total < limit) throw new PngError('corrupt', 'short image data');
  return out;
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const PASSES: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Undoes the scanline filters of one (sub-)image in place; returns the raw rows. */
function unfilter(src: Uint8Array, at: number, rows: number, stride: number, bpp: number): Uint8Array {
  const out = new Uint8Array(rows * stride);
  for (let y = 0; y < rows; y += 1) {
    const type = src[at + y * (stride + 1)] ?? 0;
    const line = at + y * (stride + 1) + 1;
    const o = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const raw = src[line + x] ?? 0;
      const a = x >= bpp ? (out[o + x - bpp] as number) : 0;
      const b = y > 0 ? (out[o - stride + x] as number) : 0;
      const c = x >= bpp && y > 0 ? (out[o - stride + x - bpp] as number) : 0;
      let v: number;
      if (type === 0) v = raw;
      else if (type === 1) v = raw + a;
      else if (type === 2) v = raw + b;
      else if (type === 3) v = raw + ((a + b) >> 1);
      else if (type === 4) v = raw + paeth(a, b, c);
      else throw new PngError('corrupt', `filter ${type}`);
      out[o + x] = v & 255;
    }
  }
  return out;
}

export interface DecodeOptions {
  /** Largest width and height allowed (default 4096). */
  maxSide?: number;
}

export async function decodePng(bytes: Uint8Array, options: DecodeOptions = {}): Promise<RgbaImage> {
  if (!isPng(bytes)) throw new PngError('not-png');
  const maxSide = options.maxSide ?? 4096;
  let width = 0;
  let height = 0;
  let depth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = be32(bytes, at);
    const type = be32(bytes, at + 4);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (body.length < length) throw new PngError('corrupt', 'truncated chunk');
    if (type === 0x49484452) {
      width = be32(body, 0);
      height = be32(body, 4);
      depth = body[8] ?? 0;
      colorType = body[9] ?? 0;
      interlace = body[12] ?? 0;
      if (width < 1 || height < 1) throw new PngError('corrupt', 'size');
      if (width > maxSide || height > maxSide) throw new PngError('too-large', `${width}x${height}`);
      if (!(colorType in CHANNELS) || ![1, 2, 4, 8, 16].includes(depth)) throw new PngError('unsupported');
      if (body[10] !== 0 || body[11] !== 0 || interlace > 1) throw new PngError('unsupported');
    } else if (type === 0x504c5445) palette = body;
    else if (type === 0x74524e53) trns = body;
    else if (type === 0x49444154) idat.push(body);
    else if (type === 0x49454e44) break;
    at += 12 + length;
  }
  if (!width || idat.length === 0) throw new PngError('corrupt', 'missing chunks');
  if (colorType === 3 && !palette) throw new PngError('corrupt', 'palette');
  const channels = CHANNELS[colorType] as number;
  const bitsPerPixel = channels * depth;
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const passes = interlace ? PASSES : ([[0, 0, 1, 1]] as const);
  const sizes = passes.map(([x0, y0, dx, dy]) => {
    const w = Math.max(0, Math.ceil((width - x0) / dx));
    const h = Math.max(0, Math.ceil((height - y0) / dy));
    const stride = Math.ceil((w * bitsPerPixel) / 8);
    return { w, h, stride, bytes: w && h ? h * (stride + 1) : 0 };
  });
  const joined = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of idat) {
    joined.set(part, offset);
    offset += part.length;
  }
  const raw = await inflate(
    joined,
    sizes.reduce((sum, size) => sum + size.bytes, 0),
  );
  const data = new Uint8Array(width * height * 4);
  const max = (1 << depth) - 1;
  const sample = (row: Uint8Array, o: number, index: number): number => {
    if (depth === 8) return row[o + index] as number;
    if (depth === 16) return row[o + index * 2] as number;
    const bit = index * depth;
    const v = ((row[o + (bit >> 3)] as number) >> (8 - depth - (bit & 7))) & max;
    return colorType === 3 ? v : Math.round((v * 255) / max);
  };
  const key16 = (i: number): number => (trns ? ((trns[i * 2] ?? 0) << 8) | (trns[i * 2 + 1] ?? 0) : -1);
  let pos = 0;
  passes.forEach(([x0, y0, dx, dy], p) => {
    const size = sizes[p] as (typeof sizes)[number];
    if (!size.bytes) return;
    const rows = unfilter(raw, pos, size.h, size.stride, bpp);
    pos += size.bytes;
    for (let y = 0; y < size.h; y += 1) {
      for (let x = 0; x < size.w; x += 1) {
        const o = y * size.stride;
        const first = x * channels;
        const d = ((y0 + y * dy) * width + x0 + x * dx) * 4;
        // The raw value (before scaling) decides the transparent colour key of tRNS.
        const rawOf = (c: number): number => {
          if (depth === 16)
            return ((rows[o + (first + c) * 2] as number) << 8) | (rows[o + (first + c) * 2 + 1] as number);
          if (depth === 8) return rows[o + first + c] as number;
          const bit = (first + c) * depth;
          return ((rows[o + (bit >> 3)] as number) >> (8 - depth - (bit & 7))) & max;
        };
        if (colorType === 3) {
          const i = sample(rows, o, first);
          data[d] = palette?.[i * 3] ?? 0;
          data[d + 1] = palette?.[i * 3 + 1] ?? 0;
          data[d + 2] = palette?.[i * 3 + 2] ?? 0;
          data[d + 3] = trns && i < trns.length ? (trns[i] as number) : 255;
        } else if (colorType === 0 || colorType === 4) {
          const g = sample(rows, o, first);
          data[d] = g;
          data[d + 1] = g;
          data[d + 2] = g;
          data[d + 3] =
            colorType === 4 ? sample(rows, o, first + 1) : trns && rawOf(0) === key16(0) ? 0 : 255;
        } else {
          data[d] = sample(rows, o, first);
          data[d + 1] = sample(rows, o, first + 1);
          data[d + 2] = sample(rows, o, first + 2);
          data[d + 3] =
            colorType === 6
              ? sample(rows, o, first + 3)
              : trns && rawOf(0) === key16(0) && rawOf(1) === key16(1) && rawOf(2) === key16(2)
                ? 0
                : 255;
        }
      }
    }
  });
  return { width, height, data };
}
