// (Opus 5.5) Pictures from pack textures for items: a flat item, or a block cube drawn from
// its top and side faces (like the inventory shows blocks). Pure pixel code, so the same
// picture lands on a canvas, in the replay HUD and in the tests.
import { itemSource } from './map';
import type { TextureImage, TextureStore } from './store';
import { composite } from './tiles';

export interface Picture {
  width: number;
  height: number;
  data: Uint8Array;
  /** Pack the picture comes from (the top face for cubes). */
  packId: string;
}

/** Samples a texture with nearest neighbour at (u, v) in [0, 1). */
function sample(image: TextureImage, u: number, v: number): [number, number, number, number] {
  const x = Math.min(image.width - 1, Math.max(0, Math.floor(u * image.width)));
  const y = Math.min(image.height - 1, Math.max(0, Math.floor(v * image.height)));
  const data = image.frames[0] as Uint8Array;
  const i = (y * image.width + x) * 4;
  return [data[i] as number, data[i + 1] as number, data[i + 2] as number, data[i + 3] as number];
}

// Corners of the cube in the unit square: the top face is a rhombus, the sides hang below it.
const TOP: readonly [number, number] = [0.5, 0.04];
const LEFT_TOP: readonly [number, number] = [0.07, 0.28];
const RIGHT_TOP: readonly [number, number] = [0.93, 0.28];
const CENTER: readonly [number, number] = [0.5, 0.52];
const LEFT_BOTTOM: readonly [number, number] = [0.07, 0.74];
const BOTTOM: readonly [number, number] = [0.5, 0.98];

type Face = { o: readonly [number, number]; e1: [number, number]; e2: [number, number]; light: number };
const sub = (a: readonly [number, number], b: readonly [number, number]): [number, number] => [
  a[0] - b[0],
  a[1] - b[1],
];
const FACES: Face[] = [
  { o: TOP, e1: sub(RIGHT_TOP, TOP), e2: sub(LEFT_TOP, TOP), light: 1 },
  { o: LEFT_TOP, e1: sub(CENTER, LEFT_TOP), e2: sub(LEFT_BOTTOM, LEFT_TOP), light: 0.8 },
  { o: CENTER, e1: sub(RIGHT_TOP, CENTER), e2: sub(BOTTOM, CENTER), light: 0.62 },
];

/** An isometric block cube from a top and a side texture (nearest sampling, no smoothing). */
export function renderCube(top: TextureImage, side: TextureImage, packId = top.packId): Picture {
  const size = Math.min(256, Math.max(32, 2 * Math.max(top.width, side.width)));
  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const x = (px + 0.5) / size;
      const y = (py + 0.5) / size;
      for (let f = 0; f < FACES.length; f += 1) {
        const face = FACES[f] as Face;
        const dx = x - face.o[0];
        const dy = y - face.o[1];
        const det = face.e1[0] * face.e2[1] - face.e1[1] * face.e2[0];
        const u = (dx * face.e2[1] - dy * face.e2[0]) / det;
        const v = (face.e1[0] * dy - face.e1[1] * dx) / det;
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        const c = f === 0 ? sample(top, u, v) : sample(side, u, v);
        if (c[3] === 0) continue;
        const i = (py * size + px) * 4;
        data[i] = Math.round(c[0] * face.light);
        data[i + 1] = Math.round(c[1] * face.light);
        data[i + 2] = Math.round(c[2] * face.light);
        data[i + 3] = c[3];
        break;
      }
    }
  }
  return { width: size, height: size, data, packId };
}

const cache = new WeakMap<TextureStore, { version: number; pictures: Map<string, Picture | null> }>();

/** The pack picture of an item id, or null when no active pack has it (placeholder). */
export function itemPicture(store: TextureStore, id: string): Picture | null {
  let entry = cache.get(store);
  if (!entry || entry.version !== store.getVersion()) {
    entry = { version: store.getVersion(), pictures: new Map() };
    cache.set(store, entry);
  }
  if (entry.pictures.has(id)) return entry.pictures.get(id) ?? null;
  const picture = buildPicture(store, id);
  // A picture that is still being decoded is not cached: the next version brings it.
  if (picture || !store.isPending()) entry.pictures.set(id, picture);
  return picture;
}

function buildPicture(store: TextureStore, id: string): Picture | null {
  const source = itemSource(id);
  if (source.kind === 'flat') {
    const image = store.resolveAny(source.keys);
    if (!image) return null;
    const overlay = source.overlay ? store.resolve(source.overlay) : null;
    return {
      width: Math.max(image.width, overlay?.width ?? 0),
      height: Math.max(image.height, overlay?.height ?? 0),
      data: overlay ? composite(image, overlay) : (image.frames[0] as Uint8Array),
      packId: image.packId,
    };
  }
  const side = store.resolveAny(source.side);
  if (!side) return null;
  const top = store.resolveAny(source.top) ?? side;
  return renderCube(top, side);
}
