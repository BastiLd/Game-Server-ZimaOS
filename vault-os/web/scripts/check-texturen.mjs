#!/usr/bin/env node
// (Opus 5.5) Round after stage 10, part B: resource packs. Opens TEXTUREN.exe, loads two packs
// built here in code (pack 1 "Rot": stone and diamond pickaxe red; pack 2 "Blau": the same
// keys blue plus dirt green) through the file dialog and proves by pixels that
//  (a) the DNA search shows the pickaxe red,
//  (b) in the replay stone is red and dirt green (dirt only from pack 2),
//  (c) the inventory icon of the pickaxe is red,
//  (d) swapping the order makes blue the winner,
//  (f) the packs survive a reload (IndexedDB),
//  (e) removing the packs brings the placeholders back,
//  (g) (Opus 5.6) per server: "automatic" fetches the version of the server from the panel,
//      a fixed version (1.21.3) fetches that one, both only fill what the packs lack, one server
//      can go without the packs, a client .jar can be loaded by hand, and errors are said,
// in all three themes, without console errors. A 128 px pack keeps the replay within its
// budget (150,000 triangles, 250 draw calls) and the archive within 120 draw calls.
// Needs the dev server on http://localhost:3000 (or --base); the hooks exist only there.
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { argOf, launchBrowser } from './lib/browser.mjs';
import { counts } from './lib/console.mjs';
import { BLUE, GREEN, RED, makePack, makeZip, solid } from './lib/minipack.mjs';

const base = argOf('--base') ?? 'http://localhost:3000';
const THEMES = (argOf('--themes') ?? 'realistic,watercolor,pixel').split(',').filter(Boolean);
const STONE = 'minecraft:block/stone';
const PICK = 'minecraft:item/diamond_pickaxe';
const DIRT = 'minecraft:block/dirt';
const TILE = { dirt: 2, stone: 3, grassTop: 0 };
const KEYS = [STONE, PICK, DIRT];

const dir = await mkdtemp(path.join(tmpdir(), 'vault-texturen-'));
const files = {
  rot: path.join(dir, 'Rot.zip'),
  blau: path.join(dir, 'Blau.zip'),
  gross: path.join(dir, 'Gross.zip'),
};
await writeFile(files.rot, makePack({ name: 'Rot', textures: { [STONE]: solid(RED), [PICK]: solid(RED) } }));
await writeFile(
  files.blau,
  makePack({ name: 'Blau', textures: { [STONE]: solid(BLUE), [PICK]: solid(BLUE), [DIRT]: solid(GREEN) } }),
);
const tiles128 = Object.fromEntries(
  [
    'stone',
    'dirt',
    'grass_block_top',
    'grass_block_side',
    'oak_planks',
    'oak_log',
    'oak_leaves',
    'lava_still',
  ].map((name, i) => [`minecraft:block/${name}`, solid([40 + i * 25, 90, 200 - i * 20, 255], 128)]),
);
// (Opus 5.6) Stand-ins for Minecraft files, one colour per version, and a stand-in for the panel.
const GLASS = 'minecraft:block/glass';
const VERSION_COLOR = {
  '1.21.4': [230, 180, 40, 255],
  '1.21.3': [40, 200, 200, 255],
  '1.20.6': [150, 90, 200, 255],
};
const minecraft = (version) =>
  makeZip([
    { name: 'version.json', data: JSON.stringify({ id: version }) },
    { name: 'pack.mcmeta', data: '{"pack":{"pack_format":42,"description":""}}' },
    ...['block/stone', 'block/dirt', 'block/glass', 'item/diamond_pickaxe'].map((name) => ({
      name: `assets/minecraft/textures/${name}.png`,
      data: solid(VERSION_COLOR[version]),
    })),
  ]);
files.jar = path.join(dir, '1.20.6.jar');
await writeFile(files.jar, minecraft('1.20.6'));
const PANEL = 'http://panel.test';
const OVERVIEW = {
  source: 'mojang',
  latest: '1.21.4',
  versions: ['1.21.4', '1.21.3', '1.20.6'],
  cached: [],
  servers: [
    { id: 'survival', name: 'Survival', software: 'Paper', version: 'latest', resolved: '1.21.4' },
    { id: 'modded', name: 'Modded', software: 'Fabric', version: '1.21.3', resolved: '1.21.3' },
  ],
};
await writeFile(files.gross, makePack({ name: 'Gross', textures: tiles128 }));

