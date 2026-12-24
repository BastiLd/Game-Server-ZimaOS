// (Opus 5.6) The look per server: own packs first, then the Minecraft version of the server.
// The "Minecraft" files here are built in code and hold plain colours.
import { describe, expect, it } from 'vitest';
import { BLUE, GREEN, RED, makePack, makeZip, solid, type Rgba } from '../../scripts/lib/minipack.mjs';
import { parsePack } from './pack';
import { EMPTY_STATE, memoryPersistence, type StoreState } from './persist';
import type { TextureServer } from './servers';
import { TextureStore } from './store';

const STONE = 'minecraft:block/stone';
const DIRT = 'minecraft:block/dirt';
const GLASS = 'minecraft:block/glass';
const GOLD: Rgba = [240, 200, 40, 255];

const bytes = (b: Buffer): Uint8Array => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
const file = (key: string): string => {
  const [, kind, name] = /^minecraft:(block|item)\/(.+)$/.exec(key) as RegExpExecArray;
  return `assets/minecraft/textures/${kind}/${name}.png`;
};
/** A stand-in for a client file: version.json, a class file and three textures. */
const client = (version: string, color: Rgba, withVersion = true): Uint8Array =>
  bytes(
    makeZip([
      ...(withVersion ? [{ name: 'version.json', data: JSON.stringify({ id: version }) }] : []),
      { name: 'net/minecraft/Main.class', data: 'x' },
      ...[STONE, DIRT, GLASS].map((key) => ({ name: file(key), data: solid(color) })),
    ]),
  );
const server = (id: string, resolved: string | null): TextureServer => ({
  id,
  name: id,
  software: 'Paper',
  version: resolved ?? 'latest',
  resolved,
  source: 'panel',
});

async function twoPacks(store: TextureStore): Promise<void> {
  const one = makePack({ name: 'Eins', textures: { [STONE]: solid(RED) } });
  const two = makePack({ name: 'Zwei', textures: { [STONE]: solid(BLUE), [DIRT]: solid(GREEN) } });
  await store.add(await parsePack(bytes(one), 'Eins.zip'), 'Eins.zip', one.length);
  await store.add(await parsePack(bytes(two), 'Zwei.zip'), 'Zwei.zip', two.length);
}
const addVersion = async (store: TextureStore, version: string, color: Rgba): Promise<string> =>
  store.add(await parsePack(client(version, color), `${version}.jar`), `${version}.jar`, 1);
async function pixels(store: TextureStore): Promise<Array<number[] | null>> {
  await store.settle([STONE, DIRT, GLASS]);
  return [STONE, DIRT, GLASS].map((key) => {
    const image = store.resolve(key);
    return image ? [...(image.frames[0] as Uint8Array).slice(0, 4)] : null;
  });
}

describe('Minecraft files', () => {
  it('are recognised by version.json or by the name of the jar', async () => {
    expect((await parsePack(client('1.21.3', GOLD), 'irgendwas.jar')).minecraft).toBe('1.21.3');
    expect((await parsePack(client('', GOLD, false), '1.13.2.jar')).minecraft).toBe('1.13.2');
    expect((await parsePack(client('24w45a', GOLD), '24w45a.jar')).minecraft).toBeNull();
    const pack = await parsePack(bytes(makePack({ textures: { [STONE]: solid(RED) } })), '1.21.3.zip');
    expect(pack.minecraft).toBeNull();
  });

  it('are kept beside the own packs and never count as one', async () => {
    const store = new TextureStore();
    await twoPacks(store);
    expect(await addVersion(store, '1.21.3', GOLD)).toBe('vanilla-1.21.3');
    expect(store.list().map((p) => p.name)).toEqual(['Eins', 'Zwei']);
    expect(store.bases()).toEqual([{ version: '1.21.3', count: 3, size: 1 }]);
    expect(store.duplicates().map((d) => d.key)).toEqual([STONE]);
  });
});

describe('look per server', () => {
  it('fills gaps in the order pack 1, pack 2, version, placeholder', async () => {
    const store = new TextureStore();
    store.setServers([server('a', '1.21.4')]);
    await twoPacks(store);
    await addVersion(store, '1.21.3', GOLD);
    expect(await pixels(store)).toEqual([[...RED], [...GREEN], null]);
    await store.setLook(['a'], { base: '1.21.3' });
    expect(await pixels(store)).toEqual([[...RED], [...GREEN], [...GOLD]]);
    expect(store.chain('a').map((step) => [step.name, step.fills])).toEqual([
      ['Eins', 1],
      ['Zwei', 1],
      ['Minecraft 1.21.3', 1],
    ]);
  });

  it('takes the version of the server when set to automatic, also after an update', async () => {
    const store = new TextureStore();
    store.setServers([server('a', '1.21.3'), server('b', '1.20.6'), server('c', null)]);
    await store.setLook(['a', 'b', 'c'], { base: 'auto' });
    expect(store.wantedVersions()).toEqual(['1.21.3', '1.20.6']);
    expect(store.baseVersion('c')).toBeNull();
    store.setServers([server('a', '1.21.4'), server('b', '1.20.6')]);
    expect(store.wantedVersions()).toEqual(['1.21.4', '1.20.6']);
  });

  it('lets one server go without the packs once "everywhere" is off', async () => {
    const store = new TextureStore();
    store.setServers([server('a', '1.21.3'), server('b', '1.21.3')]);
    await twoPacks(store);
    await addVersion(store, '1.21.3', GOLD);
    await store.setLook(['a', 'b'], { base: 'auto' });
    await store.setLook(['b'], { packs: false });
    await store.show('b');
    expect(await pixels(store)).toEqual([[...RED], [...GREEN], [...GOLD]]);
    await store.setEverywhere(false);
    expect(await pixels(store)).toEqual([[...GOLD], [...GOLD], [...GOLD]]);
    await store.show('a');
    expect(await pixels(store)).toEqual([[...RED], [...GREEN], [...GOLD]]);
  });

  it('keeps servers and versions when the own packs are removed', async () => {
    const store = new TextureStore();
    store.setServers([server('a', '1.21.3')]);
    await twoPacks(store);
    await addVersion(store, '1.21.3', GOLD);
    await store.setLook(['a'], { base: 'auto' });
    await store.removeAll();
    expect(store.list()).toEqual([]);
    expect(await pixels(store)).toEqual([[...GOLD], [...GOLD], [...GOLD]]);
    await store.removeBase('1.21.3');
    expect(await pixels(store)).toEqual([null, null, null]);
  });

  it('survives a restart and reads a state saved before 1.5.0', async () => {
    const persistence = memoryPersistence();
    const first = new TextureStore(persistence);
    first.setServers([server('a', '1.21.3')]);
    await twoPacks(first);
    await addVersion(first, '1.21.3', GOLD);
    await first.setLook(['a'], { base: 'auto' });
    const again = new TextureStore(persistence);
    again.setServers([server('a', '1.21.3')]);
    await again.load();
    expect(again.list().map((p) => p.name)).toEqual(['Eins', 'Zwei']);
    expect(await pixels(again)).toEqual([[...RED], [...GREEN], [...GOLD]]);

    const old: Partial<StoreState> = { order: [], disabled: [], overrides: {} };
    await persistence.saveState({ ...EMPTY_STATE, ...old });
    const migrated = new TextureStore(persistence);
    await migrated.load();
    expect(migrated.everywhere()).toBe(true);
    expect(migrated.look('a')).toEqual({ packs: true, base: 'none' });
  });
});
