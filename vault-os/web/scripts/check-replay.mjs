#!/usr/bin/env node
// Stage 6 checks (PLAN 11.10), written by Claude Opus 5.5: REPLAY.exe in all three themes.
// Shoots the 24 pictures docs/screenshots/replay-<theme>-<kamera>-<hh-mm-ss-mmm>.png, keeps
// every frame at "Hoch" within 150,000 triangles and 250 draw calls, checks the EGA palette
// of the pixel theme (at least 98 % exact colours) and shoots the three states of 11.9.
// In the first theme it also runs the assertions of 11.10 (door, item, holder, lockdown,
// destruction, witness tables, timeline length, empty window), 100 random jumps with camera
// and X-ray changes, 20 open/close cycles (memory and WebGL contexts) and the 2D fallback.
// Needs a running dev server on http://localhost:3000 (or --base); `window.__replay` exists
// only with ?debug in development.
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { counts } from './lib/console.mjs';
import { writePng } from './lib/png.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const THEMES = (arg('--themes')?.split(',') ?? ['realistic', 'watercolor', 'pixel']).filter(Boolean);
const ONLY = arg('--only')?.split(',') ?? null;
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
const WIN = '[data-window="replay"]';
const READY = `${WIN} [data-scene-ready]`;
const BUDGET = { triangles: 150_000, calls: 250 };
const run = (name) => !ONLY || ONLY.includes(name);

/** "00:33:40.412" → 2020412 (ms since 00:00 of the case day). */
const ms = (clock) => {
  const [h, m, rest] = clock.split(':');
  const [s, milli = '0'] = rest.split('.');
  return ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(milli.padEnd(3, '0'));
};
const fileTime = (clock) => clock.replace(/[:.]/g, '-');

// The 24 pictures of 11.10: five cameras at the drop, plus three key moments per theme.
const SHOTS = [
  { kamera: 'pov', at: '00:33:40.412', camera: 'pov', options: { target: 'SpielerX' } },
  { kamera: 'bodycam', at: '00:33:40.412', camera: 'bodycam', options: { target: 'SpielerY' } },
  { kamera: 'drohne', at: '00:33:40.412', camera: 'drone', options: { target: 'SpielerX' } },
  {
    kamera: 'frei',
    at: '00:33:40.412',
    camera: 'free',
    options: { position: [155.6, 15.3, -13.6], lookAt: [151.6, 12.4, -10], xray: false },
  },
  {
    kamera: 'marker',
    at: '00:33:40.412',
    camera: 'marker',
    options: { target: 'item', distance: 4.5, yaw: 210, pitch: 35, xray: false },
  },
  {
    kamera: 'frei-roentgen',
    at: '00:33:13.000',
    camera: 'free',
    options: { position: [157, 3, -26], lookAt: [146, 2.5, -15.5], xray: true },
  },
  {
    kamera: 'marker',
    at: '00:36:10.000',
    camera: 'marker',
    options: { target: 'SpielerX', distance: 5.5, yaw: 56, pitch: 30, xray: false },
  },
  { kamera: 'drohne', at: '00:38:40.200', camera: 'drone', options: { target: 'SpielerY' } },
];

// PLAN 5, both radar tables, as the side panel must show them (cells joined by " | ").
const WITNESSES = {
  take: [
    'SpielerA | 12,6 Blöcke | Wand dazwischen (Hütte) | baut, Blick Nord',
    'SpielerY | 41,0 Blöcke | Wand dazwischen (Hütte) | steht, hält Ausschau (Blick Nordwest zur Hütte)',
    'SpielerZ | 79,6 Blöcke | Erde dazwischen | SNEAKING, außerhalb der Hörweite, 72 Blöcke tiefer (außerhalb des Höhenfensters, gedämpft gelistet, zählt nicht als Zeuge)',
    'ADMIN_01 | 105,6 Blöcke | Wand dazwischen | VANISHED',
  ],
  drop: [
    'SpielerY | 4,2 Blöcke | frei | Blick Nordwest, schaut direkt zu SpielerX',
    'SpielerZ | 21,3 Blöcke | Wand dazwischen | SNEAKING, [IN HÖRWEITE – POTENZIELLER LAUSCHER]',
    'SpielerA | 74,0 Blöcke | Wand dazwischen | außerhalb der Hörweite, 52 Blöcke höher (außerhalb des Höhenfensters, gedämpft gelistet, zählt nicht als Zeuge)',
    'ADMIN_01 | 90,0 Blöcke | Wand dazwischen | VANISHED, außerhalb der Hörweite, 63 Blöcke höher (außerhalb des Höhenfensters, gedämpft gelistet, zählt nicht als Zeuge)',
  ],
};