const browser = await launchBrowser();
const problems = [];
const near = (a, b, tolerance = 8) => a && b && [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) <= tolerance);
const show = (c) => (c ? `rgb(${c.slice(0, 3).join(',')})` : 'nothing');

for (const theme of THEMES) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const fail = (message) => problems.push(`[${theme}] ${message}`);
  const expect = (condition, message) => {
    if (!condition) fail(message);
  };
  page.on('console', (msg) => {
    // The step (g) lets the panel fail once on purpose; the browser logs that answer.
    if (msg.text().includes('502') && msg.location().url.startsWith(PANEL)) return;
    if (counts(msg)) fail(`console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => fail(`page error: ${err.message}`));

  const open = async (app, extra = '') => {
    await page.goto(`${base}/?start=desktop&open=${app}${extra}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`[data-window="${app}"] [data-app-ready]`, { state: 'attached' });
  };
  const settle = () => page.evaluate((keys) => window.__textures.settle(keys), KEYS);
  /**
   * Centre pixel of a canvas (its own pixels, not the screen). Read through a 1 × 1 copy, so
   * the page's canvases are never read back more than once (Chrome warns about that).
   */
  const canvasPixel = (selector) =>
    page.evaluate((sel) => {
      const canvas = document.querySelector(sel);
      if (!canvas) return null;
      const x = Math.floor(canvas.width * 0.5);
      const y = Math.floor(canvas.height * 0.5);
      const copy = document.createElement('canvas');
      copy.width = 1;
      copy.height = 1;
      const ctx = copy.getContext('2d');
      ctx.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    }, selector);
  /** Pixel of the replay atlas in the middle of a tile (the canvas the 3D view uploads). */
  const atlasPixel = (tile) =>
    page.evaluate(
      ({ tile: n, theme: t }) => {
        const canvas = window.__replayAtlas?.(t);
        if (!canvas) return null;
        const cell = canvas.width / 16;
        const x = Math.floor((n % 16) * cell + cell / 2);
        const y = Math.floor(Math.floor(n / 16) * cell + cell / 2);
        const copy = document.createElement('canvas');
        copy.width = 1;
        copy.height = 1;
        const ctx = copy.getContext('2d');
        ctx.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      },
      { tile, theme },
    );

  const dnaPicture = async () => {
    await open('dna');
    const dna = '[data-window="dna"]';
    await page.locator(`${dna} [data-hit]`, { hasText: 'Diamantspitzhacke' }).first().click();
    await page.waitForSelector(`${dna} [data-item-card] [data-item-picture="diamond_pickaxe"]`);
    await settle();
    return {
      source: await page.getAttribute(`${dna} [data-item-picture]`, 'data-texture'),
      pixel: await canvasPixel(`${dna} [data-item-picture] canvas`),
    };
  };
  const inventoryIcon = async () => {
    await open('inventory');
    const sel = '[data-window="inventory"] canvas[data-item-icon="diamond_pickaxe"]';
    await page.waitForSelector(sel);
    await settle();
    return { source: await page.getAttribute(sel, 'data-texture'), pixel: await canvasPixel(sel) };
  };
  const replayTiles = async () => {
    await open('replay', '&debug=1&quality=hoch');
    await page.waitForFunction(() => Boolean(window.__replayAtlas), null, { timeout: 120000 });
    await settle();
    await page.waitForTimeout(300);
    return {
      stone: await atlasPixel(TILE.stone),
      dirt: await atlasPixel(TILE.dirt),
      grass: await atlasPixel(TILE.grassTop),
      info: await page.evaluate(() => window.__gfx?.info().replay ?? null),
    };
  };
  const packRows = () =>
    page.$$eval('[data-window="textures"] [data-pack]', (rows) =>
      rows.map((row) => ({
        name: row.getAttribute('data-pack'),
        counts: Object.fromEntries(
          [...row.querySelectorAll('[data-count]')].map((c) => [
            c.getAttribute('data-count'),
            c.textContent.trim(),
          ]),
        ),
      })),
    );

  let step = 'start';
  try {
    // Placeholders before any pack.
    const before = await replayTiles();
    expect(
      before.stone && !near(before.stone, RED, 40),
      `replay stone without a pack is ${show(before.stone)}`,
    );

    step = 'load';
    // ---- load both packs through the file dialog -------------------------------------------
    await open('textures');
    const notice = await page.textContent('[data-textures="notice"]');
    expect(
      notice?.trim() === 'Nutze nur Pakete, die du verwenden darfst. Die Dateien bleiben in deinem Browser.',
      `notice is "${notice}"`,
    );
    await page.setInputFiles('[data-window="textures"] [data-textures="input"]', [files.rot, files.blau]);
    await page.waitForSelector('[data-window="textures"] [data-pack-rank="2"]');
    await page.waitForSelector('[data-textures="reading"]', { state: 'detached' });
    // The packs are read in the Web Worker, not in the main-thread fallback.
    const reader = await page.getAttribute(
      '[data-window="textures"] [data-textures-root]',
      'data-textures-reader',
    );
    expect(reader === 'worker', `packs were read on ${reader}, not in the worker`);
    const rows = await packRows();
    expect(rows.map((r) => r.name).join(',') === 'Rot,Blau', `pack order is ${rows.map((r) => r.name)}`);
    const blau = rows.find((r) => r.name === 'Blau')?.counts ?? {};
    expect(
      blau.total === '3' && blau.added === '1' && blau.duplicates === '2' && blau.identical === '0',
      `report of pack 2: ${JSON.stringify(blau)}`,
    );
    step = 'keyboard';
    // Keyboard: the order buttons are reachable and work with Enter.
    await page.focus('[data-pack-up="Blau"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-pack="Blau"][data-pack-rank="1"]');
    await page.focus('[data-pack-down="Blau"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-pack="Rot"][data-pack-rank="1"]');

    step = 'a b c';
    // (a) DNA search, (c) inventory, (b) replay with pack 1 first.
    const dna = await dnaPicture();
    expect(
      dna.source === 'pack' && near(dna.pixel, RED),
      `(a) DNA pickaxe is ${show(dna.pixel)} (${dna.source})`,
    );
    const inv = await inventoryIcon();
    expect(
      inv.source === 'pack' && near(inv.pixel, RED),
      `(c) inventory pickaxe is ${show(inv.pixel)} (${inv.source})`,
    );
    const red = await replayTiles();
    expect(near(red.stone, RED), `(b) replay stone is ${show(red.stone)}, expected red`);
    expect(near(red.dirt, GREEN), `(b) replay dirt is ${show(red.dirt)}, expected green from pack 2`);
    expect(
      near(red.grass, before.grass, 0),
      `(b) grass top changed without a pack texture: ${show(red.grass)}`,
    );

    step = 'd f';
    // (d) swap the order: blue wins; (f) it survives a reload.
    await open('textures');
    await page.click('[data-pack-up="Blau"]');
    await page.waitForSelector('[data-pack="Blau"][data-pack-rank="1"]');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-window="textures"] [data-pack="Blau"][data-pack-rank="1"]');
    expect((await packRows()).length === 2, '(f) the packs are gone after a reload');
    const blue = await replayTiles();
    expect(near(blue.stone, BLUE), `(d) replay stone after the swap is ${show(blue.stone)}, expected blue`);
    expect(near(blue.dirt, GREEN), `(d) replay dirt after the swap is ${show(blue.dirt)}`);
    const dnaBlue = await dnaPicture();
    expect(near(dnaBlue.pixel, BLUE), `(d) DNA pickaxe after the swap is ${show(dnaBlue.pixel)}`);
    const invBlue = await inventoryIcon();
    expect(near(invBlue.pixel, BLUE), `(d) inventory pickaxe after the swap is ${show(invBlue.pixel)}`);

    step = 'g';
    // ---- (g) the look per server, with a stand-in for the panel ---------------------------
    const asked = [];
    let mojangDown = false;
    const answer = (route, status, body, contentType) =>
      route.fulfill({ status, body, contentType, headers: { 'access-control-allow-origin': '*' } });
    await page.route(`${PANEL}/**`, (route) => {
      const name = new URL(route.request().url()).pathname.replace('/api/textures/', '');
      asked.push(name);
      if (name === 'overview') return answer(route, 200, JSON.stringify(OVERVIEW), 'application/json');
      if (mojangDown) return answer(route, 502, '{"detail":"x"}', 'application/json');
      return answer(route, 200, minecraft(name), 'application/zip');
    });
    await page.evaluate((url) => window.localStorage.setItem('vaultos.panel', url), PANEL);
    const win = '[data-window="textures"]';
    const serverTab = async () => {
      await open('textures');
      await page.click(`${win} [role="tab"]:has-text("Server")`);
      await page.waitForSelector(`${win} [data-texture-server="modded"]`);
    };
    const chooseBase = async (server, label) => {
      await page.click(`${win} [data-texture-server="${server}"] [role="combobox"]`);
      await page.click(`${win} [role="option"]:has-text("${label}")`);
    };
    const chain = (server) => page.textContent(`${win} [data-server-chain="${server}"]`);
    const colors = async () => {
      const keys = [STONE, DIRT, GLASS];
      await page.evaluate((k) => window.__textures.settle(k), keys);
      return page.evaluate(
        (list) => list.map((k) => [...(window.__textures.resolve(k)?.frames[0]?.slice(0, 4) ?? [])]),
        keys,
      );
    };
    const isLook = async (name, ...wanted) => {
      const got = await colors();
      expect(
        wanted.every((color, i) => (color ? near(got[i], color) : got[i].length === 0)),
        `(g) ${name}: stone, dirt, glass are ${got.map((c) => show(c.length ? c : null)).join(' ')}`,
      );
    };
    await serverTab();
    await isLook('packs only', BLUE, GREEN, null);
    expect(asked.join() === 'overview', `(g) asked without a choice: ${asked}`);
    await chooseBase('survival', 'Automatisch: Version des Servers (1.21.4)');
    await page.waitForSelector(`${win} [data-texture-server="survival"] [data-base-state="ready"]`);
    await isLook('automatic', BLUE, GREEN, VERSION_COLOR['1.21.4']);
    expect(
      (await chain('survival')).includes('1. Blau (3), 2. Rot (0), 3. Minecraft 1.21.4 (1)'),
      `(g) chain is "${await chain('survival')}"`,
    );
    await chooseBase('survival', 'Minecraft 1.21.3');
    await page.waitForSelector(`${win} [data-texture-base="1.21.3"]`);
    await isLook('fixed version', BLUE, GREEN, VERSION_COLOR['1.21.3']);
    // Without "Alle Server …" one server can go without the packs; the other keeps them.
    await chooseBase('modded', 'Automatisch');
    await page.click(`${win} label:has([data-textures-everywhere])`);
    await page.click(`${win} label:has([data-server-packs="modded"])`);
    await page.click(`${win} label:has([data-server-shown="modded"])`);
    const cyan = VERSION_COLOR['1.21.3'];
    await isLook('server without packs', cyan, cyan, cyan);
    await page.click(`${win} label:has([data-textures-everywhere])`);
    await isLook('all servers like the packs', BLUE, GREEN, cyan);
    // A version that cannot be fetched says so and can be tried again.
    mojangDown = true;
    await page.click(`${win} [data-texture-base="1.21.4"] button`);
    await page.evaluate(() => window.__textures.setLook(['modded'], { base: '1.21.4' }));
    await page.click(`${win} [data-texture-server="modded"] [data-base-state="missing"] button`);
    await page.waitForSelector(`${win} [data-base-state="error"]:has-text("Mojang ist gerade nicht")`);
    mojangDown = false;
    await page.click(`${win} [data-base-state="error"] button`);
    await page.waitForSelector(`${win} [data-texture-server="modded"] [data-base-state="ready"]`);
    // A client file loaded by hand is a version, not a pack.
    await page.setInputFiles(`${win} [data-textures="input"]`, [files.jar]);
    await page.waitForSelector(`${win} [data-texture-base="1.20.6"]`);
    // Everything is still there after a reload, and nothing is fetched twice.
    asked.length = 0;
    await serverTab();
    await isLook('after a reload', BLUE, GREEN, VERSION_COLOR['1.21.4']);
    expect(asked.join() === 'overview', `(g) asked again after a reload: ${asked}`);
    // Back to the demo server without versions for the steps below.
    await page.evaluate(async () => {
      const store = window.__textures;
      await store.setLook(['survival', 'modded'], { base: 'none' });
      for (const base of store.bases()) await store.removeBase(base.version);
      window.localStorage.removeItem('vaultos.panel');
    });

    step = 'live';
    // The live update: switching pack 2 off changes the open replay without a reload.
    await open('replay', '&debug=1&quality=hoch');
    await page.waitForFunction(() => Boolean(window.__replayAtlas), null, { timeout: 120000 });
    await page.evaluate(() => window.__vault.os.getState().openWindow('textures'));
    await page.waitForSelector('[data-window="textures"] [data-pack="Blau"]');
    await page.click('[data-window="textures"] label:has([data-pack-enabled="Blau"])');
    await settle();
    await page.waitForTimeout(300);
    const live = await atlasPixel(TILE.stone);
    expect(near(live, RED), `switching pack 2 off left the open replay at ${show(live)}`);
    await page.click('[data-window="textures"] label:has([data-pack-enabled="Blau"])');

    step = 'e';
    // (e) removing the packs brings the placeholders back.
    await open('textures');
    await page.click('[data-pack-remove="Blau"]');
    await page.waitForSelector('[data-pack="Blau"]', { state: 'detached' });
    const one = await replayTiles();
    expect(near(one.stone, RED), `(e) stone after removing pack 2 is ${show(one.stone)}`);
    expect(
      near(one.dirt, before.dirt, 0),
      `(e) dirt after removing pack 2 is ${show(one.dirt)}, not the placeholder`,
    );
    await open('textures');
    await page.click('[data-pack-remove="Rot"]');
    await page.waitForSelector('[data-pack="Rot"]', { state: 'detached' });
    const none = await replayTiles();
    expect(near(none.stone, before.stone, 0), `(e) stone without packs is ${show(none.stone)}`);
    const invNone = await inventoryIcon();
    expect(invNone.source === 'placeholder', `(e) inventory pickaxe still comes from "${invNone.source}"`);

    step = '128 px';
    // 128 px pack: budgets of the replay and the archive.
    await open('textures');
    await page.setInputFiles('[data-window="textures"] [data-textures="input"]', [files.gross]);
    await page.waitForSelector('[data-pack="Gross"]');
    const big = await replayTiles();
    const size = await page.evaluate((t) => window.__replayAtlas?.(t)?.width ?? 0, theme);
    expect(size === 2560, `128 px pack: atlas is ${size} px wide, expected 2560`);
    expect(
      big.info && big.info.triangles <= 150000,
      `128 px pack: ${big.info?.triangles} triangles in the replay`,
    );
    expect(big.info && big.info.calls <= 250, `128 px pack: ${big.info?.calls} draw calls in the replay`);
    await open('archive', '&quality=hoch&debug');
    await page.waitForSelector('[data-window="archive"] [data-scene-ready]', { timeout: 120000 });
    await page.waitForTimeout(1500);
    const archive = await page.evaluate(() => window.__gfx?.info().archive ?? null);
    expect(archive && archive.calls <= 120, `128 px pack: ${archive?.calls} draw calls in the archive`);
    console.log(
      `[check:texturen] ${theme}: 128 px pack: atlas ${size} px, replay ${big.info?.triangles} triangles / ${big.info?.calls} calls, archive ${archive?.calls} calls`,
    );
    await open('textures');
    await page.evaluate(() => window.__textures.removeAll());
  } catch (err) {
    fail(`aborted at "${step}": ${err.message.split('\n')[0]}`);
  }
  console.log(`[check:texturen] ${theme}: done`);
  await context.close();
}

await browser.close();
if (problems.length) {
  console.error(`[check:texturen] ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check:texturen] all resource pack checks passed');
