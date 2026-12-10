// Deterministic random numbers for all filler data (PLAN 4): every page load looks the same.
import { MOCK_SEED } from '@/config/brand';

export interface Rng {
  /** float in [0, 1) */
  next: () => number;
  /** integer in [min, max] */
  int: (min: number, max: number) => number;
  pick: <T>(list: readonly T[]) => T;
  chance: (p: number) => boolean;
}

/** mulberry32; `stream` separates independent sequences derived from the one seed. */
export function createRng(stream = 0): Rng {
  let state = (MOCK_SEED + stream * 0x9e3779b9) >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    pick: <T>(list: readonly T[]): T => list[int(0, list.length - 1)] as T,
    chance: (p) => next() < p,
  };
}

/** A mock UUID (version 4 layout) from the generator. */
export function mockUuid(rng: Rng): string {
  const hex = (length: number): string => Array.from({ length }, () => rng.int(0, 15).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${rng.pick(['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`;
}
