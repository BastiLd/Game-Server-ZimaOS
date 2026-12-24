#!/usr/bin/env node
// (Opus 5.5) Stage 10, B1: the static export works on any plain file server. The script
// serves web/out/ with the pinned `serve` (below --base-path, e.g. /vault-os-demo, the way a
// GitHub Pages project folder does it) and walks through it like a visitor, without the
// development hooks: power screen, boot, alpha notice, login, desktop. It opens every program
// from the start menu, waits for both 3D scenes (archive and crime-scene replay) and switches
// through the three themes in the taskbar. It fails on console errors, on a missing file of
// its own (HTTP 4xx/5xx) and on any request to another host: the page must load nothing from
// outside (fonts, scripts, counters).
//
//   node scripts/check-export.mjs [--base-path /vault-os-demo] [--build] [--port 4173]
//
// --build first runs `next build` with VAULT_BASE_PATH set to the base path; otherwise the
// existing out/ is used and must have been built for the same base path.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argOf, closeAlphaNotice, launchBrowser } from './lib/browser.mjs';
import { counts } from './lib/console.mjs';
import { RED, makePack, solid } from './lib/minipack.mjs';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(WEB, 'out');
const basePath = (argOf('--base-path') ?? '').replace(/\/$/, '');
const port = Number(argOf('--port') ?? 4173);
const THEMES = ['realistic', 'watercolor', 'pixel'];

if (process.argv.includes('--build')) {
  console.log(`[check:export] next build with VAULT_BASE_PATH="${basePath}"`);
  const built = spawnSync('npx', ['next', 'build'], {
    cwd: WEB,
    stdio: 'inherit',
    env: { ...process.env, VAULT_BASE_PATH: basePath },
  });
  if (built.status !== 0) process.exit(built.status ?? 1);
}
if (!existsSync(join(OUT, 'index.html'))) {
  console.error('[check:export] web/out/index.html is missing, run `npm run build` first (or pass --build)');
  process.exit(1);
}
const index = readFileSync(join(OUT, 'index.html'), 'utf8');
if (!index.includes(`${basePath}/_next/`)) {
  console.error(`[check:export] out/ was not built for the base path "${basePath}"`);
  process.exit(1);
}

// A file root in which out/ sits below the base path, as on the real host.
const root = basePath ? mkdtempSync(join(tmpdir(), 'vault-export-')) : OUT;
if (basePath) cpSync(OUT, join(root, basePath), { recursive: true });
const server = spawn(
  join(WEB, 'node_modules', '.bin', 'serve'),
  [root, '-l', String(port), '--no-clipboard'],
  {
    stdio: 'ignore',
  },
);
const origin = `http://localhost:${port}`;
const start = `${origin}${basePath}/`;
for (let i = 0; i < 50; i += 1) {
  const ok = await fetch(start)
    .then((res) => res.ok)
    .catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 200));
}

const problems = [];
const fail = (message) => problems.push(message);

