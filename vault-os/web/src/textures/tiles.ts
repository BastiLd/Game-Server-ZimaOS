// (Opus 5.5) Pack textures for the replay atlas (round after stage 10, part B): one RGBA
// picture per atlas tile that an active pack supplies. Tiles without a pack texture keep
// the theme's own placeholder painting (atlas.ts).
import { TILE, type TileName } from '@/replay3d/world/blocks';
import { chestTile } from './chest';
import { TILE_SOURCES } from './map';
import type { TextureImage, TextureStore } from './store';

export interface PackTile {
  width: number;
  height: number;
  data: Uint8Array;
  key: string;
  packId: string;
}
export type PackTiles = Partial<Record<number, PackTile>>;

/** Largest atlas tile: bigger pack textures are sampled down to it. */
export const MAX_TILE = 128;

/** Draws `top` over `base` (alpha blend), at the size of the larger one, nearest sampling. */
export function composite(base: TextureImage, top: TextureImage): Uint8Array {
  const w = Math.max(base.width, top.width);
  const h = Math.max(base.height, top.height);
  const out = new Uint8Array(w * h * 4);
  const a = base.frames[0] as Uint8Array;
  const b = top.frames[0] as Uint8Array;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const ia = (Math.floor((y * base.height) / h) * base.width + Math.floor((x * base.width) / w)) * 4;
      const ib = (Math.floor((y * top.height) / h) * top.width + Math.floor((x * top.width) / w)) * 4;
      const alpha = (b[ib + 3] as number) / 255;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1)
        out[o + c] = Math.round((a[ia + c] as number) * (1 - alpha) + (b[ib + c] as number) * alpha);
      out[o + 3] = Math.max(a[ia + 3] as number, b[ib + 3] as number);
    }
  }
  return out;
}

/** The pack picture of every tile an active pack supplies. */
export function packTiles(store: TextureStore): PackTiles {
  const out: PackTiles = {};
  for (const [name, source] of Object.entries(TILE_SOURCES) as [
    TileName,
    (typeof TILE_SOURCES)[TileName],
  ][]) {
    if (!source) continue;
    const image = store.resolveAny(source.keys);
    if (!image) continue;
    if (source.chest) {
      const face = chestTile(image, source.chest, store.hasUprightChest(image.packId));
      if (face) out[TILE[name]] = { ...face, key: image.key, packId: image.packId };
      continue;
    }
    // Up to four evenly spread frames for the four lava tiles; otherwise the first for all.
    const frame = Math.floor(((source.frame ?? 0) * image.frames.length) / 4);
    const overlay = source.overlay ? store.resolve(source.overlay) : null;
    if (overlay) {
      const data = composite(image, overlay);
      out[TILE[name]] = {
        width: Math.max(image.width, overlay.width),
        height: Math.max(image.height, overlay.height),
        data,
        key: image.key,
        packId: image.packId,
      };
    } else {
      out[TILE[name]] = {
        width: image.width,
        height: image.height,
        data: image.frames[frame] ?? (image.frames[0] as Uint8Array),
        key: image.key,
        packId: image.packId,
      };
    }
  }
  return out;
}

/** Tile size of the atlas: the largest pack resolution in use, 16 to 128 px. */
export function tileSize(tiles: PackTiles): number {
  let size = 16;
  for (const tile of Object.values(tiles)) if (tile) size = Math.max(size, tile.width, tile.height);
  return Math.min(MAX_TILE, size);
}
