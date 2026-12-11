// Frame-exact recorder for the VAULT-OS trailers, written by Claude Opus 5.5.
// The page runs on Playwright's fake clock: while a shot records, every frame advances the
// clock by exactly 1/FPS s and CSS animations are stepped to the same time, so the video is
// smooth even though the software renderer needs far longer than that per frame.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

export const FPS = 30;
export const W = 1920;
export const H = 1080;
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
const GL_ARGS = [
  '--no-sandbox',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

export async function launch() {
  return chromium.launch({ executablePath: CHROME, args: GL_ARGS });
}

/** New page at 1280x720 CSS px, rendered at 1.5x = 1920x1080, with the fake clock installed. */
export async function openPage(
  browser,
  { theme, base = 'http://localhost:3000', path = '/?start=desktop&quality=hoch&debug' },
) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.5,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => {
    if (!window.sessionStorage.getItem('rec')) {
      window.sessionStorage.setItem('rec', '1');
      window.localStorage.setItem('vaultos.theme', t);
    }
    // A visible arrow cursor: headless screenshots show none.
    const addCursor = () => {
      const c = document.createElement('div');
      c.id = '__rec-cursor';
      c.innerHTML =
        '<svg width="22" height="30" viewBox="0 0 11 15"><path d="M0.5 0.5v12.2l3-2.9 2 4.6 2-0.9-2-4.5h4.2z" fill="#fff" stroke="#000" stroke-width="1" stroke-linejoin="round"/></svg>';
      Object.assign(c.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        zIndex: '2147483647',
        pointerEvents: 'none',
        transform: 'translate(-100px,-100px)',
      });
      document.documentElement.appendChild(c);
      window.addEventListener(
        'mousemove',
        (e) => {
          c.style.transform = `translate(${e.clientX - 1}px, ${e.clientY - 1}px)`;
        },
        true,
      );
      window.__recCursor = (on) => {
        c.style.display = on ? '' : 'none';
      };
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addCursor);
    else addCursor();
    // Step CSS animations and transitions with the fake clock (see stepCss).
    window.__recCss = (now) => {
      for (const a of document.getAnimations()) {
        if (a.__recStart === undefined) {
          a.__recStart = now - (a.currentTime ?? 0);
          a.pause();
        }
        const t = now - a.__recStart;
        const end = a.effect?.getComputedTiming().endTime ?? 0;
        if (Number.isFinite(end) && t >= end) a.finish();
        else a.currentTime = t;
      }
    };
  }, theme);
  await context.clock.install({ time: new Date('2026-12-07T17:20:00+01:00') });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  page.on('pageerror', (err) => console.error(`[rec] page error: ${err.message}`));
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.clock.resume();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Starts an ffmpeg encoder for one shot; returns { write(buf), close() }. */
export function encoder(file) {
  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(FPS),
      '-c:v',
      'mjpeg',
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '12',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(FPS),
      file,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = new Promise((resolve, reject) =>
    ff.on('close', (code) => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve())),
  );
  return {
    write: (buf) =>
      new Promise((resolve) => (ff.stdin.write(buf) ? resolve() : ff.stdin.once('drain', resolve))),
    close: async () => {
      ff.stdin.end();
      await done;
    },
  };
}

/**
 * Records `seconds` of video into `file`. `cue(t, frame)` runs before each frame (t in s since
 * the shot began) and may drive the page; it is awaited.
 */
export async function record(page, file, seconds, cue = async () => {}) {
  const now0 = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now0 + 1000);
  const enc = encoder(file);
  const frames = Math.round(seconds * FPS);
  const t0 = Date.now();
  for (let i = 0; i < frames; i += 1) {
    await cue(i / FPS, i);
    await page.clock.runFor(1000 / FPS);
    await page.evaluate(() => window.__recCss(performance.now()));
    await enc.write(await page.screenshot({ type: 'jpeg', quality: 94 }));
  }
  await enc.close();
  await page.clock.resume();
  console.log(`[rec] ${file}: ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

/** Lets fake time run in real time until the selector is there (setup between shots). */
export async function until(page, selector, timeout = 120000) {
  await page.clock.resume();
  await page.waitForSelector(selector, { timeout, state: 'attached' });
}
