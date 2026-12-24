// (Opus 5.5) Reads a Java Edition resource pack (1.13 or later) from a ZIP file (round after
// stage 10, part B). Only block and item textures, their .png.mcmeta and pack.mcmeta are
// unpacked; everything else stays packed. Runs in the worker (worker.ts) and in the tests.
import { hash64 } from './hash';
import { decodePng, pngSize, type RgbaImage } from './png';
import { listEntries, readEntry, ZipError, type ZipEntry } from './zip';

export const LIMITS = {
  /** Unpacked bytes per pack. */
  bytes: 250 * 1024 * 1024,
  /** Entries in the ZIP directory. */
  files: 20_000,
  /** (Opus 5.6) The same for a .jar: a Minecraft client has about 30,000 entries. */
  jarFiles: 80_000,
  /** Width and height of one PNG. */
  side: 4096,
} as const;
export type Limits = { [K in keyof typeof LIMITS]: number };

export type PackErrorCode =
  | 'not-zip'
  | 'corrupt'
  | 'encrypted'
  | 'too-large'
  | 'too-many-files'
  | 'unsupported'
  | 'not-a-pack'
  | 'pre-1.13'
  | 'no-textures';

export class PackError extends Error {
  constructor(
    readonly code: PackErrorCode,
    detail = '',
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'PackError';
  }
}

/** One texture as stored: the original PNG bytes plus what the report and the atlas need. */
export interface PackTexture {
  key: string;
  png: Uint8Array;
  /** Size of the whole image. */
  width: number;
  height: number;
  /** Size of one frame (the whole image unless animated). */
  frameWidth: number;
  frameHeight: number;
  /** Frame indices: the first is the frame that is shown, up to four evenly spread. */
  frames: number[];
  animated: boolean;
  /** 64-bit hash of size and RGBA of the whole image (hash.ts): equal hash = equal pixels. */
  hash: string;
}

export interface ParsedPack {
  name: string;
  description: string;
  packFormat: number | null;
  /** (Opus 5.6) Set when the file is a Minecraft client (or its textures): the version. */
  minecraft: string | null;
  textures: PackTexture[];
  /** Textures that could not be used (broken PNG, larger than the limit). */
  skipped: { key: string; reason: 'broken' | 'too-large' }[];
  /** Bytes unpacked. */
  unpacked: number;
}

/** Block and item pictures, and (Opus 5.6) the one entity picture the replay shows: the chest. */
const TEXTURE = /^assets\/([^/]+)\/textures\/((?:block|item)\/.+|entity\/chest\/normal)\.png$/i;
const OLD_TEXTURE = /^assets\/[^/]+\/textures\/(blocks|items)\//i;

function rootOf(names: readonly string[]): string | null {
  if (names.some((n) => n === 'pack.mcmeta' || n.startsWith('assets/'))) return '';
  // One folder deeper (MeinPaket/assets/...): the first folder that holds assets/ or pack.mcmeta.
  for (const name of names) {
    const match = /^([^/]+\/)(assets\/|pack\.mcmeta$)/.exec(name);
    if (match) return match[1] as string;
  }
  return null;
}

const text = new TextDecoder('utf-8');
function json(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(text.decode(bytes).replace(/^﻿/, ''));
  } catch {
    return null;
  }
}

function describe(description: unknown): string {
  if (typeof description === 'string') return description;
  if (Array.isArray(description)) return description.map(describe).join('');
  if (description && typeof description === 'object') {
    const d = description as { text?: unknown; extra?: unknown };
    return `${typeof d.text === 'string' ? d.text : ''}${d.extra ? describe(d.extra) : ''}`;
  }
  return '';
}

/** Frame size and order of an animated texture, as the game reads its .mcmeta. */
export function animationOf(
  meta: unknown,
  width: number,
  height: number,
): { frameWidth: number; frameHeight: number; sequence: number[] } | null {
  const animation = (meta as { animation?: unknown } | null)?.animation;
  if (!animation || typeof animation !== 'object') return null;
  const a = animation as { width?: unknown; height?: unknown; frames?: unknown };
  const w = typeof a.width === 'number' && a.width > 0 ? a.width : null;
  const h = typeof a.height === 'number' && a.height > 0 ? a.height : null;
  let frameWidth: number;
  let frameHeight: number;
  if (w && h) [frameWidth, frameHeight] = [w, h];
  else if (w) [frameWidth, frameHeight] = [w, height];
  else if (h) [frameWidth, frameHeight] = [width, h];
  else frameWidth = frameHeight = Math.min(width, height);
  const columns = Math.max(1, Math.floor(width / frameWidth));
  const count = columns * Math.max(1, Math.floor(height / frameHeight));
  let sequence: number[] = [];
  if (Array.isArray(a.frames)) {
    for (const frame of a.frames) {
      const index = typeof frame === 'number' ? frame : (frame as { index?: unknown } | null)?.index;
      if (typeof index === 'number' && index >= 0 && index < count) sequence.push(Math.floor(index));
    }
  }
  if (sequence.length === 0) sequence = Array.from({ length: count }, (_, i) => i);
  return { frameWidth, frameHeight, sequence };
}

/** Up to four evenly spread entries of a frame sequence; the first is always the first. */
export function spreadFrames(sequence: readonly number[]): number[] {
  const n = Math.min(4, sequence.length);
  return Array.from({ length: n }, (_, i) => sequence[Math.floor((i * sequence.length) / n)] as number);
}

export const MINECRAFT_VERSION = /^\d{1,3}(\.\d{1,3}){1,2}$/;

/**
 * (Opus 5.6) The version of a Minecraft client file: from its version.json (since 1.14), else
 * from the usual file name "1.13.2.jar". Null for resource packs and mods.
 */
