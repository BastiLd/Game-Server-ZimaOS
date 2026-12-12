// (Opus 5.5) Builds tiny resource packs in code for the unit tests and check:texturen
// (round after stage 10, part B). No game files: every texture is a plain colour or a
// pattern made here. PNG and ZIP are written with node:zlib only.
import { crc32, deflateRawSync, deflateSync } from 'node:zlib';

const be32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
};
function chunk(type, body) {
  const head = Buffer.from(type, 'latin1');
  return Buffer.concat([be32(body.length), head, body, be32(crc32(Buffer.concat([head, body])))]);
}

const PASSES = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

/**
 * A PNG of `width` × `height`. `pixel(x, y)` returns [r, g, b, a]; `color` fills the image.
 * Options: `type` 6 (RGBA, default), 2 (RGB), 3 (palette, needs ≤ 16 colours for depth 4),
 * 0 (grey); `depth` 8 (default) or 4 for palettes; `interlace` true for Adam7.
 */
export function makePng({ width, height, color, pixel, type = 6, depth = 8, interlace = false }) {
  const at = pixel ?? (() => color);
  const palette = [];
  const indexOf = (c) => {
    const k = c.join(',');
    let i = palette.findIndex((p) => p.join(',') === k);
    if (i < 0) {
      palette.push(c);
      i = palette.length - 1;
    }
    return i;
  };
  const channels = { 0: 1, 2: 3, 3: 1, 6: 4 }[type];
  const passes = interlace ? PASSES : [[0, 0, 1, 1]];
  const lines = [];
  for (const [x0, y0, dx, dy] of passes) {
    const w = Math.max(0, Math.ceil((width - x0) / dx));
    const h = Math.max(0, Math.ceil((height - y0) / dy));
    if (!w || !h) continue;
    for (let j = 0; j < h; j += 1) {
      const values = [];
      for (let i = 0; i < w; i += 1) {
        const c = at(x0 + i * dx, y0 + j * dy);
        if (type === 6) values.push(c[0], c[1], c[2], c[3]);
        else if (type === 2) values.push(c[0], c[1], c[2]);
        else if (type === 0) values.push(c[0]);
        else values.push(indexOf(c));
      }
      let row;
      if (depth === 8) row = Buffer.from(values);
      else {
        row = Buffer.alloc(Math.ceil((w * channels * depth) / 8));
        values.forEach((v, i) => {
          const bit = i * depth;
          row[bit >> 3] |= v << (8 - depth - (bit & 7));
        });
      }
      lines.push(Buffer.from([0]), row);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = depth;
  ihdr[9] = type;
  ihdr[12] = interlace ? 1 : 0;
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr)];
  const idat = deflateSync(Buffer.concat(lines));
  if (type === 3) {
    parts.push(chunk('PLTE', Buffer.from(palette.flatMap((c) => [c[0], c[1], c[2]]))));
    if (palette.some((c) => c[3] !== 255)) parts.push(chunk('tRNS', Buffer.from(palette.map((c) => c[3]))));
  }
  parts.push(chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}

/** A ZIP archive. files: [{ name, data, method: 'deflate' | 'store', encrypted }]. */
export function makeZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data ?? '');
    const name = Buffer.from(file.name, 'utf8');
    const deflate = (file.method ?? 'deflate') === 'deflate';
    const body = deflate ? deflateRawSync(data) : data;
    const crc = crc32(data);
    const flags = (file.encrypted ? 1 : 0) | 0x800;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(file.declaredSize ?? data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(file.declaredSize ?? data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    centrals.push(central, name);
    offset += 30 + name.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** A solid colour texture, `size` px square, as PNG. */
export const solid = (rgba, size = 16) => makePng({ width: size, height: size, color: rgba });

/**
 * A resource pack. textures: { 'minecraft:block/stone': png, ... }; extra: more files
 * { path: data }; root: folder the pack sits in (e.g. 'MeinPaket/'); format: pack_format.
 */
export function makePack({ name = 'Testpaket', format = 15, textures = {}, extra = {}, root = '', method }) {
  const files = [
    {
      name: `${root}pack.mcmeta`,
      data: JSON.stringify({ pack: { pack_format: format, description: name } }),
      method,
    },
  ];
  for (const [key, png] of Object.entries(textures)) {
    const [namespace, path] = key.split(':');
    files.push({ name: `${root}assets/${namespace}/textures/${path}.png`, data: png, method });
  }
  for (const [path, data] of Object.entries(extra)) files.push({ name: `${root}${path}`, data, method });
  return makeZip(files);
}

export const RED = [220, 30, 30, 255];
export const BLUE = [30, 60, 220, 255];
export const GREEN = [30, 200, 60, 255];
