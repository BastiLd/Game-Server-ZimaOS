#!/usr/bin/env node
// Stage 9 check (PLAN 9.23, 9.24 and 14), written by Claude Opus 5.5. Per theme:
//   1. the six small P2 windows open, show their content and pass contrast and font size;
//      the trash empties only after the question, the desktop icon follows;
//   2. the app shortcuts Alt+W, Alt+M, Alt+Q and F1 and Esc on menus and dialogs;
//   3. a closed window opens again where it was, a reload restores the default;
//   4. every open window is role="dialog" with aria-labelledby on its title, every button
//      has a name, and axe-core finds no ARIA, name or role violations;
//   5. screensaver, blue screen (five clicks on the logo) and the desktop widget.
// Contrast is measured by scripts/lib/a11y.mjs (axe cannot resolve the ::before skins).
// Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright-core';
import { counts } from './lib/console.mjs';
import { measureContrast, measureFonts, MIN_FONT } from './lib/a11y.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const THEMES = (arg('--themes')?.split(',') ?? ['realistic', 'watercolor', 'pixel']).filter(Boolean);
const ONLY = arg('--only')?.split(',') ?? null;
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];
const flat = (text) => (text ?? '').replace(/­/g, '').replace(/\s+/g, ' ').trim();
const run = (name) => !ONLY || ONLY.includes(name);

/** The six small windows of 9.23 and a text each must show. */
const P2 = [
  ['trash', 'Papierkorb leeren'],
  ['properties', 'Allgemein'],
  ['about', 'VAULT-OS 95'],
  ['help', 'Erste Schritte'],
  ['notepad', 'Datei'],
  ['taskmgr', 'Anwendungen'],
];
/** axe rules about names, roles and ARIA; contrast is measured separately. */
const AXE_TAGS = ['wcag2a', 'wcag2aa'];

