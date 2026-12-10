#!/usr/bin/env node
// Screenshot and console check for one route in all themes (PLAN 14.3).
//
//   npm run shoot -- --route / --name start
//   npm run shoot -- --route /styleguide --name styleguide --themes realistic,pixel --full
//   npm run shoot -- --route / --name archive --script scripts/steps/archive.mjs
//
// Options
//   --route <path>      route to open (default /)
//   --name <name>       file name stem, saved as docs/screenshots/<name>-<theme>.png
//   --themes <a,b,c>    default: realistic,watercolor,pixel
//   --base <url>        server to use (default http://localhost:3000); when nothing
//                       answers there, the script starts `next dev` itself and stops it again
//   --script <file>     ES module with `export default async (page, ctx) => {}` that runs before
//                       the picture; ctx = { theme, shot(suffix) } for additional pictures
//   --wait <ms>         extra settle time before the picture (default 400)
//   --wait-for <sel>    wait for a selector before the picture
//   --viewport <WxH>    default 1440x900
//   --full              capture the full page instead of the viewport
//   --reduced-motion    emulate prefers-reduced-motion: reduce (default: no-preference)
//   --allow-warnings    do not fail on console warnings (errors still fail)
//
// Exit code 1 when a console error or warning, a page error or a request to a
// host other than localhost was seen.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { writePng } from './lib/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(HERE, '..');
const OUT_DIR = path.resolve(WEB_ROOT, '..', 'docs', 'screenshots');
const ALL_THEMES = ['realistic', 'watercolor', 'pixel'];
// Software GL so WebGL scenes render without a GPU (PLAN 12.10).
const GL_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--no-sandbox',
];
const SYSTEM_BROWSERS = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function parseArgs(argv) {
  const args = {
    route: '/',
    name: 'shot',
    themes: ALL_THEMES,
    base: 'http://localhost:3000',
    wait: 400,
    viewport: '1440x900',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith('--')) continue;
    const name = key.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[name] = true;
    else {
      args[name] = next;
      i += 1;
    }
  }
  if (typeof args.themes === 'string')
    args.themes = args.themes
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  args.wait = Number(args.wait);
  return args;
}

async function isUp(base) {
  try {
    const res = await fetch(base, { signal: AbortSignal.timeout(2500) });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function ensureServer(base) {
  if (await isUp(base)) return null;
  const port = new URL(base).port || '3000';
  console.log(`[shoot] no server at ${base}, starting next dev on port ${port} ...`);
  const child = spawn('npx', ['next', 'dev', '-p', port], { cwd: WEB_ROOT, stdio: 'ignore', detached: true });
  for (let i = 0; i < 90; i += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await isUp(base)) return child;
  }
  process.kill(-child.pid);
  throw new Error('dev server did not start within 90 s');
}

async function launch() {
  try {
    return await chromium.launch({ args: GL_ARGS });
  } catch {
    for (const executablePath of SYSTEM_BROWSERS) {
      if (existsSync(executablePath)) return chromium.launch({ executablePath, args: GL_ARGS });
    }
    throw new Error('No Chromium found. Run `npx playwright install chromium` or set CHROME_PATH.');
  }
}

const isLocal = (url) => {
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) return true;
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch {
    return false;
  }
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [width, height] = String(args.viewport).split('x').map(Number);
  mkdirSync(OUT_DIR, { recursive: true });
  const server = await ensureServer(args.base);
  const browser = await launch();
  const findings = [];
  const userScript = args.script
    ? (await import(pathToFileURL(path.resolve(process.cwd(), args.script)).href)).default
    : null;

  try {
    for (const theme of args.themes) {
      const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 1,
        locale: 'de-DE',
        timezoneId: 'Europe/Berlin',
        reducedMotion: args.reducedMotion ? 'reduce' : 'no-preference',
      });
      // The theme is stored before the app starts, so the first paint is already right.
      await context.addInitScript((t) => {
        try {
          window.localStorage.setItem('vaultos.theme', t);
        } catch {
          /* storage may be unavailable */
        }
        window.__VAULT_SHOOT__ = true;
      }, theme);
      const page = await context.newPage();
      page.on('console', (msg) => {
        const type = msg.type();
        if (type === 'error' || (type === 'warning' && !args.allowWarnings))
          findings.push(`[${theme}] console.${type}: ${msg.text()}`);
      });
      page.on('pageerror', (err) => findings.push(`[${theme}] page error: ${err.message}`));
      page.on('request', (req) => {
        if (!isLocal(req.url())) findings.push(`[${theme}] external request: ${req.url()}`);
      });

      const url = new URL(args.route, args.base).href;
      // networkidle: the page is hydrated before anything is measured or pictured
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.evaluate(() => document.fonts.ready);
      const shot = async (suffix = '') => {
        const file = path.join(OUT_DIR, `${args.name}${suffix ? `-${suffix}` : ''}-${theme}.png`);
        const png = await page.screenshot({ fullPage: Boolean(args.full), caret: 'initial' });
        await writePng(file, png);
        console.log(`[shoot] ${path.relative(path.resolve(WEB_ROOT, '..'), file)}`);
      };
      if (args.waitFor) await page.waitForSelector(String(args.waitFor), { timeout: 20000 });
      if (userScript) await userScript(page, { theme, shot, args });
      await page.waitForTimeout(args.wait);
      await shot();
      await context.close();
    }
  } finally {
    await browser.close();
    if (server) process.kill(-server.pid);
  }

  if (findings.length) {
    console.error(`[shoot] ${findings.length} finding(s):`);
    for (const f of [...new Set(findings)]) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log('[shoot] no findings');
}

main().catch((err) => {
  console.error(`[shoot] failed: ${err.message}`);
  process.exit(1);
});
