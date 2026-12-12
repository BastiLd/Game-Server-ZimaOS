// (Opus 5.5) A small ZIP reader for resource packs (round after stage 10, part B). It reads
// the central directory and unpacks single entries, stored or deflated, through the
// browser's own DecompressionStream. Nothing is unpacked unless the caller asks for that
// entry, and every unpacked byte counts against a budget, so a zip bomb stops early.

export type ZipErrorCode =
  'not-zip' | 'corrupt' | 'encrypted' | 'too-large' | 'too-many-files' | 'unsupported';

export class ZipError extends Error {
  constructor(
    readonly code: ZipErrorCode,
    detail = '',
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'ZipError';
  }
}

export interface ZipEntry {
  name: string;
  /** 0 stored, 8 deflate. */
  method: number;
  flags: number;
  crc: number;
  compressedSize: number;
  size: number;
  /** Offset of the local file header. */
  offset: number;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

const u16 = (b: Uint8Array, at: number): number => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
const u32 = (b: Uint8Array, at: number): number => (u16(b, at) | (u16(b, at + 2) << 16)) >>> 0;

let crcTable: Uint32Array | null = null;
export function crc32(data: Uint8Array, seed = 0): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = ~seed >>> 0;
  for (let i = 0; i < data.length; i += 1)
    crc = (crcTable[(crc ^ (data[i] as number)) & 255] as number) ^ (crc >>> 8);
  return ~crc >>> 0;
}

const utf8 = new TextDecoder('utf-8');

/** Reads the central directory. Throws a ZipError for anything that is not a plain ZIP. */
export function listEntries(bytes: Uint8Array, maxEntries = Number.POSITIVE_INFINITY): ZipEntry[] {
  if (bytes.length < 22) throw new ZipError('not-zip');
  // The end record sits in the last 22 bytes plus an optional comment of up to 64 KB.
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at -= 1) {
    if (u32(bytes, at) === EOCD) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new ZipError('not-zip');
  const count = u16(bytes, end + 10);
  const size = u32(bytes, end + 12);
  const start = u32(bytes, end + 16);
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff)
    throw new ZipError('unsupported', 'zip64');
  if (count > maxEntries) throw new ZipError('too-many-files', String(count));
  if (start + size > end) throw new ZipError('corrupt', 'central directory');
  const entries: ZipEntry[] = [];
  let at = start;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > end || u32(bytes, at) !== CENTRAL) throw new ZipError('corrupt', 'central header');
    const nameLength = u16(bytes, at + 28);
    const extraLength = u16(bytes, at + 30);
    const commentLength = u16(bytes, at + 32);
    const entry: ZipEntry = {
      flags: u16(bytes, at + 8),
      method: u16(bytes, at + 10),
      crc: u32(bytes, at + 16),
      compressedSize: u32(bytes, at + 20),
      size: u32(bytes, at + 24),
      offset: u32(bytes, at + 42),
      name: utf8.decode(bytes.subarray(at + 46, at + 46 + nameLength)),
    };
    if (entry.compressedSize === 0xffffffff || entry.size === 0xffffffff || entry.offset === 0xffffffff)
      throw new ZipError('unsupported', 'zip64');
    entries.push(entry);
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Shared limit for all entries unpacked from one archive. */
export interface UnpackBudget {
  remaining: number;
}

async function inflateRaw(data: Uint8Array, limit: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) {
        await reader.cancel().catch(() => undefined);
        throw new ZipError('too-large');
      }
      parts.push(value);
    }
  } catch (error) {
    if (error instanceof ZipError) throw error;
    throw new ZipError('corrupt', 'deflate');
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Unpacks one entry and checks its CRC. */
export async function readEntry(
  bytes: Uint8Array,
  entry: ZipEntry,
  budget: UnpackBudget,
): Promise<Uint8Array> {
  if (entry.flags & 1) throw new ZipError('encrypted');
  if (u32(bytes, entry.offset) !== LOCAL) throw new ZipError('corrupt', 'local header');
  const dataStart = entry.offset + 30 + u16(bytes, entry.offset + 26) + u16(bytes, entry.offset + 28);
  if (dataStart + entry.compressedSize > bytes.length) throw new ZipError('corrupt', 'truncated');
  const data = bytes.subarray(dataStart, dataStart + entry.compressedSize);
  // The declared size is only a hint: the real output is counted while it is unpacked.
  if (entry.size > budget.remaining) throw new ZipError('too-large');
  let out: Uint8Array;
  if (entry.method === 0) out = data.slice();
  else if (entry.method === 8) out = await inflateRaw(data, Math.min(budget.remaining, entry.size));
  else throw new ZipError('unsupported', `method ${entry.method}`);
  if (out.length !== entry.size || crc32(out) !== entry.crc) throw new ZipError('corrupt', entry.name);
  budget.remaining -= out.length;
  return out;
}
