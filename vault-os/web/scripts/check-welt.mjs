#!/usr/bin/env node
// (Opus 5.5) Round after stage 10, part C: the crime scene as text. Per theme REPLAY.exe opens
// with the demo scene file (built in the worker from the important chunks), the WELT tab
// shows the file, and "3D-Welt erstellen" builds again with another selection: "Alle", then
// "Radius 1", then the important chunks. The triangles must fall with a smaller selection,
// the frame stays within the budget of PLAN 12.8 at "Hoch", the progress shows chunks and
// triangles, and nothing reaches the console. Then the case wizard ([3D-TATORT-REPLAY
// GENERIEREN] in ARCHIV_2026) makes its snapshot, shows size and chunk columns and opens the
// replay with that file. Pictures of the WELT tab: docs/screenshots/welt-panel-<theme>.png.
// Needs the dev server on http://localhost:3000 (or --base); the hooks exist only there.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argOf, launchBrowser } from './lib/browser.mjs';
import { counts } from './lib/console.mjs';

const base = argOf('--base') ?? 'http://localhost:3000';
const THEMES = (argOf('--themes') ?? 'realistic,watercolor,pixel').split(',').filter(Boolean);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'screenshots');
mkdirSync(OUT, { recursive: true });
const WIN = '[data-window="replay"]';
const READY = `${WIN} [data-scene-ready]`;
const BUDGET = { triangles: 150_000, calls: 250 };

const browser = await launchBrowser();
const problems = [];