for (const theme of THEMES) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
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
  };
  const desktop = async (query = '') => {
    await page.goto(`${base}/?start=desktop${query}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector('[data-screen="desktop"]');
  };
  const launch = async (app, params) => {
    await page.evaluate(([id, p]) => void window.__vault.launch(id, p), [app, params]);
    await page.waitForSelector(`[data-window="${app}"] [data-app-ready]`, { state: 'attached' });
    // The mock provider answers after 150 to 600 ms (PLAN 9.24).
    await page.waitForSelector(`[data-window="${app}"] [data-state="loading"]`, { state: 'detached' });
  };
  const active = () => page.evaluate(() => window.__vault.os.getState().activeId);
  const windows = () =>
    page.evaluate(() =>
      window.__vault.os.getState().windows.map((w) => ({ id: w.id, minimized: w.minimized, x: w.x, y: w.y })),
    );
  const section = async (name, body) => {
    if (!run(name)) return;
    try {
      await body();
    } catch (err) {
      fail(`${name}: stopped: ${String(err.message).split('\n')[0]}`);
      await page.keyboard.press('Escape').catch(() => {});
    }
  };

  // ---- 1. the small P2 windows ----------------------------------------------------------------
  await section('windows', async () => {
    await desktop();
    for (const [app, text] of P2) {
      await launch(app, app === 'properties' ? { target: 'desktop' } : undefined);
      const content = flat(await page.locator(`[data-window="${app}"]`).innerText());
      expect(
        content.toLocaleLowerCase('de').includes(text.toLocaleLowerCase('de')),
        `${app}: missing "${text}"`,
      );
      await a11y(app);
      await page.evaluate((id) => window.__vault.os.getState().closeWindow(id), app);
    }
    // Emptying asks first; Esc keeps the files, Enter on "Ja" empties.
    await launch('trash');
    const rows = () => page.locator('[data-window="trash"] tbody tr').count();
    expect((await rows()) === 3, `trash: ${await rows()} rows instead of 3`);
    await page.click('[data-trash="empty"]');
    await page.waitForSelector('[data-modal="true"]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
    expect((await rows()) === 3, 'trash: Esc on the question emptied the trash');
    await page.click('[data-trash="empty"]');
    await page.click('[data-modal="true"] button[data-default="true"]');
    await page.waitForSelector('[data-window="trash"] [data-state="empty"]');
    const icon = await page.evaluate(() => window.__vault.system.getState().trash.length);
    expect(icon === 0, 'trash: store not empty after emptying');
  });

  // ---- 2. shortcuts, Esc on menus and dialogs -------------------------------------------------
  await section('keys', async () => {
    await desktop();
    await launch('notepad');
    await launch('about');
    expect((await active()) === 'about', 'keys: about is not active after opening');
    await page.keyboard.press('Alt+w');
    expect((await active()) === 'notepad', `keys: Alt+W activated ${await active()} instead of notepad`);
    await page.keyboard.press('Alt+m');
    const minimized = (await windows()).find((w) => w.id === 'notepad')?.minimized;
    expect(minimized === true, 'keys: Alt+M did not minimise notepad');
    expect((await active()) === 'about', `keys: after Alt+M ${await active()} is active instead of about`);
    await page.keyboard.press('Alt+q');
    expect(!(await windows()).some((w) => w.id === 'about'), 'keys: Alt+Q did not close about');
    await page.evaluate(() => window.__vault.os.getState().restoreWindow('notepad'));
    await page.keyboard.press('F1');
    await page.waitForSelector('[data-window="help"] [data-app-ready]', { state: 'attached' });
    expect((await active()) === 'help', 'keys: F1 did not open help');
    const topic = await page.evaluate(
      () => window.__vault.os.getState().windows.find((w) => w.id === 'help')?.params,
    );
    expect(
      topic?.topic === 'notepad',
      `keys: F1 opened help for ${JSON.stringify(topic)} instead of notepad`,
    );
    // Esc closes the open menu, then the dialog.
    await page.evaluate(() => window.__vault.os.getState().focusWindow('notepad'));
    await page.locator('[data-window="notepad"] [role="menubar"] [role="menuitem"]').first().click();
    await page.waitForSelector('[data-window="notepad"] [role="menu"]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-window="notepad"] [role="menu"]', { state: 'detached' });
    await page.keyboard.press('Control+s');
    await page.waitForFunction(() =>
      document.querySelector('[data-window="notepad"]')?.textContent.includes('Notizen.txt'),
    );
    await page.focus('[data-desk-icon="map"]');
    await page.keyboard.press('F2');
    await page.waitForSelector('[data-modal="true"]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
  });

  // ---- 3. window place per session ------------------------------------------------------------
  await section('memory', async () => {
    await desktop();
    await launch('notepad');
    const before = (await windows()).find((w) => w.id === 'notepad');
    const title = page.locator('[data-window="notepad"] [data-titlebar]').first();
    const box = await title.boundingBox();
    if (!box) throw new Error('notepad: no title bar');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 180, box.y + box.height / 2 + 120, { steps: 8 });
    await page.mouse.up();
    const moved = (await windows()).find((w) => w.id === 'notepad');
    expect(
      moved.x !== before.x || moved.y !== before.y,
      'memory: dragging the title bar did not move notepad',
    );
    await page.keyboard.press('Alt+q');
    await launch('notepad');
    const again = (await windows()).find((w) => w.id === 'notepad');
    expect(
      again.x === moved.x && again.y === moved.y,
      `memory: reopened at ${again.x}/${again.y} instead of ${moved.x}/${moved.y}`,
    );
    await desktop();
    await launch('notepad');
    const fresh = (await windows()).find((w) => w.id === 'notepad');
    expect(
      fresh.x === before.x && fresh.y === before.y,
      `memory: after a reload at ${fresh.x}/${fresh.y} instead of the default ${before.x}/${before.y}`,
    );
  });

  // ---- 4. roles, names and axe ----------------------------------------------------------------
  await section('aria', async () => {
    await desktop();
    for (const app of ['panel', 'players', 'alarms', 'trash', 'taskmgr', 'notepad']) await launch(app);
    const report = await page.evaluate(() => {
      const out = [];
      for (const host of document.querySelectorAll('[data-window]')) {
        const dialog = host.querySelector('[role="dialog"]');
        const id = dialog?.getAttribute('aria-labelledby');
        const label = id ? document.getElementById(id)?.textContent?.trim() : '';
        if (!dialog || !label) out.push(`${host.dataset.window}: no role="dialog" with a labelled title`);
      }
      for (const button of document.querySelectorAll('button, [role="button"]')) {
        const style = getComputedStyle(button);
        if (style.display === 'none' || style.visibility === 'hidden' || !button.getClientRects().length)
          continue;
        const name =
          button.getAttribute('aria-label') ||
          button.getAttribute('title') ||
          button.textContent.trim() ||
          (button.getAttribute('aria-labelledby') &&
            document.getElementById(button.getAttribute('aria-labelledby'))?.textContent.trim());
        if (!name) out.push(`button without a name: ${button.outerHTML.slice(0, 90)}`);
      }
      return out;
    });
    for (const line of report) fail(`aria: ${line}`);
    const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).disableRules(['color-contrast']).analyze();
    for (const violation of axe.violations)
      for (const node of violation.nodes.slice(0, 3))
        fail(`axe ${violation.id}: ${node.target.join(' ')} (${violation.help})`);
  });

  // ---- 5. screensaver, blue screen, widget ----------------------------------------------------
  await section('extras', async () => {
    await desktop();
    await page.mouse.click(900, 500, { button: 'right' });
    await page.getByText('Server-Status anzeigen').click();
    await page.waitForSelector('[data-widget="server"]');
    await a11y('widget');
    await page.evaluate(() => window.__vault.system.getState().setSaver(true));
    await page.waitForSelector(`[data-saver="${theme}"]`);
    await page.waitForTimeout(600);
    await page.keyboard.press('Shift');
    await page.waitForSelector('[data-saver]', { state: 'detached' });
    await launch('about');
    for (let i = 0; i < 5; i += 1) await page.click('[data-about-logo="true"]');
    await page.waitForSelector('[data-bsod="true"]');
    await a11y('bluescreen');
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-screen="bios"], [data-screen="logo"]', { timeout: 5000 });
    expect((await windows()).length === 0, 'bluescreen: windows survived the restart');
  });

  await context.close();
}

await browser.close();
if (problems.length) {
  console.log(`check:p2: ${problems.length} problem(s)`);
  for (const line of problems) console.log(`  ${line}`);
  process.exit(1);
}
console.log(`check:p2: all checks passed (${THEMES.join(', ')})`);
