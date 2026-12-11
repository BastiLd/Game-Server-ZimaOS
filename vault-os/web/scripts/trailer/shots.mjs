#!/usr/bin/env node
// Records the trailer shots of one theme, written by Claude Opus 5.5.
//   node scripts/trailer/shots.mjs --theme realistic [--only boot,login] [--out /tmp/tr/clips]
// Every shot is its own MP4 (1920x1080, 30 fps) in <out>/<theme>/<shot>.mp4. Needs the dev
// server on :3000 (the shots drive the app through the development handles __vault/__replay).
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { launch, openPage, record, until, FPS } from './rec.mjs';

const arg = (name, fallback) =>
  process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback;
const theme = arg('--theme', 'realistic');
const only = arg('--only', '').split(',').filter(Boolean);
const outDir = path.join(arg('--out', '/tmp/tr/clips'), theme);
mkdirSync(outDir, { recursive: true });
const file = (name) => path.join(outDir, `${name}.mp4`);
const want = (name) => !only.length || only.includes(name);

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const lerp = (a, b, x) => a + (b - a) * x;

const browser = await launch();
const page = await openPage(browser, { theme, path: '/?debug&quality=hoch' });

/** Mouse path helper: moves from a to b between t0 and t1 (s), eased. */
const glide = async (t, a, b, t0, t1) => {
  if (t < t0 || t > t1 + 1 / FPS) return;
  const x = ease((t - t0) / (t1 - t0));
  await page.mouse.move(lerp(a.x, b.x, x), lerp(a.y, b.y, x));
};
const centre = async (selector) => {
  const box = await page.locator(selector).first().boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const at = (t, s) => Math.abs(t - s) < 0.5 / FPS;
const vault = (fn, ...args) => page.evaluate(fn, ...args);
const winId = (app) => vault((a) => window.__vault.os.getState().windows.find((w) => w.appId === a)?.id, app);
const closeAll = () =>
  vault(() => {
    const os = window.__vault.os.getState();
    for (const w of [...os.windows]) os.closeWindow(w.id);
  });
const openMax = async (app, params) => {
  await closeAll();
  await vault(
    ([a, p]) => {
      const os = window.__vault.os.getState();
      const id = os.openWindow(a, p);
      os.toggleMaximize(id);
    },
    [app, params ?? {}],
  );
};

// 1. Power button, BIOS text and start logo.
await until(page, '[data-screen="power"]');
await page.waitForTimeout(400);
if (want('boot')) {
  await page.mouse.move(1180, 650);
  await record(page, file('boot'), 7, async (t) => {
    if (at(t, 0.4)) await page.keyboard.press('Enter');
  });
} else await page.keyboard.press('Enter');

// 2. Login: user, password, 2FA code, then the desktop builds up.
await until(page, '[data-screen="login"]');
await page.waitForTimeout(300);
if (want('login')) {
  const user = 'ermittler';
  const pass = 'eichenhain';
  const code = '482913';
  const submit = await centre('[data-login="submit"]');
  await page.mouse.move(submit.x + 170, submit.y + 120);
  await page.fill('[data-login="user"]', '');
  await page.focus('[data-login="user"]');
  await record(page, file('login'), 6.5, async (t, f) => {
    const typed = f - 6;
    if (typed >= 0 && typed < user.length * 2 && typed % 2 === 0) await page.keyboard.type(user[typed / 2]);
    if (f === 6 + user.length * 2 + 2) await page.focus('[data-login="password"]');
    const p0 = 6 + user.length * 2 + 4;
    if (f >= p0 && f < p0 + pass.length * 2 && (f - p0) % 2 === 0)
      await page.keyboard.type(pass[(f - p0) / 2]);
    const c0 = p0 + pass.length * 2 + 3;
    if (f >= c0 && f < c0 + 6 * 3 && (f - c0) % 3 === 0)
      await page.fill(`[data-login-code="${(f - c0) / 3}"]`, code[(f - c0) / 3]);
    const m0 = (c0 + 18) / FPS;
    await glide(t, { x: submit.x + 170, y: submit.y + 120 }, submit, m0, m0 + 0.5);
    if (f === c0 + 18 + 17) await page.mouse.click(submit.x, submit.y);
  });
} else {
  await page.fill('[data-login="user"]', 'ermittler');
  await page.fill('[data-login="password"]', 'eichenhain');
  for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, String(i));
  await page.click('[data-login="submit"]');
}
await until(page, '[data-screen="desktop"]');
await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
await page.waitForTimeout(800);

