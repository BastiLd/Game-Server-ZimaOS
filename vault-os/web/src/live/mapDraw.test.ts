import { expect, test } from 'vitest';
import { placeAt } from './mapDraw';
import type { TrackPoint } from './types';

test('playing back: walking glides, a teleport jumps, who left is gone', () => {
  const track: Array<TrackPoint | null> = [
    [0, 0, 64, 0],
    [1_000, 10, 64, 0],
    [21_000, 500, 70, 0, 1],
    [30_000, 500, 70, 0],
    null,
    [90_000, 20, 64, 0],
  ];
  expect(placeAt(track, 500)?.[1]).toBe(5);
  expect(placeAt(track, 20_999)?.[1]).toBe(10);
  expect(placeAt(track, 21_000)?.[1]).toBe(500);
  expect(placeAt(track, 60_000)).toBeNull();
  expect(placeAt(track, 140_000)?.[1]).toBe(20);
  expect(placeAt(track, 160_000)).toBeNull();
});
