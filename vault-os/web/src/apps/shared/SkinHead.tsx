import { memo, useMemo } from 'react';
import type { SkinSpec } from '@/data/types';
import { de } from '@/i18n/de';
import { faceGrid } from '@/lib/skin';

/** The face of a player as an 8×8 pixel drawing. */
export const SkinHead = memo(function SkinHead({
  skin,
  name,
  size = 24,
}: {
  skin: SkinSpec;
  name: string;
  size?: number;
}) {
  const grid = useMemo(() => faceGrid(skin), [skin]);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      role="img"
      aria-label={de.data.skinOf(name)}
      style={{ flex: 'none', display: 'block', outline: '1px solid var(--c-border)' }}
    >
      {grid.map((fill, i) => (
        <rect key={i} x={i % 8} y={Math.floor(i / 8)} width={1} height={1} fill={fill} />
      ))}
    </svg>
  );
});
