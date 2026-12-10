import { chromium } from 'playwright-core';
import fs from 'node:fs';
const theme = process.argv[2]; const which = process.argv[3].split(',').map(Number); const out = process.argv[4] ?? '/tmp/pages';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
page.on('pageerror', (e) => console.log(String(e)));
await page.goto(`http://localhost:3000/styleguide/pages?only=${theme}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.querySelectorAll('[data-page-ready]').length === 11, null, { timeout: 30000 });
for (const i of which) {
  const url = await page.evaluate((n) => {
    const c = document.querySelectorAll('canvas')[n];
    if (c.width >= 1000) return c.toDataURL('image/png');
    const big = document.createElement('canvas'); big.width = c.width * 3; big.height = c.height * 3;
    const x = big.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, big.width, big.height); return big.toDataURL('image/png');
  }, i);
  fs.writeFileSync(`${out}/${theme}-${i}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