// 3. Desktop with the start menu.
if (want('desktop')) {
  const start = await centre('[data-start="true"]');
  const from = { x: 640, y: 320 };
  await page.mouse.move(from.x, from.y);
  await record(page, file('desktop'), 4, async (t) => {
    await glide(t, from, start, 0.6, 1.4);
    if (at(t, 1.6)) await page.mouse.click(start.x, start.y);
    if (at(t, 2.2)) await page.mouse.move(start.x + 90, start.y - 120);
    if (at(t, 2.5)) await page.mouse.move(start.x + 100, start.y - 170);
    if (at(t, 2.8)) await page.mouse.move(start.x + 110, start.y - 220);
  });
  await page.keyboard.press('Escape');
}

// 4. ONLINE_TRACKER: who was online, a click on the time band.
if (want('tracker')) {
  await openMax('tracker');
  await until(page, '[data-window="tracker"] tbody tr');
  await page.waitForTimeout(600);
  const band = await page
    .locator('[data-window="tracker"] svg, [data-window="tracker"] canvas')
    .last()
    .boundingBox()
    .catch(() => null);
  const a = { x: 800, y: 220 };
  const b = band ? { x: band.x + band.width * 0.62, y: band.y + band.height * 0.5 } : { x: 800, y: 450 };
  await page.mouse.move(a.x, a.y);
  await record(page, file('tracker'), 4, async (t) => {
    await glide(t, a, b, 0.3, 1.4);
    if (at(t, 1.7)) await page.mouse.click(b.x, b.y);
  });
}

// 5. DNA-SUCHE: item id 88492.
if (want('dna')) {
  await openMax('dna');
  await until(page, '[data-window="dna"] input');
  await page.waitForTimeout(500);
  const input = page.locator('[data-window="dna"] input').first();
  await input.fill('');
  await input.focus();
  const go = await centre('[data-window="dna"] [data-dna-search="true"]');
  const id = '88492';
  await page.mouse.move(go.x + 140, go.y + 110);
  await record(page, file('dna'), 4.5, async (t, f) => {
    if (f >= 4 && f < 4 + id.length * 3 && (f - 4) % 3 === 0) await page.keyboard.type(id[(f - 4) / 3]);
    await glide(t, { x: go.x + 140, y: go.y + 110 }, go, 0.7, 1.3);
    if (at(t, 1.45)) await page.mouse.click(go.x, go.y);
  });
}

// 6. ARCHIV_2026.exe: search, the drawer, the file, pages 1 to 5.
const ARCH = '[data-window="archive"]';
if (want('archive') || want('replaygen')) {
  await openMax('archive');
  await until(page, `${ARCH} [data-scene-ready]:not([data-busy])`);
  await page.waitForTimeout(1500);
  const input = page.locator(`${ARCH} input[data-archive-search]`);
  await page.mouse.move(1270, 715);
  if (want('archive')) {
    await input.fill('');
    await input.focus();
    await record(page, file('archive'), 9.5, async (t, f) => {
      const id = '88492';
      if (f >= 6 && f < 6 + id.length * 3 && (f - 6) % 3 === 0) await page.keyboard.type(id[(f - 6) / 3]);
      if (at(t, 0.8)) await input.press('Enter');
      if (at(t, 2.8)) await input.press('Enter');
      for (const s of [4.9, 6.0, 7.1, 8.2]) {
        if (at(t, s)) {
          await page.focus(`${ARCH} [data-archive-level]`);
          await page.keyboard.press('ArrowRight');
        }
      }
    });
  } else {
    await input.fill('88492');
    await input.press('Enter');
    await until(page, `${ARCH} [data-scene-ready][data-phase="drawer"]:not([data-busy])`);
    await input.press('Enter');
  }
  await until(page, `${ARCH} [data-scene-ready][data-phase="folder"]:not([data-busy])`);
  await page.waitForTimeout(800);
}

