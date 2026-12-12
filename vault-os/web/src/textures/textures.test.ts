// (Opus 5.5) Unit tests of the resource pack code (round after stage 10, part B). Every pack
// is built here in code (scripts/lib/minipack.mjs); no game textures are involved.
import { describe, expect, it } from 'vitest';
import { BLUE, GREEN, RED, makePack, makePng, makeZip, solid } from '../../scripts/lib/minipack.mjs';
import { itemPicture, renderCube } from './draw';
import {
  animationOf,
  LIMITS,
  PackError,
  parsePack,
  spreadFrames,
  type Limits,
  type ParsedPack,
} from './pack';
import { decodePng } from './png';
import { TextureStore } from './store';
import { listEntries, readEntry, ZipError } from './zip';

const bytes = (b: Buffer): Uint8Array => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
const parse = (b: Buffer, name = 'test.zip', limits: Limits = LIMITS): Promise<ParsedPack> =>
  parsePack(bytes(b), name, undefined, limits);
async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'ok';
  } catch (error) {
    return error instanceof PackError || error instanceof ZipError ? error.code : String(error);
  }
}
const STONE = 'minecraft:block/stone';
const PICK = 'minecraft:item/diamond_pickaxe';
const DIRT = 'minecraft:block/dirt';

describe('zip reader', () => {
  it('reads stored and deflated entries', async () => {
    const zip = bytes(
      makeZip([
        { name: 'a.txt', data: 'stored text', method: 'store' },
        { name: 'b.txt', data: 'deflated text '.repeat(50), method: 'deflate' },
      ]),
    );
    const entries = listEntries(zip);
    expect(entries.map((e) => [e.name, e.method])).toEqual([
      ['a.txt', 0],
      ['b.txt', 8],
    ]);
    const budget = { remaining: 1e6 };
    const text = new TextDecoder();
    expect(text.decode(await readEntry(zip, entries[0]!, budget))).toBe('stored text');
    expect(text.decode(await readEntry(zip, entries[1]!, budget))).toBe('deflated text '.repeat(50));
  });

  it('rejects broken, encrypted and oversized archives', async () => {
    expect(await code(parse(Buffer.from('not a zip at all, just text')))).toBe('not-zip');
    const pack = makePack({ textures: { [STONE]: solid(RED) } });
    const cut = pack.subarray(0, pack.length - 30);
    expect(await code(parse(Buffer.from(cut)))).toBe('not-zip');
    // A flipped byte inside the deflated data: CRC or inflate fails.
    const broken = Buffer.from(pack);
    const at = broken.indexOf(Buffer.from('assets/minecraft/textures/block/stone.png')) + 45;
    broken[at] = (broken[at] ?? 0) ^ 0xff;
    expect(await code(parse(broken))).toBe('corrupt');
    const encrypted = makeZip([
      { name: 'pack.mcmeta', data: '{}' },
      { name: 'assets/minecraft/textures/block/stone.png', data: solid(RED), encrypted: true },
    ]);
    expect(await code(parse(encrypted))).toBe('encrypted');
  });

  it('stops at the size and file limits', async () => {
    const noise = (x: number, y: number) =>
      [(x * 97 + y * 31) & 255, (x * y) & 255, (x ^ y) & 255, 255] as const;
    const big = makePack({ textures: { [STONE]: makePng({ width: 64, height: 64, pixel: noise }) } });
    expect(await code(parse(big, 'big.zip', { ...LIMITS, bytes: 1000 }))).toBe('too-large');
    // A lying size header: the real output is counted while unpacking.
    const liar = makeZip([
      { name: 'assets/minecraft/textures/block/stone.png', data: Buffer.alloc(200_000), declaredSize: 10 },
    ]);
    expect(await code(parse(liar, 'liar.zip', { ...LIMITS, bytes: 1000 }))).toMatch(/too-large|corrupt/);
    const many = makePack({
      extra: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}.txt`, 'x'])),
    });
    expect(await code(parse(many, 'many.zip', { ...LIMITS, files: 20 }))).toBe('too-many-files');
    const wide = makePack({ textures: { [STONE]: makePng({ width: 64, height: 8, color: RED }) } });
    const result = await parse(wide, 'wide.zip', { ...LIMITS, side: 32 });
    expect(result.textures).toHaveLength(0);
    expect(result.skipped).toEqual([{ key: STONE, reason: 'too-large' }]);
  });
});

describe('png decoder', () => {
  const pattern = (x: number, y: number) =>
    [(x * 37) & 255, (y * 59) & 255, ((x + y) * 13) & 255, 255] as const;
  it('decodes RGBA, RGB, grey, palette and interlaced images exactly', async () => {
    for (const spec of [{ type: 6 as const }, { type: 2 as const }, { type: 6 as const, interlace: true }]) {
      const image = await decodePng(bytes(makePng({ width: 13, height: 9, pixel: pattern, ...spec })));
      expect(image.width).toBe(13);
      expect([...image.data.subarray((4 * 13 + 7) * 4, (4 * 13 + 7) * 4 + 4)]).toEqual([...pattern(7, 4)]);
    }
    const grey = await decodePng(bytes(makePng({ width: 4, height: 4, color: [90, 90, 90, 255], type: 0 })));
    expect([...grey.data.subarray(0, 4)]).toEqual([90, 90, 90, 255]);
    const four = (x: number, y: number) =>
      (x + y) % 3 === 0 ? RED : (x + y) % 3 === 1 ? BLUE : ([0, 0, 0, 0] as const);
    const palette = await decodePng(bytes(makePng({ width: 5, height: 3, pixel: four, type: 3, depth: 4 })));
    expect([...palette.data.subarray(0, 4)]).toEqual([...RED]);
    expect([...palette.data.subarray(4, 8)]).toEqual([...BLUE]);
    expect([...palette.data.subarray(8, 12)]).toEqual([0, 0, 0, 0]);
  });
});

describe('pack reader', () => {
  it('builds keys from namespace, kind and path in lower case', async () => {
    const pack = await parse(
      makePack({
        name: 'Rot',
        textures: {
          [STONE]: solid(RED),
          'minecraft:item/Diamond_Pickaxe': solid(RED),
          'mymod:block/sub/Fancy': solid(BLUE),
        },
        extra: { 'assets/minecraft/sounds/x.ogg': 'noise', 'assets/minecraft/models/block/stone.json': '{}' },
      }),
    );
    expect(pack.textures.map((t) => t.key).sort()).toEqual([STONE, PICK, 'mymod:block/sub/fancy']);
    expect(pack.packFormat).toBe(15);
    expect(pack.description).toBe('Rot');
  });

  it('reads stored packs and packs one folder deeper', async () => {
    const nested = await parse(
      makePack({ root: 'MeinPaket/', method: 'store', textures: { [STONE]: solid(RED) } }),
    );
    expect(nested.textures.map((t) => t.key)).toEqual([STONE]);
  });

  it('turns away packs before 1.13 and archives that are no pack', async () => {
    const old = makeZip([
      { name: 'pack.mcmeta', data: '{"pack":{"pack_format":3,"description":"alt"}}' },
      { name: 'assets/minecraft/textures/blocks/stone.png', data: solid(RED) },
      { name: 'assets/minecraft/textures/items/diamond_pickaxe.png', data: solid(RED) },
    ]);
    expect(await code(parse(old))).toBe('pre-1.13');
    expect(await code(parse(makeZip([{ name: 'readme.txt', data: 'hi' }])))).toBe('not-a-pack');
    expect(await code(parse(makePack({ extra: { 'assets/minecraft/lang/de.json': '{}' } })))).toBe(
      'no-textures',
    );
  });

  it('keeps the first frame of an animated strip and up to four spread frames', async () => {
    const strip = makePng({
      width: 16,
      height: 16 * 8,
      pixel: (_x, y) => [Math.floor(y / 16) * 30, 0, 0, 255],
    });
    const pack = await parse(
      makePack({
        textures: { 'minecraft:block/lava_still': strip },
        extra: { 'assets/minecraft/textures/block/lava_still.png.mcmeta': '{"animation":{"frametime":2}}' },
      }),
    );
    const lava = pack.textures[0]!;
    expect([lava.frameWidth, lava.frameHeight, lava.animated]).toEqual([16, 16, true]);
    expect(lava.frames).toEqual([0, 2, 4, 6]);
    expect(spreadFrames([5, 1])).toEqual([5, 1]);
    expect(animationOf({ animation: { frames: [3, { index: 1, time: 4 }] } }, 16, 64)?.sequence).toEqual([
      3, 1,
    ]);
    const store = new TextureStore();
    await store.add(pack, 'lava.zip', 1);
    await store.settle(['minecraft:block/lava_still']);
    const image = store.resolve('minecraft:block/lava_still')!;
    expect(image.frames.map((f) => f[0])).toEqual([0, 60, 120, 180]);
  });
});

async function twoPacks() {
  const store = new TextureStore();
  const one = await parse(
    makePack({ name: 'Rot', textures: { [STONE]: solid(RED), [PICK]: solid(RED) } }),
    'rot.zip',
  );
  const two = await parse(
    makePack({
      name: 'Blau',
      textures: { [STONE]: solid(BLUE), [PICK]: solid(RED, 32), [DIRT]: solid(GREEN) },
    }),
    'blau.zip',
  );
  const a = await store.add(one, 'rot.zip', 1);
  const b = await store.add(two, 'blau.zip', 1);
  await store.settle([STONE, PICK, DIRT]);
  return { store, a, b };
}
const firstPixel = (store: TextureStore, key: string): number[] => [
  ...(store.resolve(key)?.frames[0]?.subarray(0, 4) ?? []),
];

describe('texture store', () => {
  it('takes only new keys from the second pack', async () => {
    const { store, a, b } = await twoPacks();
    expect(store.winner(STONE)).toBe(a);
    expect(store.winner(PICK)).toBe(a);
    expect(store.winner(DIRT)).toBe(b);
    expect(firstPixel(store, STONE)).toEqual([...RED]);
    expect(firstPixel(store, DIRT)).toEqual([...GREEN]);
  });

  it('counts total, new, duplicate, pixel-equal and other size per pack', async () => {
    const { store } = await twoPacks();
    const [one, two] = store.report();
    expect(one).toMatchObject({ rank: 1, total: 2, added: 2, duplicates: 0 });
    // Stone is blue (different pixels), the pickaxe is red but 32 px (other size).
    expect(two).toMatchObject({ rank: 2, total: 3, added: 1, duplicates: 2, identical: 0, otherSize: 1 });
    const same = new TextureStore();
    await same.add(await parse(makePack({ textures: { [STONE]: solid(RED) } })), 'a.zip', 1);
    // Same pixels, other file bytes (palette PNG instead of RGBA).
    await same.add(
      await parse(
        makePack({ textures: { [STONE]: makePng({ width: 16, height: 16, color: RED, type: 3 }) } }),
      ),
      'b.zip',
      1,
    );
    expect(same.report()[1]).toMatchObject({ duplicates: 1, identical: 1, otherSize: 0 });
  });

  it('changes the winner when the order is swapped or a pack is switched off', async () => {
    const { store, a, b } = await twoPacks();
    let calls = 0;
    store.subscribe(() => (calls += 1));
    await store.move(b, -1);
    await store.settle([STONE]);
    expect(store.winner(STONE)).toBe(b);
    expect(firstPixel(store, STONE)).toEqual([...BLUE]);
    expect(calls).toBeGreaterThan(0);
    await store.setEnabled(b, false);
    expect(store.winner(STONE)).toBe(a);
    expect(store.winner(DIRT)).toBeNull();
    await store.setEnabled(b, true);
    await store.remove(b);
    expect(store.winner(DIRT)).toBeNull();
    await store.removeAll();
    expect(store.winner(STONE)).toBeNull();
    expect(store.report()).toEqual([]);
  });

  it('takes another version of one key on request', async () => {
    const { store, a, b } = await twoPacks();
    await store.setOverride(STONE, b);
    await store.settle([STONE]);
    expect(store.winner(STONE)).toBe(b);
    expect(store.winner(PICK)).toBe(a);
    expect(store.report()[1]?.overrides).toBe(1);
    expect(store.duplicates().find((d) => d.key === STONE)?.winner).toBe(b);
    await store.setOverride(STONE, null);
    expect(store.winner(STONE)).toBe(a);
  });

  it('tints grass, leaves and water and scales mixed resolutions with nearest', async () => {
    const store = new TextureStore();
    const grey = [200, 200, 200, 255] as const;
    await store.add(
      await parse(
        makePack({
          textures: {
            'minecraft:block/grass_block_top': solid(grey),
            'minecraft:block/oak_log': solid(RED, 128),
            'minecraft:block/oak_log_top': solid(BLUE, 16),
          },
        }),
      ),
      'p.zip',
      1,
    );
    await store.settle([
      'minecraft:block/grass_block_top',
      'minecraft:block/oak_log',
      'minecraft:block/oak_log_top',
    ]);
    // #91BD59 times 200/255.
    expect(firstPixel(store, 'minecraft:block/grass_block_top')).toEqual([114, 148, 70, 255]);
    const cube = itemPicture(store, 'oak_log')!;
    expect(cube.width).toBe(256);
    const centre = (x: number, y: number) => [
      ...cube.data.subarray((y * cube.width + x) * 4, (y * cube.width + x) * 4 + 4),
    ];
    expect(centre(128, 40)).toEqual([...BLUE]);
    expect(centre(60, 150)[0]).toBe(Math.round(RED[0] * 0.8));
    expect(
      renderCube(store.resolve('minecraft:block/oak_log_top')!, store.resolve('minecraft:block/oak_log_top')!)
        .width,
    ).toBe(32);
  });
});

describe('replay atlas with pack tiles', () => {
  it('grows to the largest resolution and enlarges smaller tiles with nearest', async () => {
    const { paintAtlas } = await import('@/replay3d/world/atlas');
    const { packTiles, tileSize } = await import('./tiles');
    const store = new TextureStore();
    const checker = makePng({ width: 16, height: 16, pixel: (x, y) => ((x + y) % 2 ? RED : BLUE) });
    await store.add(
      await parse(
        makePack({
          textures: {
            [STONE]: checker,
            [DIRT]: solid(GREEN, 128),
            'minecraft:block/oak_planks': solid(RED, 256),
            'minecraft:block/grass_block_side': solid([120, 80, 40, 255]),
            'minecraft:block/grass_block_side_overlay': makePng({
              width: 16,
              height: 16,
              pixel: (_x, y) => (y < 4 ? [200, 200, 200, 255] : [0, 0, 0, 0]),
            }),
          },
        }),
      ),
      'mixed.zip',
      1,
    );
    await store.settle([
      STONE,
      DIRT,
      'minecraft:block/oak_planks',
      'minecraft:block/grass_block_side',
      'minecraft:block/grass_block_side_overlay',
    ]);
    const tiles = packTiles(store);
    expect(tileSize(tiles)).toBe(128);
    const atlas = paintAtlas('realistic', 88492, tiles);
    expect([atlas.size, atlas.tile]).toEqual([2560, 128]);
    const at = (tile: number, x: number, y: number) => {
      const cell = atlas.size / 16;
      const i = ((Math.floor(tile / 16) * cell + 16 + y) * atlas.size + (tile % 16) * cell + 16 + x) * 4;
      return [...atlas.data.subarray(i, i + 4)];
    };
    // Stone (tile 3): every source pixel became an 8 × 8 block, no blending between them.
    expect(at(3, 0, 0)).toEqual([...BLUE]);
    expect(at(3, 7, 7)).toEqual([...BLUE]);
    expect(at(3, 8, 0)).toEqual([...RED]);
    expect(at(2, 64, 64)).toEqual([...GREEN]);
    // 256 px planks are sampled down to the 128 px tile.
    expect(at(6, 5, 5)).toEqual([...RED]);
    // Grass side: the tinted overlay (#91BD59 × 200/255) lies over the top rows only.
    expect(at(1, 10, 2)).toEqual([114, 148, 70, 255]);
    expect(at(1, 10, 100)).toEqual([120, 80, 40, 255]);
    // Without packs the atlas keeps its 320 px and the theme placeholders.
    expect(paintAtlas('pixel', 88492, {}).size).toBe(320);
  });
});
