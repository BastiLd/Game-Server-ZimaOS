'use client';

import { memo, useEffect, useRef } from 'react';
import { itemIcon } from '@/lib/itemIcons';
import { useItemPicture } from '@/textures';
import { TextureCanvas } from './TextureCanvas';

/** The own 16×16 placeholder icon of an item (PLAN 9.17). */
const PlaceholderIcon = memo(function PlaceholderIcon({ id, size }: { id: string; size: number }) {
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
      data-texture="placeholder"
      style={{ width: size, height: size, imageRendering: 'pixelated', display: 'block' }}
    />
  );
});

/**
 * Draws the icon of an item (PLAN 9.17). (Opus 5.5) Round after stage 10, part B: the picture
 * comes from an active resource pack when one has it, otherwise the own placeholder.
 */
export const ItemIcon = memo(function ItemIcon({ id, size = 32 }: { id: string; size?: number }) {
  const picture = useItemPicture(id);
  if (picture) return <TextureCanvas picture={picture} size={size} data-item-icon={id} data-texture="pack" />;
  return <PlaceholderIcon id={id} size={size} />;
});
