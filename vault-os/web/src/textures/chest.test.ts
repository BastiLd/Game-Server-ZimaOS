// (Opus 5.6) Unit tests of the pictures made of parts: which piece of the unfolded chest lands
// on which face (layout since 1.15 and before), and the leather boots with their overlay. The pictures are built here in code.
import { describe, expect, it } from 'vitest';
import { makePack, makePng, solid, type Rgba } from '../../scripts/lib/minipack.mjs';
import { TILE } from '@/replay3d/world/blocks';
import { chestTile, type ChestFace } from './chest';
import { itemPicture } from './draw';
import { parsePack } from './pack';
import { TextureStore, type TextureImage } from './store';
import { CHEST_KEY } from './map';
import { packTiles } from './tiles';

/** Every pixel carries its own place in the 64 x 64 plan. */
const plan = (scale: number): TextureImage => {
  const edge = 64 * scale;
  const data = new Uint8Array(edge * edge * 4);
  for (let y = 0; y < edge; y += 1)
    for (let x = 0; x < edge; x += 1)
      data.set([Math.floor(x / scale), Math.floor(y / scale), 0, 255], (y * edge + x) * 4);
  return {
    key: CHEST_KEY,
    packId: 'p',
    width: edge,
    height: edge,
    frames: [data],
  } as unknown as TextureImage;
};
/** The place in the plan that the chest pixel (x, y) of a face comes from. */
const from = (face: ChestFace, upright: boolean, x: number, y: number, scale = 1): number[] => {
  const tile = chestTile(plan(scale), face, upright);
  if (!tile) throw new Error('no tile');
  const at = ((y + 1) * scale * tile.width + (x + 1) * scale) * 4;
  return [...tile.data.subarray(at, at + 2)];
};

describe('chest picture', () => {
  it('reads the layout since 1.15 upside down, with the front as the last side', () => {
    expect(from('top', false, 0, 0)).toEqual([28, 0]);
    expect(from('side', false, 0, 0)).toEqual([0, 18]);
    expect(from('side', false, 13, 4)).toEqual([13, 14]);
    // The first row of the body is hidden under the lid.
    expect(from('side', false, 0, 5)).toEqual([0, 41]);
    expect(from('front', false, 0, 13)).toEqual([42, 33]);
    expect(from('front', false, 6, 3)).toEqual([4, 4]);
    expect(from('front', false, 7, 6)).toEqual([5, 1]);
  });

  it('reads the layout before 1.15 upright, with the front as the second side', () => {
    expect(from('top', true, 0, 0)).toEqual([14, 0]);
    expect(from('side', true, 0, 0)).toEqual([0, 14]);
    expect(from('front', true, 0, 5)).toEqual([14, 34]);
    expect(from('front', true, 13, 13)).toEqual([27, 42]);
    expect(from('front', true, 6, 3)).toEqual([1, 1]);
  });

  it('keeps finer pictures sharp and repeats the edge in the free pixel', () => {
    const tile = chestTile(plan(4), 'front', false);
    expect(tile?.width).toBe(64);
    expect(from('front', false, 6, 3, 4)).toEqual([4, 4]);
    expect([...(tile?.data.subarray(0, 2) ?? [])]).toEqual([42, 18]);
    expect(chestTile({ ...plan(1), height: 32 }, 'top', false)).toBeNull();
  });
});

describe('pictures from a pack', () => {
  const add = async (store: TextureStore, name: string, format: number, chest: Rgba): Promise<string> => {
    // The lid of the old layout lies at x = 14, the one of the new layout at x = 28.
    const pixel = (x: number): Rgba => (x < 28 ? chest : [1, 2, 3, 255]);
    const zip = makePack({
      name,
      format,
      textures: {
        [CHEST_KEY]: makePng({ width: 64, height: 64, pixel }),
        'minecraft:entity/pig/pig': solid(chest),
      },
    });
    const bytes = new Uint8Array(zip.buffer, zip.byteOffset, zip.byteLength);
    const pack = await parsePack(bytes, `${name}.zip`);
    expect(pack.textures.map((t) => t.key)).toEqual([CHEST_KEY]);
    return store.add(pack, `${name}.zip`, zip.length);
  };

  it('puts the seams over the dyed leather boots', async () => {
    const store = new TextureStore();
    const zip = makePack({
      textures: {
        'minecraft:item/leather_boots': solid([255, 255, 255, 255]),
        'minecraft:item/leather_boots_overlay': makePng({
          width: 16,
          height: 16,
          pixel: (x) => (x < 8 ? [10, 20, 30, 255] : [0, 0, 0, 0]),
        }),
      },
    });
    await store.add(await parsePack(new Uint8Array(zip), 'boots.zip'), 'boots.zip', zip.length);
    await store.settle(['minecraft:item/leather_boots', 'minecraft:item/leather_boots_overlay']);
    const { data } = itemPicture(store, 'leather_boots') ?? { data: new Uint8Array(64) };
    expect([...data.subarray(0, 4)]).toEqual([10, 20, 30, 255]);
    expect([...data.subarray(36, 40)]).toEqual([0xa0, 0x65, 0x40, 255]);
  });

  it('chooses the layout by the pack format', async () => {
    for (const [format, top] of [
      [4, [200, 10, 10]],
      [34, [1, 2, 3]],
    ] as const) {
      const store = new TextureStore();
      await add(store, `f${format}`, format, [200, 10, 10, 255]);
      await store.settle([CHEST_KEY]);
      expect([...(packTiles(store)[TILE.chestTop]?.data.subarray(0, 3) ?? [])]).toEqual([...top]);
    }
  });
});