function clientVersion(versionFile: unknown, fileName: string): string | null {
  const id = (versionFile as { id?: unknown } | null)?.id;
  if (typeof id === 'string') return MINECRAFT_VERSION.test(id) ? id : null;
  const name = fileName.replace(/\.jar$/i, '');
  return name !== fileName && MINECRAFT_VERSION.test(name) ? name : null;
}

const pixelHash = (image: RgbaImage): string => hash64([image.width, image.height], image.data);

/** Cuts one frame out of an image (frames run left to right, then top to bottom). */
export function frameOf(image: RgbaImage, frameWidth: number, frameHeight: number, index: number): RgbaImage {
  if (frameWidth === image.width && frameHeight === image.height) return image;
  const columns = Math.max(1, Math.floor(image.width / frameWidth));
  const fx = (index % columns) * frameWidth;
  const fy = Math.floor(index / columns) * frameHeight;
  const data = new Uint8Array(frameWidth * frameHeight * 4);
  for (let y = 0; y < frameHeight; y += 1) {
    const from = ((fy + y) * image.width + fx) * 4;
    data.set(image.data.subarray(from, from + frameWidth * 4), y * frameWidth * 4);
  }
  return { width: frameWidth, height: frameHeight, data };
}

function zipToPack(error: unknown): never {
  if (error instanceof ZipError) throw new PackError(error.code, error.message);
  throw error;
}

export async function parsePack(
  bytes: Uint8Array,
  fileName: string,
  onProgress?: (done: number, total: number) => void,
  limits: Limits = LIMITS,
): Promise<ParsedPack> {
  let entries: ZipEntry[];
  try {
    entries = listEntries(bytes, /\.jar$/i.test(fileName) ? limits.jarFiles : limits.files);
  } catch (error) {
    zipToPack(error);
  }
  const files = entries.filter((e) => !e.name.endsWith('/'));
  const root = rootOf(files.map((e) => e.name));
  if (root === null) throw new PackError('not-a-pack');
  const inside = files
    .filter((e) => e.name.startsWith(root))
    .map((e) => ({ entry: e, path: e.name.slice(root.length) }));
  const byPath = new Map(inside.map((f) => [f.path, f.entry]));
  const budget = { remaining: limits.bytes };
  const read = async (entry: ZipEntry): Promise<Uint8Array> => {
    try {
      return await readEntry(bytes, entry, budget);
    } catch (error) {
      return zipToPack(error);
    }
  };

  const textures = inside.filter((f) => TEXTURE.test(f.path));
  if (textures.length === 0) {
    if (inside.some((f) => OLD_TEXTURE.test(f.path))) throw new PackError('pre-1.13');
    if (!byPath.has('pack.mcmeta') && !inside.some((f) => f.path.startsWith('assets/')))
      throw new PackError('not-a-pack');
    throw new PackError('no-textures');
  }
  // A cheap first check on the declared sizes; the real bytes are counted while unpacking.
  const declared = textures.reduce((sum, f) => sum + f.entry.size, 0);
  if (declared > limits.bytes) throw new PackError('too-large');
  if (textures.some((f) => f.entry.flags & 1)) throw new PackError('encrypted');

  let name = fileName.replace(/\.(zip|jar)$/i, '');
  let description = '';
  let packFormat: number | null = null;
  const metaEntry = byPath.get('pack.mcmeta');
  if (metaEntry) {
    const meta = json(await read(metaEntry)) as {
      pack?: { pack_format?: unknown; description?: unknown };
    } | null;
    if (typeof meta?.pack?.pack_format === 'number') packFormat = meta.pack.pack_format;
    description = describe(meta?.pack?.description).trim();
  }
  if (!name) name = description || 'Paket';
  const versionEntry = byPath.get('version.json');
  const minecraft = clientVersion(versionEntry ? json(await read(versionEntry)) : null, fileName);
  if (minecraft) name = `Minecraft ${minecraft}`;

  const out: PackTexture[] = [];
  const skipped: ParsedPack['skipped'] = [];
  const seen = new Set<string>();
  let done = 0;
  onProgress?.(0, textures.length);
  for (const { entry, path } of textures) {
    const match = TEXTURE.exec(path) as RegExpExecArray;
    const key = `${match[1]}:${match[2]}`.toLowerCase();
    done += 1;
    if (seen.has(key)) continue;
    seen.add(key);
    const png = await read(entry);
    const size = pngSize(png);
    if (!size) {
      skipped.push({ key, reason: 'broken' });
    } else if (size.width > limits.side || size.height > limits.side) {
      skipped.push({ key, reason: 'too-large' });
    } else {
      try {
        const image = await decodePng(png, { maxSide: limits.side });
        const metaFile = byPath.get(`${path}.mcmeta`);
        const animation = metaFile
          ? animationOf(json(await read(metaFile)), image.width, image.height)
          : null;
        out.push({
          key,
          png,
          width: image.width,
          height: image.height,
          frameWidth: animation?.frameWidth ?? image.width,
          frameHeight: animation?.frameHeight ?? image.height,
          frames: animation ? spreadFrames(animation.sequence) : [0],
          animated: Boolean(animation && animation.sequence.length > 1),
          hash: pixelHash(image),
        });
      } catch (error) {
        if (error instanceof PackError) throw error;
        skipped.push({ key, reason: 'broken' });
      }
    }
    if (done % 16 === 0 || done === textures.length) onProgress?.(done, textures.length);
  }
  onProgress?.(textures.length, textures.length);
  return {
    name,
    description,
    packFormat,
    minecraft,
    textures: out,
    skipped,
    unpacked: limits.bytes - budget.remaining,
  };
}