// 7. [3D-TATORT-REPLAY GENERIEREN]: the progress dialog.
const REP = '[data-window="replay"]';
if (want('replaygen') || want('drone') || want('pov') || want('xray') || want('minimap')) {
  if (want('replaygen')) {
    const btn = await centre(`${ARCH} [data-replay-button]`);
    await page.mouse.move(btn.x - 170, btn.y - 110);
    await record(page, file('replaygen'), 3.5, async (t) => {
      await glide(t, { x: btn.x - 170, y: btn.y - 110 }, btn, 0.1, 0.8);
      if (at(t, 0.95)) await page.mouse.click(btn.x, btn.y);
    });
  } else await closeAll();
  if (!(await winId('replay')))
    await vault(() => window.__vault.os.getState().openWindow('replay', { case: '2026-ITM-88492' }));
  await until(page, `${REP} [data-scene-ready]`, 240000);
  await page.waitForFunction(() => Boolean(window.__replay));
  const rid = await winId('replay');
  await vault((id) => {
    const os = window.__vault.os.getState();
    for (const w of [...os.windows]) if (w.id !== id) os.closeWindow(w.id);
    const me = os.windows.find((w) => w.id === id);
    if (!me.maximized) os.toggleMaximize(id);
  }, rid);
  await page.waitForTimeout(2500);
  await page.mouse.move(1270, 715);
}

// 8. Replay shots. The playhead runs at 1x on the fake clock.
const replayShot = async (name, seconds, setup, cue = async () => {}) => {
  if (!want(name)) return;
  await page.evaluate(setup);
  await page.clock.runFor(600);
  await record(page, file(name), seconds, cue);
  await page.evaluate(() => window.__replay.pause());
};
await replayShot('drone', 5, () => {
  const r = window.__replay;
  r.setLayer('xray', false);
  r.engine.setSpeed(1);
  r.seek(1_874_000);
  r.setCamera('drone', { target: 'SpielerX', distance: 9 });
  r.play();
});
await replayShot('pov', 5, () => {
  const r = window.__replay;
  r.seek(1_988_200);
  r.setCamera('pov', { target: 'SpielerX' });
  r.play();
});
await replayShot(
  'xray',
  5.5,
  () => {
    const r = window.__replay;
    r.pause();
    r.seek(2_020_412);
    r.setCamera('marker', { target: 'SpielerX', distance: 6.5, yaw: 0.4, pitch: 0.28 });
  },
  async (t) => {
    await page.evaluate(
      ([yaw, x]) =>
        window.__replay.setCamera('marker', {
          target: 'SpielerX',
          distance: 6.5 - x,
          yaw,
          pitch: 0.28,
          xray: x > 0.9,
        }),
      [0.4 + t * 0.32, t > 2.2 ? 1 : 0],
    );
  },
);
await replayShot('minimap', 5, () => {
  const r = window.__replay;
  if (!r.engine.ui.minimap) r.engine.toggleMinimap();
  r.seek(2_110_000);
  r.setCamera('bodycam', { target: 'SpielerY' });
  r.play();
});

// 9. KARTE: the mine, then the tunnel level.
if (want('map')) {
  await openMax('map');
  const canvas = page.locator('[data-window="map"] [data-map-canvas]');
  await canvas.waitFor();
  await page.waitForTimeout(800);
  const box = await canvas.boundingBox();
  const view = await canvas.evaluate((el) => ({
    cx: Number(el.dataset.mapCx),
    cz: Number(el.dataset.mapCz),
    zoom: Number(el.closest('[data-window]').querySelector('[data-map-zoom]').dataset.mapZoom),
  }));
  const mine = {
    x: box.x + (141.5 - view.cx) * view.zoom + box.width / 2,
    y: box.y + (-21.5 - view.cz) * view.zoom + box.height / 2,
  };
  const level = await centre('[data-window="map"] [data-map-level="tunnel"]');
  const a = { x: mine.x + 200, y: mine.y - 130 };
  await page.mouse.move(a.x, a.y);
  await record(page, file('map'), 4.5, async (t) => {
    await glide(t, a, mine, 0.2, 0.9);
    if (at(t, 1.0)) await page.mouse.dblclick(mine.x, mine.y);
    const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await glide(t, c, level, 1.8, 2.6);
    if (at(t, 2.8)) await page.mouse.click(level.x, level.y);
  });
}

