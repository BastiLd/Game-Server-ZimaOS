#!/usr/bin/env node
// The eleven page types of the archive (PLAN 10.6) as drawn for the 3D sheets, one picture
// per theme: docs/screenshots/pages-<theme>.png (or the folder given as first argument).
// Needs a running dev server on http://localhost:3000.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const out =
  process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'screenshots');
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
for (const theme of ['realistic', 'watercolor', 'pixel']) {
  const page = await browser.newPage({ viewport: { width: 1680, height: 2000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:3000/styleguide/pages?only=${theme}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('[data-page-ready]').length === 11, null, {
    timeout: 30000,
  });
  await page.screenshot({ path: `${out}/pages-${theme}.png`, fullPage: true });
  console.log(theme, errors.length ? errors : 'ok');
  await page.close();
}
await browser.close();
