#!/usr/bin/env node
// (Opus 5.5) Pictures of the folder hover in the 3D archive: drawer 2026 at rest and with the
// folders in slot 3, 7 and 12 hovered, quality "hoch", one theme per run (the software
// renderer needs a while per picture). The hover comes from the real mouse on the middle of
// the visible tab, the clock stands still and runs 12 pictures of 16.7 ms (the 150 ms of
// the hover plus a margin). With `--focus` the hover comes from the keyboard instead (the
// same path for the old and the new state).
// Writes docs/screenshots/archiv-hover-<theme>-<state>.png (not in git).
//   node scripts/shoot-hover.mjs --theme pixel [--base http://localhost:3000] [--tag vorher]
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argOf, launchBrowser } from './lib/browser.mjs';

const base = argOf('--base') ?? 'http://localhost:3000';
const theme = argOf('--theme') ?? 'realistic';
const tag = argOf('--tag');
const quality = argOf('--quality') ?? 'hoch';
const focus = process.argv.includes('--focus');
const SLOTS = (argOf('--slots') ?? '3,7,12').split(',').map(Number);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'screenshots');
mkdirSync(OUT, { recursive: true });
const WIN = '[data-window="archive"]';

const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
const page = await context.newPage();
page.setDefaultTimeout(180000);
await page.goto(`${base}/?start=desktop&open=archive&quality=${quality}&debug`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForSelector(`${WIN} [data-scene-ready]`);
await page.focus(`${WIN} [data-key-drawer="2026"]`);
await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__archive?.ui.phase === 'drawer' && !window.__archive.ui.busy);
await page.waitForTimeout(500);
// Out of the way of the scene, then the clock stops.
const canvas = await page.evaluate(() => {
  const r = document.querySelector('[data-window="archive"] canvas').getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
});
await page.mouse.move(canvas.left + canvas.width * 0.985, canvas.top + canvas.height * 0.4);
await page.evaluate(() => {
  window.__archive.timeScale = 0;
});
const settle = async () => {
  await page.evaluate(() => {
    const c = window.__archive;
    c.timeScale = 1;
    for (let i = 0; i < 12; i += 1) c.frame(16.7);
    c.timeScale = 0;
  });
  // Two drawn frames after the last change (the frozen clock draws only on request).
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        window.__archive.inspect().sync();
        window.__archive.view.invalidate();
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  await page.waitForTimeout(1500);
};
const name = (state) => `archiv-hover-${theme}-${state}${tag ? `-${tag}` : ''}.png`;
const shot = async (state) => {
  await page.locator(WIN).screenshot({ path: join(OUT, name(state)) });
  console.log(`[shoot] ${name(state)}`);
};
await settle();
await shot('ruhe');
const rest = await page.evaluate(() => window.__archive.inspect().tabs());
for (const slot of SLOTS) {
  const tab = rest[slot];
  if (!tab) continue;
  await page.mouse.move(canvas.left + canvas.width * 0.985, canvas.top + canvas.height * 0.4);
  await page.evaluate(() => window.__archive.hoverFolder(null));
  await settle();
  if (focus) await page.evaluate((id) => window.__archive.hoverFolder(id), tab.id);
  else await page.mouse.move(canvas.left + tab.x, canvas.top + tab.y);
  await settle();
  const hovered = await page.evaluate(() => window.__archive.ui.hover);
  console.log(`[shoot] slot ${slot}: ${tab.id}, hovered ${hovered}`);
  await shot(`akte${slot}`);
}
await browser.close();
