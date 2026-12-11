#!/usr/bin/env node
// Stage 7 check (PLAN 12.10), written by Claude Opus 5.5: the route /styleguide/gfx. For each
// theme it waits for the sample canvas, stores docs/screenshots/gfx-<theme>.png, checks the
// EGA share of the pixel canvas (at least 98 %) and moves one slider to see that the chain
// takes the value. Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { counts } from './lib/console.mjs';
import { writePng } from './lib/png.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const themes = (arg('--themes') ?? 'realistic,watercolor,pixel').split(',');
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

/** One slider per theme that must visibly change the picture. */
const PROBE = {
  realistic: { key: 'exposure', value: 2.4 },
  watercolor: { key: 'posterizeLevels', value: 2 },
  pixel: { key: 'pixelFactor', value: 6 },
};

const EGA = [
  '000000',
  '0000AA',
  '00AA00',
  '00AAAA',
  'AA0000',
  'AA00AA',
  'AA5500',
  'AAAAAA',
  '555555',
  '5555FF',
  '55FF55',
  '55FFFF',
  'FF5555',
  'FF55FF',
  'FFFF55',
  'FFFFFF',
];

/** Width, height, mean brightness and EGA share of the canvas picture. */
const measure = (page, theme) =>
  page.evaluate(
    ({ theme, ega }) => {
      const canvas = document.querySelector(`[data-gfx-canvas="${theme}"] canvas`);
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
      const palette = new Set(ega.map((h) => parseInt(h, 16)));
      let hit = 0;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (palette.has((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])) hit += 1;
        sum += data[i] + data[i + 1] + data[i + 2];
      }
      const n = data.length / 4;
      return { width: canvas.width, height: canvas.height, mean: sum / n / 3, ega: hit / n };
    },
    { theme, ega: EGA },
  );

/** Moves a range input the way a user does, so React sees the change. */
const slide = (page, theme, key, value) =>
  page.evaluate(
    ({ theme, key, value }) => {
      const input = document.querySelector(`[data-theme-block="${theme}"] [data-gfx-param="${key}"]`);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, String(value));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    { theme, key, value },
  );

for (const theme of themes) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 640 }, locale: 'de-DE' });
  const page = await context.newPage();
  page.setDefaultTimeout(90000);
  page.on('console', (msg) => {
    if (counts(msg)) fail(`${theme}: console.${msg.type()}: ${msg.text().slice(0, 300)}`);
  });
  page.on('pageerror', (err) => fail(`${theme}: page error: ${err.message}`));
  await page.goto(`${base}/styleguide/gfx/?debug&only=${theme}`, { waitUntil: 'load' });
  await page.waitForSelector(`[data-gfx-canvas="${theme}"][data-gfx-ready="true"]`, { timeout: 120000 });
  await page.waitForTimeout(800);
  const before = await measure(page, theme);
  const section = page.locator(`[data-theme-block="${theme}"]`);
  await writePng(join(OUT, `gfx-${theme}.png`), await section.screenshot());
  console.log(
    `[check] ${theme}: canvas ${before.width}×${before.height}, mean ${before.mean.toFixed(1)}, EGA ${(before.ega * 100).toFixed(2)} %`,
  );
  if (theme === 'pixel')
    expect(before.ega >= 0.98, `pixel: only ${(before.ega * 100).toFixed(1)} % EGA colours`);
  expect(before.mean > 8, `${theme}: the canvas is almost black (mean ${before.mean.toFixed(1)})`);

  const probe = PROBE[theme];
  await slide(page, theme, probe.key, probe.value);
  await page.waitForTimeout(1500);
  const after = await measure(page, theme);
  const changed = after.width !== before.width || Math.abs(after.mean - before.mean) > 3;
  console.log(
    `[check] ${theme}: ${probe.key} = ${probe.value}: canvas ${after.width}×${after.height}, mean ${after.mean.toFixed(1)}`,
  );
  expect(changed, `${theme}: slider ${probe.key} did not change the picture`);
  if (theme === 'pixel')
    expect(after.ega >= 0.98, `pixel after slider: only ${(after.ega * 100).toFixed(1)} % EGA`);
  await page.getByRole('button', { name: 'Zurücksetzen' }).click();
  await page.waitForTimeout(1500);
  const reset = await measure(page, theme);
  expect(
    reset.width === before.width && Math.abs(reset.mean - before.mean) < 3,
    `${theme}: reset did not restore the picture (mean ${reset.mean.toFixed(1)} vs ${before.mean.toFixed(1)})`,
  );
  await context.close();
}

await browser.close();
if (problems.length) {
  console.error(`[check] FAIL\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('[check] PASS');
