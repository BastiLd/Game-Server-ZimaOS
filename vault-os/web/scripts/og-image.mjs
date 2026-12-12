#!/usr/bin/env node
// (Opus 5.5) Stage 10, B6: the preview picture for link previews. Shoots the desktop (with the
// windows ONLINE_TRACKER and DNA_SUCHE) in the
// theme Realistisch at 1920 × 1008, scales it to 1200 × 630 in the browser and writes
// public/og-image.png. Needs the dev server on http://localhost:3000 (or --base).
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argOf, launchBrowser } from './lib/browser.mjs';

const base = argOf('--base') ?? 'http://localhost:3000';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'og-image.png');
const LIMIT = 300 * 1024;

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1920, height: 1008 }, deviceScaleFactor: 1 });
await page.addInitScript(() => window.localStorage.setItem('vaultos.theme', 'realistic'));
await page.goto(`${base}/?start=desktop&theme=realistic&open=tracker,dna`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForSelector('[data-tray="clock"]');
// Two windows of the case, so the preview shows more than the wallpaper.
await page.waitForSelector('[data-window="dna"]');
await page.waitForTimeout(2500);
const shot = await page.screenshot({ type: 'png' });
// Scale with the canvas of a blank page; high quality smoothing.
const scaled = await page.evaluate(async (data) => {
  const img = new Image();
  img.src = `data:image/png;base64,${data}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, 1200, 630);
  return canvas.toDataURL('image/png').split(',')[1];
}, shot.toString('base64'));
await browser.close();
const bytes = Buffer.from(scaled, 'base64');
writeFileSync(OUT, bytes);
console.log(`[og-image] ${OUT} ${(bytes.length / 1024).toFixed(0)} KB`);
if (bytes.length > LIMIT) {
  console.error(`[og-image] larger than ${LIMIT / 1024} KB`);
  process.exit(1);
}
