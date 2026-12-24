#!/usr/bin/env node
// Stage 2 checks (PLAN 14, stage 2): boot, login, security levels and desktop can be
// clicked through in all three themes; windows can be opened, moved, resized, minimised,
// maximised, closed and focused, and the taskbar follows; ten windows stay smooth.
// Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { closeAlphaNotice } from './lib/browser.mjs';
import { counts } from './lib/console.mjs';
import { measureContrast, measureFonts, MIN_FONT } from './lib/a11y.mjs';

const base = process.argv.includes('--base')
  ? process.argv[process.argv.indexOf('--base') + 1]
  : 'http://localhost:3000';
const only = process.argv.includes('--themes')
  ? process.argv[process.argv.indexOf('--themes') + 1].split(',')
  : null;
const THEMES = (only ?? ['realistic', 'watercolor', 'pixel']).filter(Boolean);
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const args = [
  '--no-sandbox',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--autoplay-policy=no-user-gesture-required',
];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];

for (const theme of THEMES) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  const fail = (message) => problems.push(`[${theme}] ${message}`);
  const expect = (condition, message) => {
    if (!condition) fail(message);
  };
  page.on('console', (msg) => {
    if (counts(msg)) fail(`console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => fail(`page error: ${err.message}`));
  const a11y = async (where) => {
    const contrast = await measureContrast(page);
    for (const line of contrast.bad) fail(`${where}: contrast below 4.5:1: ${line}`);
    for (const [el, size] of await measureFonts(page, MIN_FONT[theme]))
      fail(`${where}: font below ${MIN_FONT[theme]} px: ${el} = ${size}px`);
    return contrast.checked;
  };
  const rectOf = (id) =>
    page.evaluate((winId) => {
      const el = document.querySelector(`[data-window="${winId}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
        shown: getComputedStyle(el).display !== 'none',
        active: el.dataset.active === 'true',
      };
    }, id);
  const os = (fn, arg) =>
    page.evaluate(
      ([source, value]) =>
        new Function('os', 'value', `return (${source})(os, value)`)(window.__vault.os.getState(), value),
      [fn.toString(), arg],
    );
  const taskPressed = (id) => page.getAttribute(`[data-task="${id}"]`, 'aria-pressed');
  const dragTitle = async (id, dx, dy, steps = 8, { early = false } = {}) => {
    // The program code is loaded lazily; wait until its frame (not the loading fallback) is there.
    // (Opus 5.5, part D) `early` starts the drag on the loading frame instead.
    if (!early) await page.waitForSelector(`[data-window="${id}"] [data-app-ready]`, { state: 'attached' });
    const title = page.locator(`[data-window="${id}"] [class*="title"]`).first();
    await title.waitFor({ state: 'visible' });
    // The box can be missing for a moment while the window is still being laid out; a window
    // that stays without a box is reported with its state instead of a bare TypeError.
    let box = await title.boundingBox();
    for (let i = 0; i < 30 && !box; i += 1) {
      await page.waitForTimeout(100);
      box = await title.boundingBox();
    }
    if (!box) {
      const state = await page.evaluate((win) => {
        const el = document.querySelector(`[data-window="${win}"]`);
        return el
          ? `display ${getComputedStyle(el).display}, style "${el.getAttribute('style')}"`
          : 'not in the page';
      }, id);
      throw new Error(`title bar of "${id}" has no box: window ${state}, url ${page.url()}`);
    }
    // (Opus 5.5) Records the pointer events of the drag, so a failed drag can say what happened.
    await page.evaluate(() => {
      const log = [];
      const t0 = performance.now();
      const describe = (el) =>
        el instanceof Element
          ? `${el.tagName.toLowerCase()}${el.closest('[data-window]') ? `@${el.closest('[data-window]').dataset.window}` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''}`
          : String(el);
      const record = (e) =>
        log.push(
          `${Math.round(performance.now() - t0)}ms ${e.type} ${Math.round(e.clientX)},${Math.round(e.clientY)} ${describe(e.target)}${e.target?.isConnected === false ? ' (detached)' : ''}`,
        );
      const types = ['pointerdown', 'pointermove', 'pointerup', 'gotpointercapture', 'lostpointercapture'];
      for (const type of types) document.addEventListener(type, record, true);
      window.__dragLog = {
        log,
        stop: () => types.forEach((type) => document.removeEventListener(type, record, true)),
      };
    });
    // (Opus 5.5, part D) The drag waits for states instead of time: the window has finished
    // its opening animation, the press has arrived, every mouse step has reached the page as
    // a pointer event before the next one starts, and the release has
    // been handled and drawn before anybody measures. The movement itself is unchanged.
    const delivered = (type) =>
      page.waitForFunction(
        ([t, n]) => window.__dragLog.log.filter((line) => line.split(' ')[1] === t).length >= n,
        [type, 1],
        { timeout: 5000 },
      );
    const moves = () =>
      page.evaluate(() => window.__dragLog.log.filter((line) => line.split(' ')[1] === 'pointermove').length);
    if (!early)
      await page.waitForFunction(
        (win) =>
          document
            .querySelector(`[data-window="${win}"]`)
            ?.getAnimations({ subtree: true })
            .every((a) => a.effect?.getTiming().iterations === Infinity || a.playState !== 'running'),
        id,
        { timeout: 5000 },
      );
    const x0 = box.x + 90;
    const y0 = box.y + 9;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    // gotpointercapture fires only right before the next pointer event, so it is not awaited
    // here; the event log shows it in front of the first pointermove.
    await delivered('pointerdown');
    for (let i = 1; i <= steps; i += 1) {
      const seen = await moves();
      await page.mouse.move(x0 + (dx * i) / steps, y0 + (dy * i) / steps);
      await page.waitForFunction(
        (n) => window.__dragLog.log.filter((line) => line.split(' ')[1] === 'pointermove').length > n,
        seen,
        {
          timeout: 5000,
        },
      );
    }
    await page.mouse.up();
    await delivered('pointerup');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    return page.evaluate(() => {
      window.__dragLog.stop();
      return window.__dragLog.log;
    });
  };

  // ---- 1. boot: starts with a key, can be skipped with a key ---------------------------------
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('[data-screen="power"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-screen="bios"]');
  let checked = await a11y('boot');
  const bootStarted = Date.now();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-screen="login"]');
  expect(Date.now() - bootStarted < 2500, 'boot was not skipped by a key');
  // (Opus 5.5) Stage 10: the alpha notice comes first on a fresh visit.
  await closeAlphaNotice(page);

  // ---- 2. login: wrong password, invalid code, success ----------------------------------------
  await page.fill('input[type="password"]', 'falsch');
  await page.click('[data-login="submit"]');
  await page.waitForSelector('[data-modal="true"]');
  expect(
    (await page.textContent('[data-modal="true"]')).includes('Benutzername oder Passwort falsch.'),
    'login error text missing',
  );
  expect(
    (await page.textContent('[data-modal="true"]')).includes('Noch 2 Versuche'),
    'attempt counter missing',
  );
  checked += await a11y('login error');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
  await page.fill('input[type="password"]', 'geheim');
  for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, '0');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-modal="true"]');
  expect(
    (await page.textContent('[data-modal="true"]')).includes('2FA-Code ungültig.'),
    '2FA error text missing',
  );
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
  for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, String(i + 1));
  await page.click('[data-login="submit"]');
  await page.waitForSelector('[data-progress="true"]');
  expect(
    (await page.textContent('[data-progress="true"]')).includes('Profil wird geladen'),
    'profile progress missing',
  );
  await page.waitForSelector('[data-screen="desktop"]', { timeout: 8000 });
  await page.waitForSelector('[data-modal="true"]', { state: 'detached' });

  // ---- 3. desktop, taskbar, tray ---------------------------------------------------------------
  expect(
    (await page.locator('[data-desk-icon]').count()) === 16,
    'desktop does not show 15 programs plus the trash',
  );
  expect(
    (await page.textContent('[data-tray="clock"]')).trim() === '19:20',
    'mock clock does not start at 19:20',
  );
  checked += await a11y('desktop');
  await page.dblclick('[data-desk-icon="tracker"]');
  await page.waitForSelector('[data-window="tracker"] [data-app-ready]', { state: 'attached' });
  // (Opus 5.5, part D) Waits for the state (active window, opening animation over), not 250 ms.
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-window="tracker"]');
    return (
      el?.dataset.active === 'true' &&
      el
        .getAnimations({ subtree: true })
        .every((a) => a.effect?.getTiming().iterations === Infinity || a.playState !== 'running')
    );
  });
  expect((await taskPressed('tracker')) === 'true', 'taskbar button of the active window is not pressed');
  checked += await a11y('window');

  // ---- 4. move: the title bar can never leave the work area ------------------------------------
  const before = await rectOf('tracker');
  const dragLog = await dragTitle('tracker', 180, 90);
  const moved = await rectOf('tracker');
  expect(
    Math.abs(moved.x - before.x - 180) < 3 && Math.abs(moved.y - before.y - 90) < 3,
    `window did not follow the drag (${JSON.stringify(before)} -> ${JSON.stringify(moved)}); events: ${dragLog.join(' | ')}`,
  );
  // (Opus 5.5, part D) The title bar holds the pointer from the first move until the release.
  const typeAt = (type, from = 0) => {
    const at = dragLog.findIndex((line, i) => i >= from && line.split(' ')[1] === type);
    return at === -1 ? Infinity : at;
  };
  const down = typeAt('pointerdown');
  expect(
    typeAt('gotpointercapture', down) < typeAt('pointermove', down) &&
      typeAt('lostpointercapture', down) > typeAt('pointerup', down),
    `the title bar did not hold the pointer capture during the drag; events: ${dragLog.join(' | ')}`,
  );
  await dragTitle('tracker', 3000, 3000);
  const far = await rectOf('tracker');
  expect(far.x <= 1440 - 60 && far.y <= 870 - 20, 'window could be dragged out of the screen');
  await dragTitle('tracker', -3000, -3000);
  const near = await rectOf('tracker');
  expect(near.y >= 0 && near.x + near.w >= 60, 'window could be dragged out at the top left');
  await os((state) => state.setRect('tracker', { x: 200, y: 80 }));

  // (Opus 5.5, part D) A drag that starts while the program code still loads: the loading frame
  // gives way to the program and its title bar is replaced, the window must follow anyway.
  await os((state) => state.openWindow('alarms'));
  await page.locator('[data-window="alarms"] [data-titlebar]').first().waitFor({ state: 'visible' });
  const early0 = await rectOf('alarms');
  const earlyLog = await dragTitle('alarms', 160, 70, 8, { early: true });
  await page.waitForSelector('[data-window="alarms"] [data-app-ready]', { state: 'attached' });
  const early1 = await rectOf('alarms');
  expect(
    Math.abs(early1.x - early0.x - 160) < 3 && Math.abs(early1.y - early0.y - 70) < 3,
    `window did not follow a drag that started while its program was loading (${JSON.stringify(early0)} -> ${JSON.stringify(early1)}); events: ${earlyLog.join(' | ')}`,
  );
  const swapped = earlyLog.findIndex((line) => line.split(' ')[1] === 'lostpointercapture');
  const released = earlyLog.findIndex((line) => line.split(' ')[1] === 'pointerup');
  console.log(
    `[check] ${theme}: early drag ${Math.round(early1.x - early0.x)}/${Math.round(early1.y - early0.y)} px, title bar ${swapped !== -1 && swapped < released ? 'replaced during the drag' : 'kept'}`,
  );
  await os((state) => state.closeWindow('alarms'));
  await page.waitForSelector('[data-window="alarms"]', { state: 'detached' });

  // ---- 5. resize with a handle, down to the minimum size -----------------------------------------
  const r0 = await rectOf('tracker');
  await page.mouse.move(r0.x + r0.w - 1, r0.y + r0.h - 1);
  await page.mouse.down();
  await page.mouse.move(r0.x + r0.w + 79, r0.y + r0.h + 49, { steps: 5 });
  await page.mouse.up();
  const r1 = await rectOf('tracker');
  expect(
    Math.abs(r1.w - r0.w - 80) < 4 && Math.abs(r1.h - r0.h - 50) < 4,
    `resize handle failed (${r0.w}x${r0.h} -> ${r1.w}x${r1.h})`,
  );
  await page.mouse.move(r1.x + r1.w - 1, r1.y + r1.h - 1);
  await page.mouse.down();
  await page.mouse.move(r1.x + 20, r1.y + 20, { steps: 5 });
  await page.mouse.up();
  const r2 = await rectOf('tracker');
  expect(r2.w === 760 && r2.h === 560, `minimum size not kept (${r2.w}x${r2.h})`);
  await page.mouse.move(r2.x + 1, r2.y + 1);
  await page.mouse.down();
  await page.mouse.move(r2.x - 99, r2.y - 39, { steps: 5 });
  await page.mouse.up();
  const r3 = await rectOf('tracker');
  expect(Math.abs(r3.x - (r2.x - 100)) < 4 && Math.abs(r3.w - r2.w - 100) < 4, 'north-west handle failed');

  // ---- 6. maximise with a double click on the title, restore ---------------------------------------
  const title = page.locator('[data-window="tracker"] [class*="titleText"]').first();
  await title.dblclick();
  const max = await rectOf('tracker');
  expect(
    max.x === 0 && max.y === 0 && max.w === 1440 && max.h === 870,
    `maximise failed (${JSON.stringify(max)})`,
  );
  await title.dblclick();
  const restored = await rectOf('tracker');
  expect(Math.abs(restored.w - r3.w) < 2 && Math.abs(restored.x - r3.x) < 2, 'restore after maximise failed');

  // ---- 7. minimise and bring back through the taskbar ----------------------------------------------
  await page.click('[data-window="tracker"] button[aria-label="Minimieren"]:visible');
  await page.waitForTimeout(400);
  expect((await rectOf('tracker')).shown === false, 'minimised window is still shown');
  expect((await taskPressed('tracker')) === 'false', 'taskbar button stays pressed after minimise');
  await page.click('[data-task="tracker"]');
  await page.waitForTimeout(300);
  expect((await rectOf('tracker')).shown === true, 'taskbar button did not restore the window');

  // ---- 8. start menu, second window, focus -----------------------------------------------------------
  await page.keyboard.press('Tab');
  await page.click('[data-start="true"]');
  await page.getByRole('menuitem', { name: 'Programme' }).hover();
  await page.getByRole('menuitem', { name: 'Server', exact: true }).hover();
  await page.getByRole('menuitem', { name: 'SERVER_PANEL.exe' }).click();
  await page.waitForSelector('[data-window="panel"]');
  expect(
    (await rectOf('panel')).active && !(await rectOf('tracker')).active,
    'new window is not the active one',
  );
  expect(
    (await page.locator('[data-start-menu="true"]').count()) === 0,
    'start menu stays open after choosing a program',
  );
  await os((state) => state.setRect('panel', { x: 700, y: 300, w: 720, h: 460 }));
  await page.mouse.click(260, 200);
  expect(
    (await rectOf('tracker')).active &&
      (await taskPressed('tracker')) === 'true' &&
      (await taskPressed('panel')) === 'false',
    'click does not focus the window or the taskbar does not follow',
  );

  // ---- 9. shortcuts Alt+W, Alt+M, Alt+Q ------------------------------------------------------------------
  await page.keyboard.press('Alt+w');
  expect((await rectOf('panel')).active, 'Alt+W does not switch to the next window');
  await page.keyboard.press('Alt+m');
  await page.waitForTimeout(350);
  expect((await rectOf('panel')).shown === false, 'Alt+M does not minimise');
  await page.keyboard.press('Alt+w');
  await page.waitForTimeout(300);
  expect(
    (await rectOf('panel')).shown && (await rectOf('panel')).active,
    'Alt+W does not restore a minimised window',
  );
  await page.keyboard.press('Alt+q');
  expect((await rectOf('panel')) === null, 'Alt+Q does not close the active window');

  // ---- 10. security: PIN once per session for the archive, wrong PIN, lock, /auth ---------------------------
  await page.dblclick('[data-desk-icon="archive"]');
  await page.waitForSelector('[data-pin="true"]');
  checked += await a11y('pin dialog');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  expect((await rectOf('archive')) === null, 'archive opened although the PIN dialog was cancelled');
  await page.dblclick('[data-desk-icon="archive"]');
  await page.waitForSelector('[data-pin="true"]');
  for (let round = 1; round <= 3; round += 1) {
    await page.keyboard.type('0000');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
  }
  expect(
    (await page.textContent('[data-pin="true"]')).includes('Gesperrt für'),
    'no lock after three wrong PINs',
  );
  expect(
    await page.locator('[data-pin-confirm="true"]').isDisabled(),
    'confirm is not disabled while locked',
  );
  await page.keyboard.press('Escape');
  await page.dblclick('[data-desk-icon="archive"]');
  await page.waitForSelector('[data-pin="true"]');
  await page.getByRole('button', { name: 'Ziffer 4' }).click();
  await page.getByRole('button', { name: 'Ziffer 7' }).click();
  await page.keyboard.type('11');
  await page.click('[data-pin-confirm="true"]');
  await page.waitForSelector('[data-window="archive"]');
  await page.click('[data-window="archive"] button[aria-label="Schließen"]:visible');
  await page.dblclick('[data-desk-icon="archive"]');
  await page.waitForSelector('[data-window="archive"]');
  expect(
    (await page.locator('[data-pin="true"]').count()) === 0,
    'PIN asked twice in one session for the archive',
  );
  await page.keyboard.press('Alt+q');
  await page.evaluate(() => {
    window.__secure = 'pending';
    void window.__vault.dialogs.secure({ action: 'Prüflauf', auth: true }).then((ok) => {
      window.__secure = ok ? 'granted' : 'denied';
    });
  });
  await page.waitForSelector('[data-pin="true"]');
  await page.keyboard.type('2580');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-auth="waiting"]');
  expect((await page.textContent('[data-auth]')).includes('/auth 482913'), 'auth code missing');
  checked += await a11y('auth dialog');
  await page.waitForSelector('[data-auth="confirmed"]', { timeout: 7000 });
  await page.waitForSelector('[data-auth]', { state: 'detached', timeout: 4000 });
  await page.waitForFunction(() => window.__secure !== 'pending', null, { timeout: 4000 });
  expect(
    (await page.evaluate(() => window.__secure)) === 'granted',
    'action did not continue after the confirmation',
  );

  // ---- 11. ten windows: frame times while one of them is dragged -----------------------------------------------
  const ten = ['dna', 'chat', 'replay', 'players', 'map', 'inventory', 'alarms', 'panel', 'rollback'];
  await os((state, ids) => ids.forEach((id) => state.openWindow(id)), ten);
  await page.waitForTimeout(900);
  // (Opus 5.5) Since stage 6 REPLAY.exe builds its block world once after loading (about 1.5 s
  // on a software renderer); the drag is measured after that, it is about moving windows.
  await page.waitForSelector(
    '[data-window="replay"] [data-scene-ready], [data-window="replay"] div[data-replay-fallback] [data-replay-fallback]',
    {
      timeout: 120000,
    },
  );
  // (Opus 5.5) and after the 30-frame loading test of the auto quality (PLAN 12.8).
  await page.waitForFunction(
    () => !document.querySelector('[data-window="replay"] canvas[data-quality-test="running"]'),
    null,
    { timeout: 60000 },
  );
  await page.waitForTimeout(500);
  expect((await page.locator('[data-window]').count()) === 10, 'ten windows are not open');
  expect((await page.locator('[data-task]').count()) === 10, 'taskbar does not list ten windows');
  await page.evaluate(() => {
    window.__frames = [];
    let last = performance.now();
    const tick = (now) => {
      window.__frames.push(now - last);
      last = now;
      window.__raf = requestAnimationFrame(tick);
    };
    window.__raf = requestAnimationFrame(tick);
  });
  await dragTitle('rollback', -260, -120, 60);
  await dragTitle('rollback', 240, 130, 60);
  const frames = await page.evaluate(() => {
    cancelAnimationFrame(window.__raf);
    const list = window.__frames.slice(2);
    const sorted = [...list].sort((a, b) => a - b);
    return {
      count: list.length,
      avg: list.reduce((a, b) => a + b, 0) / list.length,
      p95: sorted[Math.floor(sorted.length * 0.95)],
      max: sorted[sorted.length - 1],
    };
  });
  console.log(
    `[check] ${theme}: 10 windows, drag: ${frames.count} frames, avg ${frames.avg.toFixed(1)} ms, p95 ${frames.p95.toFixed(1)} ms, max ${frames.max.toFixed(1)} ms`,
  );
  // Headless Chrome renders in software here; the limit is generous and only catches real stalls.
  expect(
    frames.avg < 34 && frames.p95 < 70,
    `dragging with ten windows stutters (avg ${frames.avg.toFixed(1)} ms, p95 ${frames.p95.toFixed(1)} ms)`,
  );

  // ---- 12. theme switch in the tray keeps every window ------------------------------------------------------------
  const layoutBefore = await os((state) =>
    state.windows.map((w) => `${w.id}:${w.x},${w.y},${w.w},${w.h}`).join('|'),
  );
  for (const next of ['watercolor', 'pixel', 'realistic', theme]) {
    await page.click(`[data-theme-button="${next}"]`);
    await page.waitForTimeout(450);
    expect((await page.getAttribute('html', 'data-theme')) === next, `tray switch to ${next} failed`);
  }
  expect(
    (await os((state) => state.windows.map((w) => `${w.id}:${w.x},${w.y},${w.w},${w.h}`).join('|'))) ===
      layoutBefore,
    'theme switch changed the windows',
  );
  await os((state) => [...state.windows].forEach((w) => state.closeWindow(w.id)));
  expect((await page.locator('[data-task]').count()) === 0, 'taskbar still lists closed windows');

  // ---- 13. desktop icons: drag snaps to the grid, rubber band, context menus --------------------------------------------
  const icon = page.locator('[data-desk-icon="trash"]');
  const ib = await icon.boundingBox();
  await page.mouse.move(ib.x + 45, ib.y + 20);
  await page.mouse.down();
  await page.mouse.move(ib.x + 45 + 265, ib.y + 20 + 70, { steps: 6 });
  await page.mouse.up();
  const ia = await icon.boundingBox();
  expect(
    ia.x === ib.x + 270 && ia.y === ib.y + 84,
    `icon did not snap to the grid (${ib.x},${ib.y} -> ${ia.x},${ia.y})`,
  );
  await page.mouse.move(700, 30);
  await page.mouse.down();
  await page.mouse.move(20, 230, { steps: 6 });
  const bandVisible = (await page.locator('[class*="marquee"]').count()) === 1;
  await page.mouse.up();
  expect(bandVisible, 'rubber band is not drawn');
  const picked = await page.locator('[data-desk-icon][class*="deskIconSelected"]').count();
  expect(picked >= 5, `rubber band selected ${picked} icons`);
  await page.mouse.click(900, 400, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Anordnen' }).click();
  const back = await icon.boundingBox();
  expect(back.x === ib.x && back.y === ib.y, 'Anordnen did not restore the grid');
  await page.click('[data-desk-icon="map"]', { button: 'right' });
  await page.getByRole('menuitem', { name: 'Umbenennen' }).click();
  await page.waitForSelector('[data-panel="prompt"]');
  await page.fill('[data-prompt="text"]', 'Meine Karte');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
  expect(
    (await page.textContent('[data-desk-icon="map"]')) === 'Meine Karte',
    'Umbenennen did not change the name of the icon',
  );
  await page.evaluate(() => window.__vault.os.getState().renameIcon('map', ''));

  // ---- 14. tray: volume, alarms; keyboard: start menu with Enter, arrows, Escape ---------------------------------------------
  await page.click('[data-tray="volume"]');
  await page.waitForSelector('[data-volume-pop="true"]');
  checked += await a11y('volume popup');
  await page.keyboard.press('Escape');
  expect(
    (await page.locator('[data-volume-pop="true"]').count()) === 0,
    'Escape does not close the volume popup',
  );
  await page.click('[data-tray="alarms"]');
  await page.waitForSelector('[data-window="alarms"]');
  await page.keyboard.press('Alt+q');
  await page.focus('[data-start="true"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-start-menu="true"]');
  checked += await a11y('start menu');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  expect(
    (await page.getByRole('menuitem', { name: 'Ermittlung' }).count()) === 1,
    'arrow keys do not open the submenu',
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  expect(
    (await page.locator('[data-start-menu="true"]').count()) === 0,
    'Escape does not close the start menu',
  );

  // ---- 15. log off and shut down -------------------------------------------------------------------------------------------------
  await page.click('[data-start="true"]');
  await page.getByRole('menuitem', { name: 'Abmelden' }).click();
  await page.waitForSelector('[data-modal="true"]');
  await page.getByRole('button', { name: 'Ja' }).click();
  await page.waitForSelector('[data-screen="login"]');
  await page.goto(`${base}/?start=desktop`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-screen="desktop"]');
  await page.click('[data-start="true"]');
  await page.getByRole('menuitem', { name: 'Herunterfahren' }).click();
  await page.getByRole('button', { name: 'Ja' }).click();
  await page.waitForSelector('[data-screen="power"]', { timeout: 6000 });
  checked += await a11y('off screen');
  await page.keyboard.press('Space');
  await page.waitForSelector('[data-screen="bios"]');

  // ---- 16. forced window states, banner, expired auth code, small screen -----------------------------------------------------------
  for (const state of ['loading', 'empty', 'error']) {
    await page.goto(`${base}/?start=desktop&open=tracker&state=${state}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`[data-window="tracker"] [data-state="${state}"]`);
    checked += await a11y(`state ${state}`);
  }
  await page.goto(`${base}/?start=desktop&open=rollback&banner=offline&auth=timeout`, {
    waitUntil: 'networkidle',
  });
  await page.waitForSelector('[data-banner="disconnected"]');
  expect(
    (await page.textContent('[data-tray="db"]')).includes('DB: GETRENNT'),
    'tray does not show the lost connection',
  );
  checked += await a11y('banner');
  await page.getByRole('button', { name: 'Erneut verbinden' }).click();
  await page.waitForSelector('[data-banner="disconnected"]', { state: 'detached', timeout: 5000 });
  await page.evaluate(() => {
    window.__secure = 'pending';
    void window.__vault.dialogs.secure({ action: 'Prüflauf', auth: true }).then((ok) => {
      window.__secure = ok ? 'granted' : 'denied';
    });
  });
  await page.waitForSelector('[data-pin="true"]');
  await page.keyboard.type('1357');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-auth="expired"]', { timeout: 6000 });
  expect((await page.textContent('[data-auth]')).includes('Code abgelaufen'), 'expired text missing');
  checked += await a11y('auth expired');
  await page.getByRole('button', { name: 'Neuen Code anfordern' }).click();
  await page.waitForSelector('[data-auth="waiting"]');
  expect((await page.textContent('[data-auth]')).includes('/auth 715204'), 'no new code after the request');
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-auth]', { state: 'detached' });
  await page.waitForFunction(() => window.__secure !== 'pending', null, { timeout: 3000 }).catch(() => {});
  expect((await page.evaluate(() => window.__secure)) === 'denied', 'cancel did not stop the action');
  await page.setViewportSize({ width: 1100, height: 640 });
  await page.waitForSelector('[data-small-screen="true"]');
  expect(
    (await page.textContent('[data-small-screen="true"]')).includes('Bildschirm zu klein'),
    'small screen notice missing',
  );
  checked += await a11y('small screen');
  await page.getByRole('button', { name: 'Trotzdem fortfahren' }).click();
  expect(
    (await page.locator('[data-small-screen="true"]').count()) === 0,
    'small screen notice cannot be dismissed',
  );
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(
    (await page.locator('[data-small-screen="true"]').count()) === 0,
    'notice shown at exactly 1280x720',
  );
  // Every window of the registry fits on 1280x720 together with the taskbar (PLAN 9).
  const fits = await page.evaluate(() => {
    const state = window.__vault.os.getState();
    [...state.windows].forEach((w) => state.closeWindow(w.id));
    const ids = [
      'archive',
      'dna',
      'tracker',
      'lockdown',
      'chat',
      'replay',
      'players',
      'map',
      'inventory',
      'alarms',
      'panel',
      'rollback',
      'admin',
      'forum',
      'settings',
      'trash',
      'properties',
      'about',
      'help',
      'notepad',
      'taskmgr',
      'textures',
    ];
    ids.forEach((id) => window.__vault.os.getState().openWindow(id));
    const area = window.__vault.os.getState().area;
    return window.__vault.os
      .getState()
      .windows.filter((w) => w.x < 0 || w.y < 0 || w.x + w.w > area.w || w.y + w.h > area.h)
      .map((w) => w.id);
  });
  expect(fits.length === 0, `windows do not fit on 1280x720: ${fits.join(', ')}`);
  expect((await page.locator('[data-task]').count()) === 22, 'registry does not hold 22 programs');

  await context.close();

  // ---- 17. reduced motion: boot as still frames, shorter, windows without the fly animation -------------------------------------------
  const calm = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    reducedMotion: 'reduce',
  });
  await calm.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const calmPage = await calm.newPage();
  calmPage.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning')
      fail(`reduced motion: console.${msg.type()}: ${msg.text()}`);
  });
  await calmPage.goto(base, { waitUntil: 'networkidle' });
  await calmPage.keyboard.press('Enter');
  await calmPage.waitForSelector('[data-screen="bios"]');
  expect(
    (await calmPage.textContent('[data-screen="bios"]')).includes('640 K'),
    'reduced motion: BIOS is not a still frame',
  );
  await calmPage.waitForSelector('[data-screen="logo"]', { timeout: 2500 });
  await calmPage.waitForSelector('[data-screen="login"]', { timeout: 3500 });
  await calmPage.goto(`${base}/?start=desktop&open=tracker`, { waitUntil: 'networkidle' });
  await calmPage.waitForSelector('[data-window="tracker"] [data-app-ready]', { state: 'attached' });
  await calmPage.keyboard.press('Alt+m');
  await calmPage.waitForTimeout(60);
  expect(
    (await calmPage.evaluate(
      () => getComputedStyle(document.querySelector('[data-window="tracker"]')).display,
    )) === 'none',
    'reduced motion: minimise still animates',
  );
  await calm.close();

  console.log(`[check] ${theme}: flow ok, ${checked} text nodes checked for contrast and size`);
}

await browser.close();
if (problems.length) {
  console.error(`[check] ${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check] all stage 2 checks passed');