for (const theme of THEMES) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const fail = (message) => problems.push(`[${theme}] ${message}`);
  const expect = (condition, message) => {
    if (!condition) fail(message);
  };
  page.on('console', (msg) => {
    if (counts(msg)) fail(`console.${msg.type()}: ${msg.text().slice(0, 300)}`);
  });
  page.on('pageerror', (err) => fail(`page error: ${err.message}`));
  const world = () => page.evaluate(() => window.__replay.world());
  const generation = async () => (await world()).generation;

  /** Picks a selection in the WELT tab and builds; returns the report of the new world. */
  const build = async (mode) => {
    const before = await generation();
    await page.click(`${WIN} label:has([data-world-mode="${mode}"])`);
    await page.click(`${WIN} [data-world-build]`);
    await page.waitForFunction((n) => window.__replay.world().generation > n, before, { timeout: 120000 });
    await page.waitForSelector(READY);
    await page.waitForSelector(`${WIN} [data-world-status="ready"]`);
    const state = await world();
    const info = await page.evaluate(() => window.__gfx?.info().replay ?? null);
    return { report: state.report, selection: state.selection, info };
  };

  let step = 'open';
  try {
    await page.goto(`${base}/?start=desktop&open=replay&quality=hoch&debug`, { waitUntil: 'load' });
    await page.waitForSelector(READY, { timeout: 180000 });
    const first = await world();
    expect(first.status === 'ready', `world status on opening is ${first.status} (${first.error})`);
    expect(first.selection?.mode === 'important', `opening builds ${JSON.stringify(first.selection)}`);
    expect(first.info?.chunks === 25 && first.info?.bytes > 0, `file info ${JSON.stringify(first.info)}`);
    expect(first.report?.unknown === 0, `${first.report?.unknown} unknown blocks in the demo scene`);

    step = 'tab';
    await page.getByRole('tab', { name: 'Welt', exact: true }).click();
    await page.waitForSelector(`${WIN} [data-world-panel]`);
    const file = await page.textContent(`${WIN} [data-world-file]`);
    expect(file?.trim() === 'tatort-demo.vaultscene.json', `file name in WELT is "${file}"`);
    const modes = await page.$$eval(`${WIN} [data-world-mode]`, (inputs) =>
      inputs.map((input) => input.getAttribute('data-world-mode')),
    );
    expect(
      modes.join(',') === 'important,radius-1,all',
      `selections ${modes.join(',')} (radius 2 and more cover the whole demo file and are left out)`,
    );
    // The progress bar shows up while building (watched by a MutationObserver).
    await page.evaluate(() => {
      window.__weltProgress = [];
      new MutationObserver(() => {
        const bar = document.querySelector('[data-world-progress]');
        if (bar) window.__weltProgress.push(bar.textContent);
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });

    step = 'all';
    const all = await build('all');
    step = 'radius 1';
    const r1 = await build('radius-1');
    step = 'important';
    const important = await build('important');
    const progress = await page.evaluate(() => window.__weltProgress);
    expect(
      progress.some((text) => /Chunks \d+ von \d+/.test(text) && /\d,\d s/.test(text)),
      `progress text ${JSON.stringify(progress.slice(-3))}`,
    );
    expect(
      progress.some((text) => /Dreiecke/.test(text)),
      'progress never showed the triangles',
    );
    expect(all.report.built.length === 25, `"Alle" built ${all.report.built.length} of 25 columns`);
    expect(r1.report.built.length === 9, `"Radius 1" built ${r1.report.built.length} columns`);
    expect(
      r1.report.triangles < important.report.triangles && important.report.triangles <= all.report.triangles,
      `triangles do not fall with the selection: all ${all.report.triangles}, important ${important.report.triangles}, radius 1 ${r1.report.triangles}`,
    );
    for (const [name, result] of [
      ['all', all],
      ['radius 1', r1],
      ['important', important],
    ]) {
      expect(!result.report.stopped, `${name}: the demo stopped at the budget`);
      expect(
        result.info && result.info.triangles <= BUDGET.triangles && result.info.calls <= BUDGET.calls,
        `${name}: frame ${result.info?.triangles} triangles / ${result.info?.calls} calls`,
      );
    }
    const shown = await page.getAttribute(`${WIN} [data-world-report]`, 'data-world-triangles');
    expect(Number(shown) === important.report.triangles, `WELT shows ${shown} triangles`);
    // Decoding and meshing must run in the Web Worker, not in the main-thread fallback.
    for (const [name, result] of [
      ['all', all],
      ['radius 1', r1],
      ['important', important],
    ])
      expect(result.report.where === 'worker', `${name}: built on ${result.report.where}, not in the worker`);
    await page
      .locator(`${WIN} [data-replay-panel]`)
      .screenshot({ path: join(OUT, `welt-panel-${theme}.png`) });
    console.log(
      `[check:welt] ${theme}: all ${all.report.triangles} triangles (${all.report.built.length} columns), important ${important.report.triangles} (${important.report.built.length}), radius 1 ${r1.report.triangles} (${r1.report.built.length}); frame at most ${Math.max(all.info.triangles, r1.info.triangles, important.info.triangles)} triangles`,
    );

    step = 'wizard';
    await page.goto(`${base}/?start=desktop&open=archive&quality=niedrig&debug`, { waitUntil: 'load' });
    await page.waitForSelector('[data-window="archive"] [data-scene-ready]', { timeout: 120000 });
    const caseId = '2026-ITM-88492';
    await page.evaluate((id) => window.__vault.launch('archive', { case: id }), caseId);
    await page.waitForSelector(
      `[data-window="archive"] [data-scene-ready][data-phase="folder"][data-file="${caseId}"]`,
    );
    await page.click('[data-window="archive"] [data-replay-button]');
    await page.waitForSelector('[data-progress="true"]');
    // The steps run one after the other; the last one names the snapshot.
    const steps = await page
      .waitForFunction(
        () => {
          const text = document.querySelector('[data-progress="true"]')?.textContent ?? '';
          return text.includes('Tatort-Schnappschuss') ? text : null;
        },
        null,
        { timeout: 15000, polling: 50 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => null);
    expect(
      /Tatort-Schnappschuss: [\d,]+ KB, 25 Chunk-Spalten/.test(steps ?? ''),
      `the progress does not show the snapshot: "${steps?.replace(/\s+/g, ' ').slice(0, 200)}"`,
    );
    await page.waitForSelector(READY, { timeout: 180000 });
    const snap = await world();
    expect(snap.status === 'ready', `the replay of the snapshot is ${snap.status} (${snap.error})`);
    expect(snap.info?.chunks === 25, `snapshot has ${snap.info?.chunks} chunk columns`);
    await page.getByRole('tab', { name: 'Welt', exact: true }).click();
    const name = await page.textContent(`${WIN} [data-world-file]`);
    expect(name?.trim() === `tatort-${caseId}.vaultscene.json`, `the replay shows the file "${name}"`);
  } catch (err) {
    fail(`aborted at "${step}": ${err.message.split('\n')[0]}`);
    await page.screenshot({ path: join(OUT, `welt-fehler-${theme}.png`) }).catch(() => {});
  }
  console.log(`[check:welt] ${theme}: done`);
  await context.close();
}

await browser.close();
if (problems.length) {
  console.error(`[check:welt] ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check:welt] all world checks passed');
