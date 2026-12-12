'use client';

import { memo, useEffect, useRef } from 'react';
import type { Picture } from '@/textures';

/** (Opus 5.5) Draws a pack picture (RGBA) pixel-exact on a canvas, scaled by CSS without smoothing. */
export const TextureCanvas = memo(function TextureCanvas({
  picture,
  size,
  className,
  ...data
}: {
  picture: Picture;
  size: number;
  className?: string;
} & Record<`data-${string}`, string | undefined>) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(picture.width, picture.height);
    image.data.set(picture.data);
    ctx.putImageData(image, 0, 0);
  }, [picture]);
  return (
    <canvas
      ref={ref}
      width={picture.width}
      height={picture.height}
      aria-hidden="true"
      className={className}
      {...data}
      style={{ width: size, height: size, imageRendering: 'pixelated', display: 'block' }}
    />
  );
});