// 10. LOCKDOWN: SpielerX, lockdown, PIN.
if (want('lockdown')) {
  await openMax('lockdown');
  const row = page.locator('[data-window="lockdown"] tbody tr', { hasText: 'SpielerX' }).first();
  await row.waitFor();
  await page.waitForTimeout(500);
  const r = await centre('[data-window="lockdown"] tbody tr:has-text("SpielerX")');
  const trig = await centre('[data-window="lockdown"] [data-lockdown-trigger="true"]');
  const a = { x: r.x + 200, y: r.y + 130 };
  await page.mouse.move(a.x, a.y);
  await record(page, file('lockdown'), 4.5, async (t, f) => {
    await glide(t, a, r, 0.1, 0.6);
    if (at(t, 0.7)) await page.mouse.click(r.x, r.y);
    await glide(t, r, trig, 0.9, 1.4);
    if (at(t, 1.55)) await page.mouse.click(trig.x, trig.y);
    const p0 = Math.round(2.4 * FPS);
    if (f >= p0 && f < p0 + 12 && (f - p0) % 3 === 0) await page.keyboard.type('2580'[(f - p0) / 3]);
  });
  await page.keyboard.press('Escape');
}

// 11. Screensaver of the theme.
if (want('saver')) {
  await closeAll();
  await page.mouse.move(1270, 715);
  await record(page, file('saver'), 4, async (t) => {
    if (at(t, 0.1)) await vault(() => window.__vault.system.getState().setSaver(true));
  });
  await vault(() => window.__vault.system.getState().setSaver(false));
}

// 12. Theme switch live (only on request, it changes the theme): ARCHIV and REPLAY side by
// side, then the two other themes through the taskbar buttons.
if (only.includes('themeswitch')) {
  await closeAll();
  const ids = await vault(() => {
    const os = window.__vault.os.getState();
    const a = os.openWindow('archive');
    const r = os.openWindow('replay', { case: '2026-ITM-88492' });
    return [a, r];
  });
  await vault(([a, r]) => {
    const os = window.__vault.os.getState();
    os.setRect(a, { x: 8, y: 8, w: 520, h: 640 });
    os.setRect(r, { x: 536, y: 8, w: 736, h: 640 });
  }, ids);
  await until(page, `${ARCH} [data-scene-ready]:not([data-busy])`);
  await until(page, `${REP} [data-scene-ready]`, 240000);
  await page.waitForFunction(() => Boolean(window.__replay));
  await vault(() => {
    const r = window.__replay;
    r.seek(2_020_412);
    r.setCamera('marker', { target: 'SpielerX', distance: 6, yaw: 0.6, pitch: 0.3 });
  });
  await page.waitForTimeout(2500);
  const others = ['realistic', 'watercolor', 'pixel'].filter((t) => t !== theme);
  const b1 = await centre(`[data-theme-button="${others[0]}"]`);
  const b2 = await centre(`[data-theme-button="${others[1]}"]`);
  const a = { x: 900, y: 500 };
  await page.mouse.move(a.x, a.y);
  await record(page, file('themeswitch'), 8, async (t) => {
    await glide(t, a, b1, 0.3, 1.1);
    if (at(t, 1.3)) await page.mouse.click(b1.x, b1.y);
    await glide(t, b1, b2, 3.6, 4.2);
    if (at(t, 4.4)) await page.mouse.click(b2.x, b2.y);
    await glide(t, b2, { x: b2.x - 300, y: b2.y - 200 }, 5.0, 6.0);
  });
}

await browser.close();
console.log(`[shots] ${theme} done`);
