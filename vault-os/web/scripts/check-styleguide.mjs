#!/usr/bin/env node
// Stage 1 checks on /styleguide (PLAN 14, stage 1):
//   1. text contrast of at least 4.5:1 in all three themes (axe-core, rule color-contrast)
//   2. font size of at least 12 px (14 px in the pixel theme)
//   3. every sound test button plays without a console error
//   4. no sound clips: the peak of every recipe stays below 1.0
// Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright-core';
import { counts } from './lib/console.mjs';
import { measureContrast, measureFonts, MIN_FONT } from './lib/a11y.mjs';

const base = process.argv.includes('--base')
  ? process.argv[process.argv.indexOf('--base') + 1]
  : 'http://localhost:3000';
const THEMES = ['realistic', 'watercolor', 'pixel'];
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];

for (const theme of THEMES) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (counts(msg)) problems.push(`[${theme}] console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`[${theme}] page error: ${err.message}`));
  await page.goto(`${base}/styleguide`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  // 1. contrast. The skins of the components sit on ::before pseudo-elements, which axe cannot
  //    resolve, so the background is looked up here: the element itself, then its ::before.
  const axe = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  for (const violation of axe.violations) {
    for (const node of violation.nodes) problems.push(`[${theme}] contrast (axe): ${node.target.join(' ')}`);
  }
  const contrast = await measureContrast(page);
  for (const line of contrast.bad) problems.push(`[${theme}] contrast below 4.5:1: ${line}`);
  console.log(
    `[check] ${theme}: contrast ${contrast.bad.length ? 'FAILED' : 'ok'} (${contrast.checked} text nodes checked)`,
  );

  // 2. font sizes of all visible text
  const small = await measureFonts(page, MIN_FONT[theme]);
  for (const [where, size] of small)
    problems.push(`[${theme}] font below ${MIN_FONT[theme]} px: ${where} = ${size}px`);
  console.log(`[check] ${theme}: font sizes ${small.length ? 'FAILED' : 'ok'}`);

  // 3. sound buttons
  const buttons = page.locator('[data-sound]');
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    await buttons.nth(i).click();
    await page.waitForTimeout(40);
  }
  const state = await page.evaluate(() => window.__vaultAudio.ready);
  if (!state) problems.push(`[${theme}] audio context did not start after a click`);
  console.log(`[check] ${theme}: ${count} sound buttons played, context running: ${state}`);

  // 4. peaks (independent of the theme of the page, measured once)
  if (theme === 'realistic') {
    const peaks = await page.evaluate(() => window.__vaultAudio.measureAll());
    let max = 0;
    for (const p of peaks) {
      max = Math.max(max, p.peak);
      if (p.peak >= 1) problems.push(`sound ${p.id}/${p.theme} clips: peak ${p.peak.toFixed(3)}`);
      if (p.peak < 0.01) problems.push(`sound ${p.id}/${p.theme} is silent: peak ${p.peak.toFixed(4)}`);
    }
    // (Opus 5.5) Consistent levels (PLAN 7): the three recipes of a sound lie within 6 dB.
    const db = (v) => 20 * Math.log10(Math.max(v, 1e-6));
    const byId = new Map();
    for (const p of peaks) byId.set(p.id, [...(byId.get(p.id) ?? []), db(p.rms)]);
    let widest = { id: '', spread: 0 };
    for (const [id, levels] of byId) {
      const spread = Math.max(...levels) - Math.min(...levels);
      if (spread > widest.spread) widest = { id, spread };
      if (spread > 6)
        problems.push(`sound ${id}: levels differ by ${spread.toFixed(1)} dB across the themes`);
    }
    console.log(`[check] sounds: widest level spread ${widest.spread.toFixed(1)} dB (${widest.id})`);
    const loud = [...peaks]
      .sort((a, b) => b.peak - a.peak)
      .slice(0, 5)
      .map((p) => `${p.id}/${p.theme} ${p.peak.toFixed(2)}`);
    console.log(
      `[check] sounds: ${peaks.length} recipes, highest peak ${max.toFixed(3)} (loudest: ${loud.join(', ')})`,
    );
  }
  await context.close();
}
await browser.close();

if (problems.length) {
  console.error(`[check] ${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check] all stage 1 checks passed');
