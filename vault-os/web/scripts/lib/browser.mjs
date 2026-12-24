// (Opus 5.5) Browser start for the stage 10 scripts, the same order as shoot.mjs: the
// Playwright Chromium first, then a system Chrome or Chromium; software GL for WebGL.
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

export const GL_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--no-sandbox',
];
const SYSTEM_BROWSERS = [
  process.env.CHROME_PATH,
  '/opt/pw-browsers/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

/** `scrollbars`: Playwright hides scrollbars; with them the page is laid out as on a real screen. */
export async function launchBrowser({ scrollbars = false } = {}) {
  const more = scrollbars ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {};
  try {
    return await chromium.launch({ args: GL_ARGS, ...more });
  } catch {
    for (const executablePath of SYSTEM_BROWSERS) {
      if (existsSync(executablePath)) return chromium.launch({ executablePath, args: GL_ARGS, ...more });
    }
    throw new Error('No Chromium found. Run `npx playwright install chromium` or set CHROME_PATH.');
  }
}

/** Value of a `--name value` argument, or null. */
export const argOf = (name) =>
  process.argv.includes(name) ? (process.argv[process.argv.indexOf(name) + 1] ?? null) : null;

/**
 * (Opus 5.5) Stage 10: the alpha notice opens once per visitor over the login screen. Scripts
 * that go through the real login read it like a visitor and close it with Enter.
 */
export async function closeAlphaNotice(page) {
  await page.waitForSelector('[data-alpha-notice]', { timeout: 10000 });
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-alpha-notice]', { state: 'detached' });
}
