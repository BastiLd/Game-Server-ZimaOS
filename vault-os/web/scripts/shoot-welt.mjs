// (Opus 5.5) Round after stage 10, part C: replay pictures for the comparison before and after
// "world as text". Five cameras at the drop (the same poses as check:replay), quality Hoch,
// per theme. With --mode the WELT area first builds that selection (important, all,
// radius-N); without it the replay shows what it builds on opening.
//   node scripts/shoot-welt.mjs --base http://localhost:3000 --tag nachher --mode all
// Writes docs/screenshots/welt-<theme>-<kamera>-<tag>.png (gitignored).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argOf, launchBrowser } from './lib/browser.mjs';

const base = argOf('--base') ?? 'http://localhost:3000';
const tag = argOf('--tag') ?? 'nachher';
const mode = argOf('--mode');
const themes = (argOf('--themes') ?? 'realistic,watercolor,pixel').split(',');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'screenshots');
mkdirSync(OUT, { recursive: true });

/** The drop, 00:33:40.412 (ms since 00:00 of the case day). */
const DROP = (33 * 60 + 40) * 1000 + 412;
const SHOTS = [
  { kamera: 'pov', camera: 'pov', options: { target: 'SpielerX' } },
  { kamera: 'bodycam', camera: 'bodycam', options: { target: 'SpielerY' } },
  { kamera: 'drohne', camera: 'drone', options: { target: 'SpielerX' } },
  {
    kamera: 'frei',
    camera: 'free',
    options: { position: [155.6, 15.3, -13.6], lookAt: [151.6, 12.4, -10], xray: false },
  },
  {
    kamera: 'marker',
    camera: 'marker',
    options: { target: 'item', distance: 4.5, yaw: 210, pitch: 35, xray: false },
  },
];

const browser = await launchBrowser();
for (const theme of themes) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(`${base}/?start=desktop&open=replay&quality=hoch&debug`, { waitUntil: 'load' });
  await page.waitForSelector('[data-window="replay"] [data-scene-ready]', { timeout: 180000 });
  if (mode) {
    const selection = mode.startsWith('radius-')
      ? { mode: 'radius', radius: Number(mode.slice(7)) }
      : { mode };
    const before = await page.evaluate(() => window.__replay.world?.().generation ?? 0);
    await page.evaluate((s) => window.__replay.buildWorld(s), selection);
    await page.waitForFunction((n) => (window.__replay.world?.().generation ?? 0) > n, before, {
      timeout: 180000,
    });
    await page.waitForSelector('[data-window="replay"] [data-scene-ready]');
  }
  for (const shot of SHOTS) {
    await page.evaluate(
      ({ t, camera, options }) => {
        window.__replay.pause();
        window.__replay.seek(t);
        window.__replay.setCamera(camera, options);
      },
      { t: DROP, camera: shot.camera, options: shot.options },
    );
    for (const wait of [700, 300]) {
      const start = await page.evaluate(() => window.__replay.frames());
      await page
        .waitForFunction((n) => window.__replay.frames() > n, start, { timeout: 8000 })
        .catch(() => {});
      await page.waitForTimeout(wait);
    }
    const file = join(OUT, `welt-${theme}-${shot.kamera}-${tag}.png`);
    writeFileSync(file, await page.locator('[data-window="replay"] canvas').first().screenshot());
    console.log(`[shoot-welt] ${file}`);
  }
  if (errors.length) console.log(`[shoot-welt] ${theme}: page errors: ${errors.join(' | ')}`);
  await context.close();
}
await browser.close();
