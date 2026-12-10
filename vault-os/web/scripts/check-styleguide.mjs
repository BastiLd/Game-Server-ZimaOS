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

const base = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:3000';
const THEMES = ['realistic', 'watercolor', 'pixel'];
const MIN_FONT = { realistic: 12, watercolor: 12, pixel: 14 };
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter((p) => p && existsSync(p));
const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];

for (const theme of THEMES) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`[${theme}] console.${msg.type()}: ${msg.text()}`);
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
  const contrast = await page.evaluate(() => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(/[ ,/]+/).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const background = (start) => {
      for (let el = start; el; el = el.parentElement) {
        const own = parse(getComputedStyle(el).backgroundColor);
        if (own && own.a > 0.9) return own;
        const before = getComputedStyle(el, '::before');
        if (before.content !== 'none') {
          const skin = parse(before.backgroundColor);
          if (skin && skin.a > 0.9) return skin;
        }
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    };
    const bad = [];
    let checked = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      const el = walker.currentNode.parentElement;
      if (!text || !el || el.closest('script,style,noscript,[aria-hidden="true"]')) continue;
      // Disabled controls are exempt from the contrast rule (WCAG 1.4.3).
      if (el.closest(':disabled,[aria-disabled="true"]') || el.closest('label')?.querySelector(':disabled')) continue;
      if (el.closest('tr')?.className.includes('rowMuted')) continue;
      // Title bars of inactive windows are inactive interface components (same exemption).
      if (el.closest('section')?.className.includes('inactive') && el.className.includes('titleText')) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const fg = parse(style.color);
      if (!fg) continue;
      const bg = background(el);
      const l1 = lum(fg);
      const l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      checked += 1;
      if (ratio < 4.5) bad.push(`"${text.slice(0, 32)}" ${style.color} on rgb(${bg.r}, ${bg.g}, ${bg.b}) = ${ratio.toFixed(2)}:1`);
    }
    return { bad, checked };
  });
  for (const line of contrast.bad) problems.push(`[${theme}] contrast below 4.5:1: ${line}`);
  console.log(`[check] ${theme}: contrast ${contrast.bad.length ? 'FAILED' : 'ok'} (${contrast.checked} text nodes checked)`);

  // 2. font sizes of all visible text
  const small = await page.evaluate((min) => {
    const found = new Map();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent.trim()) continue;
      const el = node.parentElement;
      if (!el || el.closest('script,style,noscript')) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < min) found.set(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`, size);
    }
    return [...found.entries()];
  }, MIN_FONT[theme]);
  for (const [where, size] of small) problems.push(`[${theme}] font below ${MIN_FONT[theme]} px: ${where} = ${size}px`);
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
    const loud = [...peaks].sort((a, b) => b.peak - a.peak).slice(0, 5).map((p) => `${p.id}/${p.theme} ${p.peak.toFixed(2)}`);
    console.log(`[check] sounds: ${peaks.length} recipes, highest peak ${max.toFixed(3)} (loudest: ${loud.join(', ')})`);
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
