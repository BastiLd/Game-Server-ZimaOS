#!/usr/bin/env node
// Stage 7 check (PLAN 12.9 and 14), written by Claude Opus 5.5: the states of the two 3D
// windows that the stage 5 and 6 checks did not shoot in every theme, and the context loss.
// Per theme: ARCHIV in the states loading, empty and error and as 2D list (`?quality=aus`),
// REPLAY as 2D view, then both windows lose their WebGL context (WEBGL_lose_context): the
// overlay "Grafik wird wiederhergestellt …" shows, after the restore the scene is back and
// file, page, playhead and camera are unchanged. Last, reduced motion: the idle watercolor
// replay draws no frames (no line wobble, no poses on twos), without it it does.
// Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { counts } from './lib/console.mjs';
import { writePng } from './lib/png.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const THEMES = (arg('--themes') ?? 'realistic,watercolor,pixel').split(',');
const OUT = join(import.meta.dirname, '..', '..', 'docs', 'screenshots');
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

const ARCHIVE = '[data-window="archive"]';
const REPLAY = '[data-window="replay"]';
const RESTORING = 'Grafik wird wiederhergestellt';

async function newPage(theme, extra = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    ...extra,
  });
  await context.addInitScript((t) => {
    window.localStorage.setItem('vaultos.theme', t);
    // Keeps the extension of each WebGL context, so the check can lose and restore it.
    const original = HTMLCanvasElement.prototype.getContext;
    window.__loseExt = new Map();
    HTMLCanvasElement.prototype.getContext = function getContext(kind, ...rest) {
      const ctx = original.call(this, kind, ...rest);
      if (ctx && kind === 'webgl2' && !window.__loseExt.has(this))
        window.__loseExt.set(this, ctx.getExtension('WEBGL_lose_context'));
      return ctx;
    };
  }, theme);
  const page = await context.newPage();
  page.setDefaultTimeout(90000);
  page.on('console', (msg) => {
    if (counts(msg)) fail(`${theme}: console.${msg.type()}: ${msg.text().slice(0, 300)}`);
  });
  page.on('pageerror', (err) => fail(`${theme}: page error: ${err.message}`));
  return { context, page };
}

/** Loses (or restores) the WebGL context of the canvas in a window. */
const contextOf = (page, win, action) =>
  page.evaluate(
    ({ win, action }) => {
      const canvas = document.querySelector(`${win} canvas`);
      const ext = canvas && window.__loseExt.get(canvas);
      if (!ext) return false;
      if (action === 'lose') ext.loseContext();
      else ext.restoreContext();
      return true;
    },
    { win, action },
  );

const shot = async (page, win, file) => {
  await page.waitForTimeout(400);
  await writePng(join(OUT, file), await page.locator(win).screenshot());
};

