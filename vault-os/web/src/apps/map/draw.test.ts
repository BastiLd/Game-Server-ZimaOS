import { describe, expect, it } from 'vitest';
import { freePlace, type LabelBox } from './draw';

describe('labels on the map', () => {
  const box = (x: number, y: number): LabelBox => [x, y, x + 40, y + 16];

  it('keeps the first place while it is free', () => {
    expect(freePlace([box(0, 0), box(0, 20)], [])).toBe(0);
    expect(freePlace([box(0, 0), box(0, 20)], [box(40, 0)])).toBe(0);
  });

  it('moves to the next place when another label lies there', () => {
    expect(freePlace([box(0, 0), box(0, 20)], [box(30, 4)])).toBe(1);
    expect(freePlace([box(0, 0), box(0, 40)], [box(10, 10)])).toBe(1);
  });

  it('says when nothing is free', () => {
    expect(freePlace([box(0, 0)], [box(10, 10)])).toBe(-1);
  });
});
