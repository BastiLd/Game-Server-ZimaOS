// Procedural skins (PLAN 5): the 8×8 face of a player, derived from the colours of the
// skin spec. The 3D stages paint the full 64×64 layout from the same spec.
import type { SkinSpec } from '@/data/types';

const shade = (hex: string, factor: number): string => {
  const n = Number.parseInt(hex.slice(1), 16);
  const part = (shift: number): number =>
    Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * factor)));
  return `#${((part(16) << 16) | (part(8) << 8) | part(0)).toString(16).padStart(6, '0')}`;
};

/** 64 colours, row by row, for the front of the head. */
export function faceGrid(spec: SkinSpec): string[] {
  const grid: string[] = [];
  const top =
    spec.headwear === 'bald'
      ? spec.skin
      : spec.headwear === 'hair' || spec.headwear === 'band'
        ? spec.hair
        : spec.headwearColor;
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      let colour = spec.skin;
      if (y === 0) colour = top;
      else if (y === 1)
        colour =
          spec.headwear === 'band'
            ? spec.headwearColor
            : spec.headwear === 'bald'
              ? spec.skin
              : x === 0 || x === 7 || spec.headwear !== 'hair'
                ? top
                : x % 3 === 0
                  ? spec.skin
                  : top;
      else if (spec.headwear === 'hood' && (x === 0 || x === 7)) colour = spec.headwearColor;
      else if (spec.headwear === 'cap' && y === 2) colour = shade(spec.headwearColor, 0.75);
      else if (spec.headwear === 'hair' && y === 2 && (x === 0 || x === 7)) colour = spec.hair;
      else if (y === 4 && (x === 1 || x === 6)) colour = '#ffffff';
      else if (y === 4 && (x === 2 || x === 5)) colour = spec.eyes;
      else if (y === 5 && (x === 3 || x === 4)) colour = shade(spec.skin, 0.86);
      else if (y === 6 && x >= 2 && x <= 5) colour = shade(spec.skin, 0.7);
      else if (y === 7) colour = shade(spec.skin, 0.92);
      grid.push(colour);
    }
  }
  return grid;
}
