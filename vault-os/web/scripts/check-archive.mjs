#!/usr/bin/env node
// Stage 5 checks (PLAN 10.8), written by Claude Opus 5.5: the 3D archive in all three themes.
// Shoots the seven states of 10.8 to docs/screenshots/archiv-<theme>-<zustand>.png, walks
// through drawers, PIN gate, search, flipping, reading, reader, PDF export and replay button,
// counts the 37 folders and keeps the draw calls at "Hoch" under 120. In the first theme it
// also turns every page of the main files, runs 30 quick open/close cycles (memory must not
// grow), tries the quality levels, minimising and a theme switch with an open folder.
// (Opus 5.5) In every theme the witness radar on page 5 must show all its rows on the sheet.
// (Opus 5.5) Section "hover" (scripts/lib/archive-hover.mjs) moves the real mouse over the
// folders of all four drawers, frame by frame: selection, lift, flicker, hit map, clicks.
// Needs a running dev server on http://localhost:3000 (or --base); `window.__archive` exists
// only in development.
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { hoverSection } from './lib/archive-hover.mjs';
import { counts } from './lib/console.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const THEMES = (arg('--themes')?.split(',') ?? ['realistic', 'watercolor', 'pixel']).filter(Boolean);
const ONLY = arg('--only')?.split(',') ?? null;
/** (Opus 5.5) Only these drawers in the section "hover" (quick runs while tuning). */
const DRAWER_IDS = arg('--drawers')?.split(',') ?? null;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'screenshots');
mkdirSync(OUT, { recursive: true });

const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const args = [
  '--no-sandbox',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--js-flags=--expose-gc',
];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];
const NOT_AVAILABLE = 'Diese Funktion ist in der Vorschau nicht verfügbar.';
const MAX_CALLS = 120;
const WIN = '[data-window="archive"]';
const SCENE = `${WIN} [data-scene-ready]`;
const run = (name) => !ONLY || ONLY.includes(name);

