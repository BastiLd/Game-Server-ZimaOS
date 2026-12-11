#!/usr/bin/env node
// Stage 7 check (PLAN 12.10), written by Claude Opus 5.5: the theme switch test with ARCHIV and
// REPLAY open. Opens a case file in the archive and a replay at the drop, then switches the theme
// ten times through the tray. Afterwards: no console errors, the same camera, playhead, drawer,
// folder and page, and from the second visit of a theme on the same `renderer.info.memory` of
// both canvases. Also checks that `window.__gfx` reports the new theme on both canvases after
// each switch. Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { counts } from './lib/console.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const SWITCHES = Number(arg('--switches') ?? 10);
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];
const fail = (message) => problems.push(message);
const expect = (condition, message) => {
  if (!condition) fail(message);
};

const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'de-DE' });
await context.addInitScript(() => window.localStorage.setItem('vaultos.theme', 'realistic'));
const page = await context.newPage();
page.setDefaultTimeout(60000);
page.on('console', (msg) => {
  if (counts(msg)) fail(`console.${msg.type()}: ${msg.text().slice(0, 300)}`);
});
page.on('pageerror', (err) => fail(`page error: ${err.message}`));

const ARCHIVE = '[data-window="archive"] [data-scene-ready]';
await page.goto(`${base}/?start=desktop&open=archive&quality=hoch&debug`, { waitUntil: 'load' });
await page.waitForSelector(ARCHIVE, { timeout: 120000 });
await page.evaluate(() => window.__vault.launch('archive', { case: '2026-ITM-88492' }));
await page.waitForSelector(`${ARCHIVE}[data-phase="folder"][data-file="2026-ITM-88492"]:not([data-busy])`, {
  timeout: 90000,
});
await page.keyboard.press('ArrowRight');
await page.waitForSelector(`${ARCHIVE}[data-page="2"]:not([data-busy])`, { timeout: 60000 });

await page.evaluate(() => window.__vault.launch('replay', {}));
await page.waitForSelector('[data-window="replay"] [data-scene-ready]', { timeout: 120000 });
await page.evaluate(() => {
  window.__replay.seek(2020412);
  window.__replay.setCamera('drone', { target: 'SpielerX' });
});
await page.waitForTimeout(1500);

const snapshot = () =>
  page.evaluate(() => {
    const ui = window.__archive.store.getState();
    const replay = window.__replay.getState();
    return {
      archive: {
        phase: ui.phase,
        drawer: ui.drawer,
        file: ui.file?.id ?? null,
        page: ui.page,
        orbit: ui.orbit,
      },
      replay: { t: replay.t, camera: replay.camera, target: replay.target, pose: replay.cameraPose },
    };
  });
const round = (value) =>
  JSON.stringify(value, (key, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
const before = await snapshot();

const order = ['watercolor', 'pixel', 'realistic'];
const seen = new Map();
for (let i = 0; i < SWITCHES; i += 1) {
  const next = order[i % order.length];
  await page.click(`[data-theme-button="${next}"]`);
  await page.waitForFunction(
    (t) => {
      const themes = window.__gfx?.theme() ?? {};
      return themes.archive === t && themes.replay === t;
    },
    next,
    { timeout: 60000 },
  );
  // Let both canvases draw a few frames with the new look (and the replay finish its fade).
  await page.waitForTimeout(1800);
  const memory = await page.evaluate(() => {
    const info = window.__gfx.info();
    return {
      archive: { geometries: info.archive?.geometries, textures: info.archive?.textures },
      replay: { geometries: info.replay?.geometries, textures: info.replay?.textures },
    };
  });
  const visits = seen.get(next) ?? [];
  visits.push(memory);
  seen.set(next, visits);
  // From the second visit of a theme on, the numbers must not change any more.
  if (visits.length >= 3)
    expect(
      round(visits[visits.length - 1]) === round(visits[1]),
      `switch ${i + 1} (${next}): memory ${round(memory)} differs from the second visit ${round(visits[1])}`,
    );
  console.log(`[check] switch ${i + 1} → ${next}: ${round(memory)}`);
}

const after = await snapshot();
// Back in the starting theme? Then the replay camera is comparable to the start as well.
expect(
  round(after.archive) === round(before.archive),
  `archive state changed: ${round(before.archive)} → ${round(after.archive)}`,
);
expect(
  round(after.replay) === round(before.replay),
  `replay state changed: ${round(before.replay)} → ${round(after.replay)}`,
);

await browser.close();
if (problems.length) {
  console.error(`[check] ${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`[check] theme switch passed: ${SWITCHES} switches with ARCHIV and REPLAY open`);