for (const theme of THEMES) {
  const { context, page } = await newPage(theme);

  // ---- ARCHIV: data states and 2D list -----------------------------------------------------
  for (const [query, file] of [
    ['loading', 'laden'],
    ['empty', 'leer'],
    ['error', 'fehler'],
  ]) {
    await page.goto(`${base}/?start=desktop&open=archive&debug&state=${query}`, { waitUntil: 'load' });
    await page.waitForSelector(`${ARCHIVE} [data-state="${query}"]`, { timeout: 60000 });
    await shot(page, ARCHIVE, `archiv-${theme}-zustand-${file}.png`);
  }
  await page.goto(`${base}/?start=desktop&open=archive&quality=aus&debug`, { waitUntil: 'load' });
  await page.waitForSelector(`${ARCHIVE} [data-archive-list]`);
  expect((await page.$(`${ARCHIVE} canvas`)) === null, `${theme}: archive "aus" still has a canvas`);
  await shot(page, ARCHIVE, `archiv-${theme}-2d.png`);

  // ---- REPLAY: 2D view ----------------------------------------------------------------------
  await page.goto(`${base}/?start=desktop&open=replay&quality=aus&debug`, { waitUntil: 'load' });
  await page.waitForSelector(`${REPLAY} [data-replay-fallback] [data-replay-fallback]`, { timeout: 60000 });
  expect((await page.locator(REPLAY).innerText()).includes('3D nicht verfügbar'), `${theme}: no 2D notice`);
  await shot(page, REPLAY, `replay-${theme}-zustand-2d.png`);

  // ---- ARCHIV: context loss -----------------------------------------------------------------
  const SCENE = `${ARCHIVE} [data-scene-ready]`;
  await page.goto(`${base}/?start=desktop&open=archive&quality=hoch&debug`, { waitUntil: 'load' });
  await page.waitForSelector(SCENE, { timeout: 120000 });
  await page.evaluate(() => window.__vault.launch('archive', { case: '2026-ITM-88492' }));
  const FOLDER = `${SCENE}[data-phase="folder"][data-file="2026-ITM-88492"]`;
  await page.waitForSelector(`${FOLDER}:not([data-busy])`, { timeout: 90000 });
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector(`${FOLDER}[data-page="2"]:not([data-busy])`, { timeout: 60000 });
  expect(await contextOf(page, ARCHIVE, 'lose'), `${theme}: archive has no WebGL context`);
  await page.waitForFunction(
    ({ win, text }) => document.querySelector(win)?.innerText.includes(text),
    { win: ARCHIVE, text: RESTORING },
    { timeout: 20000 },
  );
  await shot(page, ARCHIVE, `archiv-${theme}-kontextverlust.png`);
  await contextOf(page, ARCHIVE, 'restore');
  await page.waitForSelector(`${FOLDER}[data-page="2"]:not([data-busy])`, { timeout: 120000 });
  await page.waitForFunction(
    ({ win, text }) => !document.querySelector(win)?.innerText.includes(text),
    { win: ARCHIVE, text: RESTORING },
    { timeout: 30000 },
  );
  console.log(`[check] ${theme}: archive lost and restored its context, folder and page 2 kept`);

  // ---- REPLAY: context loss -----------------------------------------------------------------
  await page.evaluate(() => window.__vault.launch('replay', {}));
  await page.waitForSelector(`${REPLAY} [data-scene-ready]`, { timeout: 120000 });
  await page.evaluate(() => {
    window.__replay.seek(2020412);
    window.__replay.setCamera('drone', { target: 'SpielerX' });
  });
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => window.__replay.getState());
  expect(await contextOf(page, REPLAY, 'lose'), `${theme}: replay has no WebGL context`);
  await page.waitForFunction(
    ({ win, text }) => document.querySelector(win)?.innerText.includes(text),
    { win: REPLAY, text: RESTORING },
    { timeout: 20000 },
  );
  await shot(page, REPLAY, `replay-${theme}-kontextverlust.png`);
  await contextOf(page, REPLAY, 'restore');
  await page.waitForSelector(`${REPLAY} [data-scene-ready]`, { timeout: 120000 });
  await page.waitForFunction(
    ({ win, text }) => !document.querySelector(win)?.innerText.includes(text),
    { win: REPLAY, text: RESTORING },
    { timeout: 30000 },
  );
  const after = await page.evaluate(() => window.__replay.getState());
  expect(after.t === before.t, `${theme}: playhead moved from ${before.t} to ${after.t} after the restore`);
  expect(after.camera === before.camera, `${theme}: camera changed to ${after.camera} after the restore`);
  expect(after.target === before.target, `${theme}: target changed to ${after.target} after the restore`);
  console.log(`[check] ${theme}: replay lost and restored its context, playhead ${after.t} and camera kept`);
  await context.close();
}

// ---- reduced motion: the idle watercolor replay draws nothing --------------------------------
for (const reducedMotion of ['no-preference', 'reduce']) {
  const { context, page } = await newPage('watercolor', { reducedMotion });
  await page.goto(`${base}/?start=desktop&open=replay&quality=hoch&debug`, { waitUntil: 'load' });
  await page.waitForSelector(`${REPLAY} [data-scene-ready]`, { timeout: 120000 });
  await page.waitForTimeout(2000);
  const frames = () => page.evaluate(() => window.__gfx.info().replay?.frames ?? 0);
  const start = await frames();
  await page.waitForTimeout(3000);
  const drawn = (await frames()) - start;
  console.log(`[check] watercolor replay idle for 3 s, motion ${reducedMotion}: ${drawn} frames`);
  if (reducedMotion === 'reduce') expect(drawn === 0, `reduced motion: the idle replay drew ${drawn} frames`);
  else expect(drawn > 0, 'the idle watercolor replay does not animate its lines on twos');
  await context.close();
}

await browser.close();
if (problems.length) {
  console.error(`[check] FAIL\n${[...new Set(problems)].map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('[check] PASS');