// (Opus 5.5) Round after stage 10, part B: the export ships no resource pack (no ZIP, no
// pack.mcmeta, no Minecraft assets folder); the demo crime scene is the only scene file.
const shipped = readdirSync(OUT, { recursive: true }).map(String);
for (const file of shipped)
  if (/\.zip$|pack\.mcmeta$|(^|\/)assets\/minecraft\//i.test(file)) fail(`the export ships ${file}`);
const scenes = shipped.filter((file) => file.includes('vaultscene'));
if (scenes.join() !== 'scenes/tatort-demo.vaultscene.json')
  fail(`scene files in the export: ${scenes.join(', ')}`);
const expect = (condition, message) => {
  if (!condition) fail(message);
};
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const foreign = new Set();
page.on('request', (req) => {
  const url = req.url();
  if (url.startsWith('data:') || url.startsWith('blob:')) return;
  if (new URL(url).origin !== origin) foreign.add(url);
});
page.on('response', (res) => {
  if (res.status() >= 400 && res.url().startsWith(origin)) fail(`HTTP ${res.status()}: ${res.url()}`);
});
page.on('console', (msg) => {
  if (counts(msg)) fail(`console.${msg.type()}: ${msg.text()}`);
});
page.on('pageerror', (err) => fail(`page error: ${err.message}`));

// (Opus 5.6) Below /vault the page runs inside the panel and asks it for the servers (textures).
// `serve` is no panel, so the answer comes from here.
if (basePath === '/vault')
  await context.route(`${origin}/api/textures/overview`, (route) =>
    route.fulfill({
      json: {
        source: 'fallback',
        latest: '1.21.11',
        versions: ['1.21.11', '1.21.3'],
        cached: [],
        servers: [],
      },
    }),
  );

/** Opens a program through the start menu and returns the id of its window. */
async function openFromMenu(group, title) {
  const before = await page.$$eval('[data-window]', (els) => els.map((el) => el.getAttribute('data-window')));
  await openStart();
  await page.getByRole('menuitem', { name: 'Programme' }).hover();
  await page.getByRole('menuitem', { name: group, exact: true }).hover();
  await page.getByRole('menuitem', { name: title, exact: true }).click();
  // Security level 2 (archive): the PIN comes before the window. Level 3 confirms by itself.
  const pin = await page
    .waitForSelector('[data-pin="true"]', { timeout: 2500 })
    .then(() => true)
    .catch(() => false);
  if (pin) {
    await page.keyboard.type('2580');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  }
  const handle = await page.waitForFunction(
    (known) =>
      [...document.querySelectorAll('[data-window]')]
        .map((el) => el.getAttribute('data-window'))
        .find((id) => !known.includes(id)) ?? null,
    before,
    { timeout: 30000 },
  );
  return handle.jsonValue();
}

/** Opens the start menu from a closed state; Escape closes one menu level at a time. */
async function openStart() {
  for (let i = 0; i < 4 && (await page.locator('[data-start-menu="true"]').count()) > 0; i += 1)
    await page.keyboard.press('Escape');
  await page.click('[data-start="true"]');
  await page.waitForSelector('[data-start-menu="true"]');
}

/** Labels of the open submenu below the given path of start menu entries. */
const subItems = (path) =>
  page.evaluate((names) => {
    let scope = document.querySelector('[data-start-menu="true"] [role="menu"]');
    for (const name of names) {
      const item = [...scope.querySelectorAll(':scope > li > [role="menuitem"]')].find(
        (el) => el.innerText.trim() === name,
      );
      scope = item?.parentElement.querySelector('[role="menu"]');
      if (!scope) return [];
    }
    return [...scope.querySelectorAll(':scope > li > [role="menuitem"]')].map((el) => el.innerText.trim());
  }, path);

const closeWindow = async (id) => {
  await page.locator(`[data-window="${id}"]`).getByRole('button', { name: 'Schließen' }).first().click();
  await page.waitForSelector(`[data-window="${id}"]`, { state: 'detached' });
};

let opened = 0;
try {
  // ---- visitor path: power, boot, alpha notice, login ---------------------------------------
  await page.goto(start, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  expect(!(await page.evaluate(() => '__vault' in window)), 'development hooks present in the export');
  // Icons and the preview image are linked in the head but not always fetched by a headless
  // browser, so each one is requested here (Opus 5.5).
  const headFiles = await page.evaluate(() =>
    [
      ...[...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')].map((l) =>
        l.getAttribute('href'),
      ),
      document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
    ].filter(Boolean),
  );
  expect(headFiles.length >= 4, `only ${headFiles.length} icon or preview links in the head`);
  for (const href of headFiles) {
    const res = await page.request.get(new URL(href, page.url()).toString());
    expect(res.status() === 200, `${href} answers ${res.status()}`);
  }
  console.log(`[check:export] ${headFiles.length} icon and preview files answer 200`);
  await page.waitForSelector('[data-screen="power"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-screen="bios"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-screen="login"]');
  await closeAlphaNotice(page);
  await page.fill('[data-login="password"]', 'export');
  for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, String(i + 1));
  await page.click('[data-login="submit"]');
  await page.waitForSelector('[data-screen="desktop"]', { timeout: 20000 });
  await page.waitForSelector('[data-modal="true"]', { state: 'detached' });

  // ---- every program of the start menu -------------------------------------------------------
  await openStart();
  await page.getByRole('menuitem', { name: 'Programme' }).hover();
  const groups = await subItems(['Programme']);
  await page.keyboard.press('Escape');
  const entries = [];
  for (const raw of groups) {
    const group = raw.trim();
    await openStart();
    await page.getByRole('menuitem', { name: 'Programme' }).hover();
    await page.getByRole('menuitem', { name: group, exact: true }).hover();
    const titles = await subItems(['Programme', group]);
    await page.keyboard.press('Escape');
    for (const title of titles) entries.push({ group, title: title.trim() });
  }
  expect(entries.length >= 15, `only ${entries.length} programs found in the start menu`);
  for (const { group, title } of entries) {
    const id = await openFromMenu(group, title);
    opened += 1;
    if (id === 'archive' || id === 'replay') {
      // The 3D scenes load lazily; wait until the canvas reports a drawn scene.
      await page.waitForSelector(`[data-window="${id}"] [data-scene-ready]`, { timeout: 180000 });
      await page.waitForTimeout(1500);
      console.log(`[check:export] ${title}: 3D scene ready`);
      if (id === 'replay') {
        // (Opus 5.5) Part C: the world comes from the scene file, built in the worker.
        await page.getByRole('tab', { name: 'Welt', exact: true }).click();
        const status = await page.getAttribute(
          '[data-window="replay"] [data-world-panel]',
          'data-world-status',
        );
        const file = await page.textContent('[data-window="replay"] [data-world-file]');
        const error = await page.$('[data-window="replay"] [data-world-error]');
        const where = await page.getAttribute(
          '[data-window="replay"] [data-world-report]',
          'data-world-where',
        );
        expect(
          status === 'ready' &&
            file?.trim() === 'tatort-demo.vaultscene.json' &&
            !error &&
            where === 'worker',
          `REPLAY.exe world: status ${status}, file ${file}, error ${Boolean(error)}, built on ${where}`,
        );
        console.log(`[check:export] REPLAY.exe: world built from ${file?.trim()} in the ${where}`);
      }
    } else if (id === 'textures') {
      // (Opus 5.5) Part B: a pack made here is read in the worker of the export, then removed.
      const zip = join(mkdtempSync(join(tmpdir(), 'vault-export-pack-')), 'Probe.zip');
      writeFileSync(zip, makePack({ name: 'Probe', textures: { 'minecraft:block/stone': solid(RED) } }));
      await page.setInputFiles('[data-window="textures"] [data-textures="input"]', [zip]);
      await page.waitForSelector('[data-window="textures"] [data-pack="Probe"]');
      const reader = await page.getAttribute(
        '[data-window="textures"] [data-textures-root]',
        'data-textures-reader',
      );
      expect(reader === 'worker', `TEXTUREN.exe read the pack on ${reader}, not in the worker`);
      await page.click('[data-pack-remove="Probe"]');
      await page.waitForSelector('[data-window="textures"] [data-pack="Probe"]', { state: 'detached' });
      console.log(`[check:export] TEXTUREN.exe: pack read in the ${reader} and removed`);
    } else {
      await page.waitForTimeout(400);
    }
    await closeWindow(id);
  }

  // ---- the three themes from the taskbar, with the archive open ------------------------------
  const archive = entries.find((e) => /ARCHIV/i.test(e.title));
  if (archive) {
    const id = await openFromMenu(archive.group, archive.title);
    await page.waitForSelector(`[data-window="${id}"] [data-scene-ready]`, { timeout: 180000 });
  }
  for (const theme of [...THEMES.slice(1), THEMES[0]]) {
    await page.click(`[data-theme-button="${theme}"]`);
    await page.waitForFunction((t) => document.documentElement.getAttribute('data-theme') === t, theme);
    await page.waitForTimeout(2500);
  }
} catch (err) {
  fail(`aborted: ${err.message.split('\n')[0]}`);
}

for (const url of foreign) fail(`request to another host: ${url}`);
await browser.close();
server.kill();
if (basePath) rmSync(root, { recursive: true, force: true });

console.log(`[check:export] base path "${basePath || '/'}": ${opened} programs opened from the start menu`);
if (problems.length) {
  console.error(`[check:export] ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check:export] static export passed');
