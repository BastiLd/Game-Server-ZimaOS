'use client';

import { memo, useEffect, useRef } from 'react';
import { itemIcon } from '@/lib/itemIcons';

/** Draws the 16×16 icon of an item on a canvas (PLAN 9.17). */
export const ItemIcon = memo(function ItemIcon({ id, size = 32 }: { id: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 16, 16);
    itemIcon(id).forEach((row, y) =>
      row.forEach((color, x) => {
        if (!color) return;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }),
    );
  }, [id]);
  return (
    <canvas
      ref={ref}
      width={16}
      height={16}
      aria-hidden="true"
      data-item-icon={id}
      style={{ width: size, height: size, imageRendering: 'pixelated', display: 'block' }}
    />
  );
});
