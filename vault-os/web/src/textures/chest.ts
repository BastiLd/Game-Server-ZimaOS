// (Opus 5.6) The chest of the game is no block texture: all faces lie unfolded in one picture,
// entity/chest/normal.png (64 x 64, or a multiple). This cuts out what the replay shows.
//
// Lid (14 x 5 x 14) from row 0, body (14 x 10 x 14) from row 19, lock (2 x 4 x 1) from row 0.
// Since 1.15 (pack_format 5) the faces are stored upside down and the front is the last of the
// four sides; before, they stood upright and the front was the second.
import type { TextureImage } from './store';

export type ChestFace = 'side' | 'top' | 'front';

/** Edge of a chest tile: the chest is 14 wide and high, with one free pixel around it. */
const TILE = 16;

export function chestTile(
  image: TextureImage,
  face: ChestFace,
  upright: boolean,
): { width: number; height: number; data: Uint8Array } | null {
  const k = image.width / 64;
  if (k < 0.25 || image.height !== image.width) return null;
  const from = image.frames[0] as Uint8Array;
  const size = Math.max(TILE, Math.round(TILE * k));
  const data = new Uint8Array(size * size * 4);

  /** Copies the pixel (u, v) of the 64 x 64 plan, given with fractions. */
  const copy = (u: number, v: number, to: number): void => {
    const at = (Math.floor(v * k) * image.width + Math.floor(u * k)) * 4;
    if (!from[at + 3]) return;
    data.set(from.subarray(at, at + 4), to);
  };
  /** Row of a side strip that starts at `top` and is `high`, counted from the top of the chest. */
  const row = (top: number, high: number, y: number): number => (upright ? top + y : top + high - y);

  const side = face === 'front' ? (upright ? 14 : 42) : 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const to = (y * size + x) * 4;
      // The middle of the pixel in chest pixels; the free pixel around repeats the edge.
      const inside = (value: number): number =>
        Math.max(
          0.5 / Math.max(1, k),
          Math.min(14 - 0.5 / Math.max(1, k), ((value + 0.5) * TILE) / size - 1),
        );
      const cx = inside(x);
      const cy = inside(y);
      if (face === 'top') {
        copy((upright ? 14 : 28) + cx, cy, to);
        continue;
      }
      // The lid covers the first row of the body.
      copy(side + cx, cy < 5 ? row(14, 5, cy) : row(33, 10, cy - 4), to);
      if (face === 'front' && cx >= 6 && cx < 8 && cy >= 3 && cy < 7)
        copy((upright ? 1 : 4) + cx - 6, row(1, 4, cy - 3), to);
    }
  }
  return { width: size, height: size, data };
}
