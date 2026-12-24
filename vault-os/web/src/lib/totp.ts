// (Opus 5.6) One-time codes of authenticator apps (RFC 6238: SHA-1, 30 seconds, 6 digits).
// Written out by hand because crypto.subtle is missing on plain http pages, and the panel is
// usually opened as http://<address in the home network>.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newSecret(length = 16): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => ALPHABET[byte % 32]).join('');
}

export function decodeBase32(text: string): Uint8Array {
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of text.toUpperCase()) {
    const digit = ALPHABET.indexOf(char);
    if (digit < 0) continue;
    value = ((value << 5) | digit) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function sha1(data: Uint8Array): Uint8Array {
  const size = ((data.length + 8) >> 6) * 64 + 64;
  const padded = new Uint8Array(size);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(size - 4, data.length * 8);
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Uint32Array(80);
  const roll = (x: number, n: number): number => (x << n) | (x >>> (32 - n));
  for (let block = 0; block < size; block += 64) {
    for (let i = 0; i < 80; i += 1)
      w[i] =
        i < 16
          ? view.getUint32(block + i * 4)
          : roll((w[i - 3] ?? 0) ^ (w[i - 8] ?? 0) ^ (w[i - 14] ?? 0) ^ (w[i - 16] ?? 0), 1);
    let [a = 0, b = 0, c = 0, d = 0, e = 0] = h;
    for (let i = 0; i < 80; i += 1) {
      const [f, k] =
        i < 20
          ? [(b & c) | (~b & d), 0x5a827999]
          : i < 40
            ? [b ^ c ^ d, 0x6ed9eba1]
            : i < 60
              ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
              : [b ^ c ^ d, 0xca62c1d6];
      const next = (roll(a, 5) + f + e + k + (w[i] ?? 0)) | 0;
      e = d;
      d = c;
      c = roll(b, 30);
      b = a;
      a = next;
    }
    [a, b, c, d, e].forEach((value, i) => {
      h[i] = ((h[i] ?? 0) + value) | 0;
    });
  }
  const out = new DataView(new ArrayBuffer(20));
  h.forEach((value, i) => out.setInt32(i * 4, value));
  return new Uint8Array(out.buffer);
}

function hmac(key: Uint8Array, message: Uint8Array): Uint8Array {
  const block = new Uint8Array(64);
  block.set(key.length > 64 ? sha1(key) : key);
  const join = (pad: number, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(64 + data.length);
    out.set(block.map((byte) => byte ^ pad));
    out.set(data, 64);
    return out;
  };
  return sha1(join(0x5c, sha1(join(0x36, message))));
}

/** The code of the time step at `now` (epoch ms), shifted by `step` steps of 30 seconds. */
export function totp(secret: string, now: number, step = 0): string {
  const message = new DataView(new ArrayBuffer(8));
  const counter = Math.floor(now / 30_000) + step;
  message.setUint32(0, Math.floor(counter / 2 ** 32));
  message.setUint32(4, counter >>> 0);
  const hash = hmac(decodeBase32(secret), new Uint8Array(message.buffer));
  const at = (hash[19] ?? 0) & 0xf;
  const value = new DataView(hash.buffer).getUint32(at) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, '0');
}

/** Accepts the current code and its neighbours, because clocks are never exact. */
export const checkTotp = (secret: string, code: string, now = Date.now()): boolean =>
  [0, -1, 1].some((step) => totp(secret, now, step) === code);
