import { chromium } from 'playwright-core';
const out = process.argv[2] ?? '/tmp/pages';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const theme of ['realistic', 'watercolor', 'pixel']) {
  const page = await browser.newPage({ viewport: { width: 1680, height: 2000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:3000/styleguide/pages?only=${theme}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('[data-page-ready]').length === 11, null, { timeout: 30000 });
  await page.screenshot({ path: `${out}/pages-${theme}.png`, fullPage: true });
  console.log(theme, errors.length ? errors : 'ok');
  await page.close();
}
await browser.close();
