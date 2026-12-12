// (Opus 5.5) A 64-bit pixel hash (two 32-bit FNV-1a style runs with different primes). Not
// crypto.subtle: VAULT-OS is often served over plain HTTP in the home network, where the
// browser offers no SubtleCrypto. Equal hash means equal pixels with a collision chance far
// below anything that matters for a duplicate report.

export function hash64(head: readonly number[], data: Uint8Array): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  const step = (v: number): void => {
    a = Math.imul(a ^ v, 0x01000193);
    b = Math.imul(b ^ v, 0x5bd1e995);
    b ^= b >>> 15;
  };
  for (const v of head) {
    step(v & 255);
    step((v >>> 8) & 255);
    step((v >>> 16) & 255);
    step((v >>> 24) & 255);
  }
  for (let i = 0; i < data.length; i += 1) step(data[i] as number);
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