for (const [index, theme] of THEMES.entries()) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => {
    window.localStorage.setItem('vaultos.theme', t);
    // Counts live WebGL contexts for the open/close check.
    const contexts = new Set();
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(kind, ...rest) {
      const ctx = original.call(this, kind, ...rest);
      if (ctx && (kind === 'webgl2' || kind === 'webgl')) contexts.add(ctx);
      return ctx;
    };
    window.__liveContexts = () =>
      [...contexts].filter((ctx) => !ctx.isContextLost() && ctx.canvas.isConnected).length;
  }, theme);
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

  let worst = { triangles: 0, calls: 0 };
  const open = async (query = '') => {
    await page.goto(`${base}/?start=desktop&open=replay&quality=hoch&debug${query}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector(READY, { timeout: 120000 });
    await settle();
  };
  /** Waits for at least three new frames and a quiet moment. */
  // The canvas draws on demand: a change brings one or two frames, so one new frame is enough.
  const settle = async (wait = 400) => {
    const start = await page.evaluate(() => window.__replay?.frames() ?? 0);
    await page
      .waitForFunction((n) => (window.__replay?.frames() ?? 0) > n, start, { timeout: 8000 })
      .catch(() => {});
    await page.waitForTimeout(wait);
  };
  const budget = async (where) => {
    const info = await page.evaluate(() => window.__gfx?.info().replay ?? null);
    if (!info) return fail(`${where}: window.__gfx has no replay canvas`);
    worst = {
      triangles: Math.max(worst.triangles, info.triangles),
      calls: Math.max(worst.calls, info.calls),
    };
    expect(info.triangles <= BUDGET.triangles, `${where}: ${info.triangles} triangles (budget 150000)`);
    expect(info.calls <= BUDGET.calls, `${where}: ${info.calls} draw calls (budget 250)`);
  };
  const state = () => page.evaluate(() => window.__replay.getState());
  const seek = async (clock) => {
    await page.evaluate((t) => window.__replay.seek(t), ms(clock));
    await settle(150);
    return state();
  };
  const section = async (name, body) => {
    if (!run(name)) return;
    try {
      await body();
    } catch (err) {
      fail(`${name}: ${err.message.split('\n')[0]}`);
    }
  };

  /** (Opus 5.6) Labels of the scene that a part of the HUD or the minimap covers. */
  const coveredLabels = () =>
    page.evaluate((win) => {
      const box = (element) => element.getBoundingClientRect();
      const parts = [
        ...document.querySelectorAll(
          `${win} [data-hud-camera] [data-hud]:not([data-hud="signal-lost"], [data-hud="end"]), ${win} [data-minimap]`,
        ),
      ].map(box);
      return [...document.querySelectorAll(`${win} [data-label-id]:not([hidden])`)]
        .filter((label) => {
          const a = box(label);
          return parts.some(
            (b) =>
              a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1,
          );
        })
        .map((label) => label.textContent);
    }, WIN);

  await open();

  await section('shots', async () => {
    let egaWorst = 1;
    for (const shot of SHOTS) {
      await page.evaluate(
        ({ t, camera, options }) => {
          window.__replay.seek(t);
          window.__replay.setCamera(camera, options);
        },
        { t: ms(shot.at), camera: shot.camera, options: shot.options },
      );
      // Twice: the first frames after a camera change still blend.
      await settle(700);
      await settle(300);
      const name = `replay-${theme}-${shot.kamera}-${fileTime(shot.at)}`;
      await budget(name);
      const s = await state();
      expect(s.camera === shot.camera, `${name}: camera is ${s.camera}`);
      expect(s.time === shot.at, `${name}: time is ${s.time}`);
      await writePng(join(OUT, `${name}.png`), await page.locator(WIN).screenshot());
      const hidden = await coveredLabels();
      expect(!hidden.length, `${name}: labels under the HUD: ${hidden.join(', ')}`);
      if (theme === 'pixel') {
        // Share of exact EGA colours in the 3D picture itself (PLAN 12.3, at least 98 %).
        const share = await page.evaluate(() => {
          const canvas = document.querySelector('[data-window="replay"] canvas');
          const copy = document.createElement('canvas');
          copy.width = canvas.width;
          copy.height = canvas.height;
          const ctx = copy.getContext('2d');
          ctx.drawImage(canvas, 0, 0);
          const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
          const ega = new Set(
            [
              '000000',
              '0000AA',
              '00AA00',
              '00AAAA',
              'AA0000',
              'AA00AA',
              'AA5500',
              'AAAAAA',
              '555555',
              '5555FF',
              '55FF55',
              '55FFFF',
              'FF5555',
              'FF55FF',
              'FFFF55',
              'FFFFFF',
            ].map((h) => parseInt(h, 16)),
          );
          let hit = 0;
          for (let i = 0; i < data.length; i += 4)
            if (ega.has((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])) hit += 1;
          return hit / (data.length / 4);
        });
        egaWorst = Math.min(egaWorst, share);
        expect(share >= 0.98, `${name}: only ${(share * 100).toFixed(1)} % EGA colours`);
      }
    }
    if (theme === 'pixel')
      console.log(`[check] pixel: at least ${(egaWorst * 100).toFixed(2)} % EGA colours`);
  });

  await section('states', async () => {
    for (const [query, file] of [
      ['loading', 'laden'],
      ['empty', 'leer'],
      ['error', 'fehler'],
    ]) {
      await page.goto(`${base}/?start=desktop&open=replay&debug&state=${query}`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForSelector(`${WIN} [data-state="${query}"]`, { timeout: 60000 });
      await page.waitForTimeout(300);
      await writePng(join(OUT, `replay-${theme}-zustand-${file}.png`), await page.locator(WIN).screenshot());
    }
  });

  if (index === 0) {
    await section('assertions', async () => {
      await open();
      await page.evaluate(() => window.__replay.setCamera('drone', { target: 'SpielerX' }));
      let s = await seek('00:33:15.800');
      expect(s.door === 'open', `door at 00:33:15.800 is ${s.door}`);
      s = await seek('00:33:15.904');
      expect(s.door === 'closed', `door at 00:33:15.904 is ${s.door}`);
      s = await seek('00:33:40.412');
      expect(s.item.state === 'entity', `item at 00:33:40.412 is ${s.item.state}`);
      s = await seek('00:33:41.100');
      const [x, y, z] = s.item.pos;
      expect(
        Math.abs(x - 152.14) <= 0.01 && Math.abs(y - 12) <= 0.01 && Math.abs(z + 11.88) <= 0.01,
        `item at 00:33:41.100 is at ${s.item.pos.join(', ')}`,
      );
      s = await seek('00:33:42.539');
      expect(s.item.holder === null, `holder at 00:33:42.539 is ${s.item.holder}`);
      s = await seek('00:33:42.540');
      expect(s.item.holder === 'SpielerY', `holder at 00:33:42.540 is ${s.item.holder}`);
      s = await seek('00:36:10.000');
      const fx = s.figures.SpielerX;
      expect(
        Math.abs(fx.position[0] - 151) <= 0.1 &&
          Math.abs(fx.position[1] - 12) <= 0.1 &&
          Math.abs(fx.position[2] + 10.5) <= 0.1,
        `SpielerX at 00:36:10.000 is at ${fx.position.join(', ')}`,
      );
      expect(fx.gait === 'frozen', `SpielerX at 00:36:10.000 has gait ${fx.gait}`);
      s = await seek('00:36:39.900');
      expect(s.figures.SpielerX.inScene, 'SpielerX not in the scene at 00:36:39.900');
      s = await seek('00:36:40.000');
      expect(!s.figures.SpielerX.inScene, 'SpielerX still in the scene at 00:36:40.000');
      s = await seek('00:38:40.200');
      expect(s.item.state === 'destroyed', `item at 00:38:40.200 is ${s.item.state}`);
      const length = await page.getAttribute(`${WIN} [data-timeline-length]`, 'data-timeline-length');
      expect(length === '08:45', `timeline length is ${length}`);
    });

    await section('witnesses', async () => {
      await page.evaluate(() => window.__replay.engine.setTab('witnesses'));
      for (const ref of ['take', 'drop']) {
        await page.evaluate((r) => window.__replay.engine.setRadarRef(r), ref);
        await page.waitForSelector(`${WIN} [data-replay-witnesses="${ref}"]`);
        const rows = await page
          .locator(`${WIN} [data-replay-witnesses="${ref}"] tbody tr`)
          .evaluateAll((trs) =>
            trs.map((tr) =>
              [...tr.querySelectorAll('td')]
                .map((td) => td.textContent.replace(/\s+/g, ' ').trim())
                .join(' | '),
            ),
          );
        const want = WITNESSES[ref];
        expect(rows.length === want.length, `${ref}: ${rows.length} witness rows`);
        want.forEach((line, i) => expect(rows[i] === line, `${ref} row ${i + 1}: "${rows[i]}" ≠ "${line}"`));
      }
      await page.evaluate(() => window.__replay.engine.setTab('events'));
    });

    await section('jumps', async () => {
      // 100 random jumps with every camera and the X-ray view (errors land in `fail`).
      const cameras = ['pov', 'bodycam', 'drone', 'free', 'marker'];
      let seed = 7;
      const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 100; i += 1) {
        const t = ms('00:30:00.000') + Math.floor(random() * 525000);
        const camera = cameras[Math.floor(random() * cameras.length)];
        const xray = random() < 0.4;
        await page.evaluate(
          ({ t: at, camera: name, xray: on }) => {
            window.__replay.seek(at);
            window.__replay.setCamera(name, { xray: on });
          },
          { t, camera, xray },
        );
        await page.waitForTimeout(40);
      }
      await settle();
      await budget('after 100 jumps');
    });

    await section('empty', async () => {
      await page.evaluate(() =>
        window.__vault.launch('replay', { caseId: '2026-ITM-88492', from: '2515320', to: '2635320' }),
      );
      await page.waitForSelector(`${WIN} [data-state="empty"]`, { timeout: 30000 });
      const text = await page.locator(`${WIN} [data-state="empty"]`).innerText();
      expect(text.includes('Keine Daten'), `empty window shows "${text.slice(0, 80)}"`);
      expect(
        text.includes('Verfügbar: 00:30:00 bis 00:38:45.'),
        'empty window does not name the available range 00:30:00 bis 00:38:45',
      );
    });

    await section('cycles', async () => {
      const measure = () =>
        page.evaluate(() => {
          window.gc?.();
          const info = window.__gfx.info().replay;
          return { geometries: info.geometries, textures: info.textures, contexts: window.__liveContexts() };
        });
      const closeWindow = () => page.evaluate(() => window.__vault.os.getState().closeWindow('replay'));
      await open();
      let first = null;
      for (let i = 0; i < 20; i += 1) {
        await closeWindow();
        await page.waitForSelector(WIN, { state: 'detached' });
        await page.evaluate(() => window.__vault.launch('replay', {}));
        await page.waitForSelector(READY, { timeout: 60000 });
        await settle(200);
        const now = await measure();
        expect(now.contexts <= 1, `cycle ${i + 1}: ${now.contexts} WebGL contexts`);
        if (!first) first = now;
        else
          expect(
            now.geometries === first.geometries && now.textures === first.textures,
            `cycle ${i + 1}: memory ${now.geometries}/${now.textures} ≠ ${first.geometries}/${first.textures}`,
          );
      }
      console.log(
        `[check] ${theme}: 20 cycles, geometries ${first?.geometries}, textures ${first?.textures}, one context`,
      );
    });

    await section('fallback', async () => {
      await page.goto(`${base}/?start=desktop&open=replay&quality=aus&debug`, { waitUntil: 'load' });
      // The window root carries the attribute while it loads; the 2D view inside it is a div.
      await page.waitForSelector(`${WIN} [data-replay-fallback] [data-replay-fallback]`, { timeout: 60000 });
      const text = await page.locator(WIN).innerText();
      expect(text.includes('3D nicht verfügbar'), 'quality "aus": no notice');
      expect(
        (await page.evaluate(() => window.__liveContexts())) === 0,
        'quality "aus" still has a WebGL context',
      );
      await page.waitForTimeout(500);
      await writePng(join(OUT, `replay-${theme}-zustand-2d.png`), await page.locator(WIN).screenshot());
    });
  }

  await context.close();
  console.log(
    `[check] ${theme}: replay done, worst ${worst.triangles} triangles and ${worst.calls} draw calls`,
  );
}

await browser.close();
if (problems.length) {
  console.error(`[check] ${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check] all stage 6 checks passed');