for (const [index, theme] of THEMES.entries()) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const fail = (message) => problems.push(`[${theme}] ${message}`);
  const expect = (condition, message) => {
    if (!condition) fail(message);
  };
  page.on('console', (msg) => {
    if (!counts(msg)) return;
    fail(`console.${msg.type()}: ${msg.text().slice(0, 300)}`);
  });
  page.on('pageerror', (err) => fail(`page error: ${err.message}`));

  let maxCalls = 0;
  const attr = (name) => page.getAttribute(SCENE, name);
  const idle = async (attrs = '') => {
    await page.waitForSelector(`${SCENE}${attrs}:not([data-busy])`, { timeout: 60000 });
    // One more drawn frame after the last movement.
    await page.waitForTimeout(500);
  };
  const calls = async (where) => {
    const info = await page.evaluate(() => window.__gfx?.info().archive ?? null);
    if (!info) return fail(`${where}: window.__gfx has no archive canvas`);
    maxCalls = Math.max(maxCalls, info.calls);
    expect(info.calls <= MAX_CALLS, `${where}: ${info.calls} draw calls (budget ${MAX_CALLS})`);
  };
  const shot = async (state) => {
    await calls(state);
    await page.locator(WIN).screenshot({ path: join(OUT, `archiv-${theme}-${state}.png`) });
  };
  const open = async (query = '') => {
    await page.goto(`${base}/?start=desktop&open=archive&quality=hoch&debug${query}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector(SCENE, { timeout: 120000 });
    await idle();
  };
  const enterPin = async () => {
    await page.waitForSelector('[data-pin="true"]');
    await page.keyboard.type('2580');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  };
  const openDrawer = async (id, pin = false) => {
    await page.focus(`${WIN} [data-key-drawer="${id}"]`);
    await page.keyboard.press('Enter');
    if (pin) await enterPin();
    await idle(`[data-phase="drawer"][data-drawer="${id}"]`);
  };
  /** Escape, one level at a time, until the overview; each press must change something. */
  const toOverview = async () => {
    for (let i = 0; i < 6 && (await attr('data-phase')) !== 'overview'; i += 1) {
      const before = `${await attr('data-phase')}|${await attr('data-reading')}`;
      await page.focus(`${WIN} [data-archive-level]`);
      await page.keyboard.press('Escape');
      await page
        .waitForFunction(
          ([selector, was]) => {
            const el = document.querySelector(selector);
            if (!el || el.hasAttribute('data-busy')) return false;
            return `${el.getAttribute('data-phase')}|${el.getAttribute('data-reading')}` !== was;
          },
          [SCENE, before],
          { timeout: 30000 },
        )
        .catch(() => {});
      await idle();
    }
    expect((await attr('data-phase')) === 'overview', 'Escape does not lead back to the overview');
  };
  /** Opens a case file the way the other windows do (`openCase`). */
  const openCase = async (id) => {
    await open();
    await page.evaluate((caseId) => window.__vault.launch('archive', { case: caseId }), id);
    // Files in PERSONEN and LOCKDOWN ask for the PIN first.
    const first = await Promise.race([
      page.waitForSelector('[data-pin="true"]', { timeout: 60000 }).then(() => 'pin'),
      page
        .waitForSelector(`${SCENE}[data-phase="folder"][data-file="${id}"]`, { timeout: 60000 })
        .then(() => 'open'),
    ]);
    if (first === 'pin') await enterPin();
    await idle(`[data-phase="folder"][data-file="${id}"]`);
  };
  const searchFor = async (text) => {
    const input = page.locator(`${WIN} input[data-archive-search]`);
    await input.fill(text);
    await input.press('Enter');
  };
  const section = async (name, body) => {
    if (!run(name)) return;
    try {
      await body();
    } catch (err) {
      fail(`${name}: stopped: ${String(err.message).split('\n')[0]}`);
      await page.keyboard.press('Escape').catch(() => {});
    }
  };

  await section('walk', async () => {
    await open();
    expect((await attr('data-level')) === 'high', `level is ${await attr('data-level')}, not high`);
    await shot('uebersicht');

    await openDrawer('2026');
    await shot('schublade-2026');

    await page.focus(`${WIN} [data-key-folder="2026-ITM-88492"]`);
    await page.waitForSelector(`${SCENE}[data-hover="2026-ITM-88492"]`);
    await page.waitForTimeout(400);
    const tip = await page.locator(`${WIN} [role="tooltip"]`).innerText();
    expect(tip.includes('2026-ITM-88492') && tip.includes('07.12.2026'), `tooltip shows "${tip}"`);
    await shot('ordner-hover');

    await page.keyboard.press('Enter');
    await idle('[data-phase="folder"][data-file="2026-ITM-88492"][data-page="1"]');
    // The stamp lands on the first opening of the session.
    await page.waitForFunction(() => window.__archive?.debug().stamp === 1);
    await page.waitForTimeout(400);
    await shot('ordner-offen');

    // A picture in the middle of a page turn: freeze the clock as soon as the sheet is up.
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(
      () => {
        const value = window.__archive?.debug()['flip:0'] ?? 0;
        if (value < 0.3) return false;
        window.__archive.timeScale = 0;
        return true;
      },
      null,
      { polling: 'raf' },
    );
    await page.waitForTimeout(600);
    await shot('blaettern');
    await page.evaluate(() => {
      window.__archive.timeScale = 1;
    });
    await idle('[data-page="2"]');

    for (const next of [3, 4, 5]) {
      await page.keyboard.press('ArrowRight');
      await idle(`[data-page="${next}"]`);
    }
    // (Opus 5.5) Page 5 is the witness radar: every witness row must be on the sheet itself,
    // none may be left to the reading mode (C3 keeps the pixel font, so the layout has to fit).
    const omissions = await page.evaluate(() => window.__archive.omissions());
    expect(
      omissions[`${theme}:5`] === 0,
      `page 5 leaves ${omissions[`${theme}:5`] ?? 'unknown'} witness rows to the reading mode`,
    );
    await page.locator(WIN).getByRole('button', { name: 'Lupe', exact: true }).click();
    await idle('[data-reading]');
    await shot('seite5-lesen');

    await page.locator(WIN).getByRole('button', { name: 'Lesemodus (Text)', exact: true }).click();
    const reader = page.locator(`${WIN} section[aria-label="Lesemodus (Text)"]`);
    await reader.waitFor();
    expect((await reader.innerText()).includes('Zeugen-Radar'), 'reader does not show page 5');
    await page.keyboard.press('Escape');
    await reader.waitFor({ state: 'detached' });

    // File menu: PDF export is not part of the preview.
    await page.locator(WIN).getByRole('menuitem', { name: 'Datei', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Akte exportieren (PDF)' }).click();
    await page.waitForSelector('[data-modal="true"]');
    expect(
      (await page.locator('[data-modal="true"]').innerText()).includes(NOT_AVAILABLE),
      'PDF export: no dialog',
    );
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-modal="true"]', { state: 'detached' });

    await toOverview();
  });

  await section('search', async () => {
    if ((await page.$(SCENE)) === null) await open();
    await searchFor('88492');
    await idle('[data-phase="drawer"][data-drawer="2026"][data-highlight="2026-ITM-88492"]');
    await page.waitForTimeout(300);
    await shot('suche-88492');
    // Enter on the glowing hit opens it.
    await page.locator(`${WIN} input[data-archive-search]`).press('Enter');
    await idle('[data-phase="folder"][data-file="2026-ITM-88492"]');
    await toOverview();

    await searchFor('ZZZ-00000');
    const status = page.locator(`${WIN} [role="status"]`);
    await page.waitForFunction((el) => el.textContent.trim().length > 0, await status.elementHandle());
    const invalid = await page.getAttribute(`${WIN} input[data-archive-search]`, 'aria-invalid');
    expect(invalid === 'true', 'search without a hit does not mark the field');
    await page.locator(`${WIN} input[data-archive-search]`).fill('');
  });

  await section('drawers', async () => {
    if ((await page.$(SCENE)) === null) await open();
    let total = 0;
    for (const [id, pin] of [
      ['2025', false],
      ['2026', false],
      ['personen', true],
      ['lockdown', true],
    ]) {
      await openDrawer(id, pin);
      const count = await page.locator(`${WIN} [data-key-folder]`).count();
      expect(count > 0, `drawer ${id} shows no folders`);
      total += count;
    }
    expect(total === 37, `${total} folders reachable, expected 37`);
    // The PIN is asked once per session and drawer.
    await openDrawer('personen');
    await toOverview();
  });

  await section('hover', async () => {
    await hoverSection(page, {
      base,
      theme,
      fail,
      expect,
      drawers: DRAWER_IDS,
      report: (line) => console.log(`[check] ${theme}: ${line}`),
    });
  });

  await section('replay', async () => {
    await openCase('2026-ITM-88492');
    await page.click(`${WIN} [data-replay-button]`);
    await page.waitForSelector('[data-progress="true"]');
    await page.waitForSelector('[data-window="replay"]', { timeout: 15000 });
  });

  if (index === 0) {
    await section('pages', async () => {
      await open();
      const mains = await page.evaluate(() =>
        window.__archive.deps.files.filter((file) => file.main).map((file) => [file.id, file.pages.length]),
      );
      expect(mains.length >= 4, `${mains.length} main files`);
      for (const [id, total] of mains) {
        await openCase(id);
        for (let next = 2; next <= total; next += 1) {
          await page.keyboard.press('ArrowRight');
          await idle(`[data-page="${next}"]`);
        }
        await calls(`${id} last page`);
      }
    });

    await section('cycles', async () => {
      await open();
      await openDrawer('2026');
      const ids = await page
        .locator(`${WIN} [data-key-folder]`)
        .evaluateAll((els) => els.slice(0, 6).map((el) => el.getAttribute('data-key-folder')));
      const measure = () =>
        page.evaluate(() => {
          window.gc?.();
          const info = window.__gfx.info().archive;
          return {
            heap: performance.memory?.usedJSHeapSize ?? 0,
            textures: info.textures,
            geometries: info.geometries,
          };
        });
      // Warm-up: every folder once, so the page cache is filled.
      await page.evaluate(async (list) => {
        for (const id of list) {
          await window.__archive.openFolder(id);
          await window.__archive.closeFolder();
        }
      }, ids);
      await idle();
      const before = await measure();
      await page.evaluate(async (list) => {
        window.__archive.timeScale = 3;
        for (let i = 0; i < 30; i += 1) {
          await window.__archive.openFolder(list[i % list.length]);
          await window.__archive.closeFolder();
        }
        window.__archive.timeScale = 1;
      }, ids);
      await idle('[data-phase="drawer"]');
      const after = await measure();
      expect(
        after.textures <= before.textures + 2,
        `textures grew from ${before.textures} to ${after.textures}`,
      );
      expect(
        after.geometries <= before.geometries + 2,
        `geometries grew from ${before.geometries} to ${after.geometries}`,
      );
      if (before.heap > 0)
        expect(
          after.heap < before.heap * 1.25,
          `heap grew from ${(before.heap / 1e6).toFixed(1)} MB to ${(after.heap / 1e6).toFixed(1)} MB`,
        );
      console.log(
        `[check] ${theme}: 30 cycles, textures ${before.textures}→${after.textures}, geometries ${before.geometries}→${after.geometries}, heap ${(before.heap / 1e6).toFixed(1)}→${(after.heap / 1e6).toFixed(1)} MB`,
      );
    });

    await section('quality', async () => {
      await page.goto(`${base}/?start=desktop&open=archive&quality=aus`, { waitUntil: 'load' });
      await page.waitForSelector(`${WIN} [data-archive-list]`);
      expect(
        (await page.locator(WIN).innerText()).includes('3D ist auf diesem Gerät nicht verfügbar.'),
        'quality "aus": no notice',
      );
      expect((await page.$(`${WIN} canvas`)) === null, 'quality "aus" still has a canvas');
      for (const [query, level] of [
        ['niedrig', 'low'],
        ['mittel', 'medium'],
      ]) {
        await page.goto(`${base}/?start=desktop&open=archive&quality=${query}&debug`, { waitUntil: 'load' });
        await page.waitForSelector(SCENE, { timeout: 120000 });
        await page.evaluate(() => window.__vault.launch('archive', { case: '2026-ITM-88492' }));
        await idle(`[data-level="${level}"][data-phase="folder"]`);
        await page.keyboard.press('ArrowRight');
        await idle('[data-page="2"]');
        await calls(`quality ${query}`);
      }
    });

    await section('minimise', async () => {
      await open();
      await searchFor('88492');
      await idle('[data-highlight="2026-ITM-88492"]');
      // The glow pulses, so the scene draws all the time; minimised it must stop.
      const count = (ms) =>
        page.evaluate(async (wait) => {
          const controller = window.__archive;
          let frames = 0;
          const original = controller.frame.bind(controller);
          controller.frame = (delta) => {
            frames += 1;
            return original(delta);
          };
          await new Promise((resolve) => setTimeout(resolve, wait));
          controller.frame = original;
          return frames;
        }, ms);
      const shown = await count(1500);
      expect(shown > 0, 'pulsing glow draws no frames');
      await page.click(`${WIN} button[aria-label="Minimieren"]:visible`);
      await page.waitForTimeout(400);
      const hidden = await count(1500);
      expect(hidden === 0, `minimised archive still draws (${hidden} frames)`);
      await page.click('[data-task="archive"]');
      await page.waitForTimeout(400);
    });

    await section('theme', async () => {
      await openCase('2026-ITM-88492');
      for (const next of ['watercolor', 'pixel', theme]) {
        await page.click(`[data-theme-button="${next}"]`);
        await page.waitForFunction((t) => window.__gfx?.theme().archive === t, next);
        await idle('[data-phase="folder"][data-file="2026-ITM-88492"]');
      }
    });
  }

  await context.close();
  console.log(`[check] ${theme}: archive ok, max ${maxCalls} draw calls at Hoch`);
}

await browser.close();
if (problems.length) {
  console.error(`[check] ${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check] all stage 5 checks passed');
