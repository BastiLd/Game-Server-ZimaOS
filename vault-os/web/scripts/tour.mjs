#!/usr/bin/env node
// The walk-through of PLAN 15.2, written by Claude Opus 5.5. It clicks through the prototype
// the way a person would (boot, login, archive, replay, theme switch, tracker, lockdown, map,
// settings, task manager), takes a picture of every step as
// docs/screenshots/tour-NN-<step>-<theme>.png and ends with exit code 1 on any console error
// or warning, page error, request to a host other than localhost, or a missed step.
//
//   npm run tour                     all three themes, one after the other
//   npm run tour -- --theme pixel    one theme
//   npm run tour -- --base http://localhost:3000
//   npm run tour -- --video ../docs/clips     (Opus 5.5) also records each theme as a video
//
// Without a server at --base the script starts `next dev` itself and stops it again.
// The same steps stand as a numbered list in vault-os/README.md.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { closeAlphaNotice } from './lib/browser.mjs';
import { startScreencast } from './lib/screencast.mjs';
import { counts } from './lib/console.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(HERE, '..');
const OUT = path.resolve(WEB_ROOT, '..', 'docs', 'screenshots');
const ALL = ['realistic', 'watercolor', 'pixel'];
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const themes = arg('--theme') ? [arg('--theme')] : ALL;
if (themes.some((theme) => !ALL.includes(theme))) {
  console.error(`[tour] unknown theme, use one of ${ALL.join(', ')}`);
  process.exit(2);
}
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const GL_ARGS = [
  '--no-sandbox',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

const isUp = async () => {
  try {
    return (await fetch(base, { signal: AbortSignal.timeout(2500) })).status < 500;
  } catch {
    return false;
  }
};
let devServer = null;
if (!(await isUp())) {
  const port = new URL(base).port || '3000';
  console.log(`[tour] no server at ${base}, starting next dev on port ${port} ...`);
  devServer = spawn('npx', ['next', 'dev', '-p', port], { cwd: WEB_ROOT, stdio: 'ignore', detached: true });
  let up = false;
  for (let i = 0; i < 90 && !up; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    up = await isUp();
  }
  if (!up) {
    process.kill(-devServer.pid);
    console.error('[tour] dev server did not start within 90 s');
    process.exit(1);
  }
}

const isLocal = (url) => {
  if (/^(data|blob|about):/.test(url)) return true;
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(
  browsers[0] ? { executablePath: browsers[0], args: GL_ARGS } : { args: GL_ARGS },
);
const problems = [];
const ARCHIVE = '[data-window="archive"]';
const ARCHIVE_SCENE = `${ARCHIVE} [data-scene-ready]`;
const REPLAY = '[data-window="replay"]';
const REPLAY_SCENE = `${REPLAY} [data-scene-ready]`;

// (Opus 5.5) Stage 10, B8: --video <dir> records each theme as MP4 (scripts/clips.mjs); the
// frames come from Chromium's screencast and are joined with the system ffmpeg.
const videoDir = arg('--video') ? path.resolve(arg('--video')) : null;

for (const theme of themes) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => {
    // Only on the first load: the tour itself switches the theme in step 6.
    if (!window.sessionStorage.getItem('tour')) {
      window.sessionStorage.setItem('tour', '1');
      window.localStorage.setItem('vaultos.theme', t);
    }
  }, theme);
  const page = await context.newPage();
  const stopVideo = videoDir ? await startScreencast(context, page) : null;
  page.setDefaultTimeout(60000);
  const fail = (message) => problems.push(`[${theme}] ${message}`);
  page.on('console', (msg) => {
    if (counts(msg)) fail(`console.${msg.type()}: ${msg.text().slice(0, 300)}`);
  });
  page.on('pageerror', (err) => fail(`page error: ${err.message}`));
  const requests = [];
  page.on('request', (request) => {
    requests.push(request.url());
    if (!isLocal(request.url())) fail(`request to another host: ${request.url()}`);
  });
  const shot = async (step, name) => {
    const file = path.join(OUT, `tour-${String(step).padStart(2, '0')}-${name}-${theme}.png`);
    await page.screenshot({ path: file });
    console.log(`[tour] ${path.relative(path.resolve(WEB_ROOT, '..'), file)}`);
  };
  const step = async (number, title, body) => {
    try {
      await body();
    } catch (err) {
      fail(`step ${number} (${title}): ${String(err.message).split('\n')[0]}`);
      await page.keyboard.press('Escape').catch(() => {});
    }
  };
  /** Double click on a desktop icon; open windows are minimised first so the icon is free. */
  const openIcon = async (id) => {
    await page.evaluate(() => {
      const os = window.__vault.os.getState();
      for (const win of os.windows) os.minimizeWindow(win.id);
    });
    await page.dblclick(`[data-desk-icon="${id}"]`);
    await page.waitForSelector(`[data-window="${id}"]`);
  };
  const enterPin = async () => {
    await page.waitForSelector('[data-pin="true"]');
    await page.keyboard.type('2580');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  };
  /** Keys of REPLAY.exe go to its window: a toolbar button takes the focus, without a click. */
  const replayKey = async (key) => {
    await page.locator(`${REPLAY} button:not([disabled]):visible`).first().focus();
    await page.keyboard.press(key);
  };
  const archiveIdle = (attrs = '') =>
    page.waitForSelector(`${ARCHIVE_SCENE}${attrs}:not([data-busy])`, { timeout: 90000 });

  // 1. Boot skipped by a key, login with any input, 2FA code, desktop.
  await step(1, 'boot and login', async () => {
    await page.goto(`${base}/?debug&quality=hoch`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector('[data-screen="power"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-screen="bios"]');
    await page.waitForTimeout(600);
    await shot(1, 'boot');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-screen="login"]');
    // (Opus 5.5) Stage 10: the alpha notice comes first on a fresh visit.
    await closeAlphaNotice(page);
    await page.fill('[data-login="user"]', 'pruefer');
    await page.fill('[data-login="password"]', 'rundgang');
    for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, String((i + 4) % 10));
    await shot(1, 'login');
    await page.click('[data-login="submit"]');
    await page.waitForSelector('[data-screen="desktop"]', { timeout: 10000 });
    await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
    await page.waitForTimeout(500);
    await shot(1, 'desktop');
    // PLAN 15.1 F5: the desktop loads no three.js and no 3D scene.
    const heavy = requests.filter((url) => /three|react-three|archive3d|replay3d/i.test(url));
    if (heavy.length) fail(`step 1: the desktop already loaded 3D code: ${heavy[0]}`);
  });

  // 2. ARCHIV_2026.exe (PIN once per session), search for 88492.
  await step(2, 'archive search', async () => {
    // The PIN comes before the window (once per session, PLAN 9.3).
    await page.dblclick('[data-desk-icon="archive"]');
    await enterPin();
    await archiveIdle();
    const input = page.locator(`${ARCHIVE} input[data-archive-search]`);
    await input.fill('88492');
    await input.press('Enter');
    await archiveIdle('[data-phase="drawer"][data-drawer="2026"][data-highlight="2026-ITM-88492"]');
    await page.waitForTimeout(600);
    await shot(2, 'suche-88492');
  });

  // 3. Open the file and turn to page 5 (radar).
  await step(3, 'file page 5', async () => {
    await page.locator(`${ARCHIVE} input[data-archive-search]`).press('Enter');
    await archiveIdle('[data-phase="folder"][data-file="2026-ITM-88492"][data-page="1"]');
    for (const next of [2, 3, 4, 5]) {
      await page.focus(`${ARCHIVE} [data-archive-level]`);
      await page.keyboard.press('ArrowRight');
      await archiveIdle(`[data-page="${next}"]`);
    }
    await page.waitForTimeout(400);
    await shot(3, 'seite-5');
  });

  // 4. [3D-TATORT-REPLAY GENERIEREN]: the dialog first, then REPLAY.exe with the case.
  await step(4, 'replay', async () => {
    await page.click(`${ARCHIVE} [data-replay-button]`);
    await page.waitForSelector('[data-progress="true"]');
    await page.waitForTimeout(800);
    await shot(4, 'dialog');
    await page.waitForSelector(REPLAY_SCENE, { timeout: 120000 });
    // (Opus 5.5) Ready the way check-archive's idle() waits: the progress dialog is gone, the
    // fonts are loaded, the canvas has drawn its first frame, then one quiet moment.
    await page.waitForSelector('[data-progress="true"]', { state: 'detached', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => (window.__replay?.frames() ?? 0) > 0, null, { timeout: 60000 });
    await page.waitForTimeout(500);
    await shot(4, 'replay');
  });

  // 5. All five cameras, x-ray on and off, the playhead to 00:33:40.412.
  await step(5, 'cameras', async () => {
    await page.evaluate(() => window.__replay.seek(2_020_412));
    for (const key of ['1', '2', '3', '4', '5']) {
      await replayKey(key);
      await page.waitForTimeout(1200);
      await shot(5, `kamera-${key}`);
    }
    await replayKey('x');
    await page.waitForTimeout(1200);
    await shot(5, 'roentgen');
    await replayKey('x');
    const state = await page.evaluate(() => window.__replay.getState());
    if (state.t !== 2_020_412) fail(`step 5: playhead at ${state.t} instead of 00:33:40.412`);
    if (state.xray) fail('step 5: x-ray still on');
  });

  // 6. The other two themes with ARCHIV and REPLAY open, then back.
  await step(6, 'themes', async () => {
    const order = [...ALL.filter((name) => name !== theme), theme];
    for (const next of order) {
      await page.click(`[data-theme-button="${next}"]`);
      await page.waitForFunction(
        (t) => {
          const shown = window.__gfx?.theme() ?? {};
          return shown.archive === t && shown.replay === t;
        },
        next,
        { timeout: 60000 },
      );
      await page.waitForTimeout(1800);
      if (next !== theme) await shot(6, next);
    }
  });

  // 7. ONLINE_TRACKER, then LOCKDOWN: trigger a lockdown, the PIN dialog shows, cancel.
  await step(7, 'tracker and lockdown', async () => {
    await openIcon('tracker');
    await page.waitForSelector('[data-window="tracker"] tbody tr');
    await shot(7, 'tracker');
    await openIcon('lockdown');
    const lockdown = '[data-window="lockdown"]';
    await page.locator(`${lockdown} tbody tr`, { hasText: 'SpielerX' }).first().click();
    await page.click(`${lockdown} [data-lockdown-trigger="true"]`);
    await page.waitForSelector('[data-pin="true"]');
    await page.waitForTimeout(400);
    await shot(7, 'lockdown-pin');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  });

  // 8. KARTE: a double click centres the mine entrance (141, -22), then the level Y 12.
  await step(8, 'map', async () => {
    await openIcon('map');
    const win = '[data-window="map"]';
    const canvas = page.locator(`${win} [data-map-canvas]`);
    await canvas.waitFor();
    await page.waitForTimeout(500);
    const box = await canvas.boundingBox();
    const view = await canvas.evaluate((el) => ({
      cx: Number(el.dataset.mapCx),
      cz: Number(el.dataset.mapCz),
      zoom: Number(el.closest('[data-window]').querySelector('[data-map-zoom]').dataset.mapZoom),
    }));
    const mine = { x: 141.5, z: -21.5 };
    await canvas.dblclick({
      position: {
        x: (mine.x - view.cx) * view.zoom + box.width / 2,
        y: (mine.z - view.cz) * view.zoom + box.height / 2,
      },
    });
    const centre = await canvas.evaluate((el) => [Number(el.dataset.mapCx), Number(el.dataset.mapCz)]);
    if (Math.abs(centre[0] - mine.x) > 1.5 || Math.abs(centre[1] - mine.z) > 1.5)
      fail(`step 8: map centred on ${centre.join(', ')} instead of the mine entrance`);
    await page.click(`${win} [data-map-level="tunnel"]`, { force: true });
    await page.waitForTimeout(500);
    await shot(8, 'karte-y12');
  });

  // 9. EINSTELLUNGEN with the tab config.yml.
  await step(9, 'settings', async () => {
    await openIcon('settings');
    await page.click('[data-window="settings"] [data-side-tab="config"]');
    await page.waitForSelector('[data-window="settings"] [data-config-view="true"]');
    await shot(9, 'config-yml');
  });

  // 10. Close everything, open the task manager through the taskbar and close it.
  await step(10, 'task manager', async () => {
    await page.evaluate(() => {
      const os = window.__vault.os.getState();
      for (const win of [...os.windows]) os.closeWindow(win.id);
    });
    await page.waitForFunction(() => window.__vault.os.getState().windows.length === 0);
    const bar = page.locator('[data-taskbar], footer').first();
    const box = await bar.boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2, { button: 'right' });
    await page.getByRole('menuitem', { name: /Task-Manager/ }).click();
    await page.waitForSelector('[data-window="taskmgr"] [data-app-ready]', { state: 'attached' });
    await page.waitForSelector('[data-window="taskmgr"] [data-state="loading"]', { state: 'detached' });
    await shot(10, 'taskmanager');
    await page.click('[data-window="taskmgr"] button[aria-label="Schließen"]:visible');
    await page.waitForSelector('[data-window="taskmgr"]', { state: 'detached' });
    await shot(10, 'ende');
  });

  if (stopVideo) {
    const target = path.join(videoDir, `rundgang-${theme}.mp4`);
    const frames = await stopVideo(target);
    console.log(`[tour] video ${path.relative(process.cwd(), target)} (${frames} frames)`);
  }
  await context.close();
}

await browser.close();
if (devServer) process.kill(-devServer.pid);
if (problems.length) {
  console.log(`[tour] ${problems.length} problem(s):`);
  for (const line of problems) console.log(`  ${line}`);
  process.exit(1);
}
console.log(`[tour] passed: ${themes.join(', ')}`);
