// (Opus 5.6) QR code for short texts: version 5, error correction L, byte mode, mask 0. That
// holds up to 106 bytes in one block, enough for the address of an authenticator app.

const SIZE = 37;
const DATA = 108;
const CHECK = 26;
export const QR_MAX_BYTES = 106;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 128 ? ((x << 1) ^ 0x11d) & 255 : x << 1;
}
const mul = (a: number, b: number): number => (a && b ? (EXP[(LOG[a] ?? 0) + (LOG[b] ?? 0)] ?? 0) : 0);

/** Reed-Solomon check bytes. */
function checkBytes(data: Uint8Array): Uint8Array {
  let generator = [1];
  for (let i = 0; i < CHECK; i += 1) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((value, j) => {
      next[j] = (next[j] ?? 0) ^ value;
      next[j + 1] = (next[j + 1] ?? 0) ^ mul(value, EXP[i] ?? 0);
    });
    generator = next;
  }
  const rest = new Uint8Array(DATA + CHECK);
  rest.set(data);
  for (let i = 0; i < DATA; i += 1) {
    const factor = rest[i] ?? 0;
    if (factor)
      generator.forEach((value, j) => {
        rest[i + j] = (rest[i + j] ?? 0) ^ mul(value, factor);
      });
  }
  return rest.slice(DATA);
}

/** The modules row by row, true for dark. */
export function qrCode(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > QR_MAX_BYTES) throw new RangeError('text too long for this QR code');
  let bits = `0100${bytes.length.toString(2).padStart(8, '0')}`;
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  bits += '0000'.slice(0, DATA * 8 - bits.length);
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const data = new Uint8Array(DATA);
  const used = bits.length / 8;
  for (let i = 0; i < DATA; i += 1)
    data[i] = i < used ? parseInt(bits.slice(i * 8, i * 8 + 8), 2) : (i - used) % 2 ? 0x11 : 0xec;
  let stream = '';
  for (const byte of [...data, ...checkBytes(data)]) stream += byte.toString(2).padStart(8, '0');

  const cells: Array<Array<boolean | null>> = Array.from({ length: SIZE }, () =>
    new Array<boolean | null>(SIZE).fill(null),
  );
  const put = (x: number, y: number, dark: boolean): void => {
    const row = cells[y];
    if (row && x >= 0 && x < SIZE) row[x] = dark;
  };
  const finder = (cx: number, cy: number): void => {
    for (let dy = -4; dy <= 4; dy += 1)
      for (let dx = -4; dx <= 4; dx += 1) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        put(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
  };
  finder(3, 3);
  finder(SIZE - 4, 3);
  finder(3, SIZE - 4);
  for (let dy = -2; dy <= 2; dy += 1)
    for (let dx = -2; dx <= 2; dx += 1) put(30 + dx, 30 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  for (let i = 8; i < SIZE - 8; i += 1) {
    put(i, 6, i % 2 === 0);
    put(6, i, i % 2 === 0);
  }
  // Format: error correction L (01), mask 0, with its check bits; written twice.
  const format = 0b111011111000100;
  for (let i = 0; i < 15; i += 1) {
    const dark = ((format >> i) & 1) === 1;
    if (i < 6) put(8, i, dark);
    else if (i < 8) put(8, i + 1, dark);
    else if (i === 8) put(7, 8, dark);
    else put(14 - i, 8, dark);
    if (i < 8) put(SIZE - 1 - i, 8, dark);
    else put(8, SIZE - 15 + i, dark);
  }
  put(8, SIZE - 8, true);

  let at = 0;
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    const up = ((right + 1) & 2) === 0;
    for (let i = 0; i < SIZE; i += 1) {
      const y = up ? SIZE - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (cells[y]?.[x] !== null) continue;
        put(x, y, (stream[at] === '1') !== ((x + y) % 2 === 0));
        at += 1;
      }
    }
  }
  return cells.map((row) => row.map((cell) => cell === true));
}
