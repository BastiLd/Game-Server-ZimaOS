#!/usr/bin/env node
// (Opus 5.6) check:ui: every window, every tab, every control, in the three themes and in
// three sizes (default, smallest window, 1280x720). Nothing may be cut off, no text may leave
// its button, no control may lie on another one, every control must answer the mouse, and the
// focus mark and every list, menu and tooltip must be completely visible.
// Needs the dev server on http://localhost:3000.
//
//   npm run check:ui
//   npm run check:ui -- --themes pixel --apps panel,map --sizes default --shots /tmp/ui
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { argOf, launchBrowser } from './lib/browser.mjs';
import { installClip } from './lib/clip.mjs';
import { counts } from './lib/console.mjs';

const BASE = argOf('--base') ?? 'http://localhost:3000';
const list = (name, fallback) => (argOf(name) ? argOf(name).split(',') : fallback);
const THEMES = list('--themes', ['realistic', 'watercolor', 'pixel']);
const SIZES = list('--sizes', ['default', 'min', 'small']);
const SHOTS = argOf('--shots');
const SCALE = Number(argOf('--dpr') ?? 1);
const FAST = process.argv.includes('--no-hover');

const FORUM = [
  '/',
  '/bereich/allgemeines',
  '/thema/eisenschaufel-verschwunden',
  '/thema/mein-hafen',
  '/mitglieder',
  '/profil/SpielerA',
  '/suche?q=Laternen',
  '/neu?bereich=allgemeines',
  '/gibt-es-nicht',
];
const APPS = {
  archive: {},
  dna: {},
  tracker: {},
  lockdown: {},
  chat: {},
  replay: {},
  players: {},
  map: {},
  inventory: {},
  alarms: {},
  panel: {},
  rollback: {},
  admin: {},
  forum: { urls: FORUM },
  settings: {},
  trash: {},
  properties: { params: { target: 'archive' } },
  about: {},
  help: {},
  notepad: {},
  taskmgr: {},
  editor: { params: { path: 'plugins/VaultLog/config.yml' } },
  nbt: { params: { path: 'world/playerdata/7c1e5a90-3b2d-4f6a-9e41-0d8b2a6c5f13.dat' } },
  textures: {},
};
// Dialog windows cannot be made smaller, so they have no "min" size.
const FIXED = new Set(['properties', 'about']);
const WANTED = list('--apps', [...Object.keys(APPS), 'shell']);

const findings = [];
const note = (where, text) => findings.push(`${where}: ${text}`);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await launchBrowser({ scrollbars: true });

async function open(theme, viewport) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: SCALE,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce',
  });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.on('console', (m) => counts(m) && note(`${theme} console`, m.text().slice(0, 300)));
  page.on('pageerror', (e) => note(`${theme} page error`, e.message));
  await page.goto(`${BASE}/?start=desktop&quality=niedrig`, { waitUntil: 'load' });
  await page.waitForSelector('[data-screen="desktop"]');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => Boolean(window.__vault));
  await installClip(page);
  return { page, context };
}

/** Measures one picture of the interface; `root` limits it to one window. */
async function measure(page, where, root) {
  const r = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    return {
      text: window.__clip.texts(el),
      controls: window.__clip.controls(el),
      side: window.__clip.sideways(el),
    };
  }, root);
  if (!r) return note(where, `no ${root}`);
  for (const h of r.text.hard) note(where, `text cut ${h.px}px (${h.what}) by ${h.by}`);
  for (const h of r.text.soft) if (!h.titled) note(where, `ellipsis without title -${h.lost}px (${h.what})`);
  for (const c of r.controls)
    note(where, `${c.kind} ${c.px}px ${c.side ?? ''} (${c.what})${c.by ? ` by ${c.by}` : ''}`);
  for (const x of r.side) note(where, `scrolls sideways ${x.px}px (${x.what})`);
  return undefined;
}

const hovered = new Set();
/** Moves the real mouse over every control once per kind; every enabled one has to answer. */
async function hoverPass(page, where, root, theme) {
  const items = await page.evaluate((sel) => window.__clip.collect(document.querySelector(sel)), root);
  let n = 0;
  for (const [i, item] of items.entries()) {
    const id = `${theme}|${item.sig}`;
    if (hovered.has(id)) continue;
    hovered.add(id);
    const box = await page.evaluate((k) => window.__clip.rect(k), i);
    if (!box || box.width < 2) continue;
    await page.mouse.move(2, 2);
    const before = await page.evaluate((k) => window.__clip.look(k), i);
    const clip = SHOTS && {
      x: Math.max(0, box.x - 14),
      y: Math.max(0, box.y - 14),
      width: Math.min(420, box.width + 28),
      height: Math.min(160, box.height + 28),
    };
    const name = `${theme}-${where.split(' ')[1]?.replace(/[^\w]+/g, '_')}-${String((n += 1)).padStart(3, '0')}`;
    if (clip) await page.screenshot({ path: path.join(SHOTS, `h-${name}-a.png`), clip }).catch(() => {});
    await page.mouse.move(box.x + Math.min(box.width / 2, 60), box.y + box.height / 2);
    await page.waitForTimeout(30);
    const after = await page.evaluate((k) => window.__clip.look(k), i);
    if (clip) await page.screenshot({ path: path.join(SHOTS, `h-${name}-b.png`), clip }).catch(() => {});
    if (
      !item.disabled &&
      !item.quiet &&
      before === after &&
      /^(BUTTON|A|INPUT|TEXTAREA|SELECT|LABEL)$/.test(item.tag)
    )
      note(where, `no answer to the mouse (${item.what})`);
    if (item.disabled && before !== after) note(where, `disabled control answers the mouse (${item.what})`);
    // Tooltips open after 350 ms.
    if (await page.evaluate((k) => Boolean(window.__clip.list[k]?.closest('[class*="tipAnchor"]')), i)) {
      await page.waitForTimeout(420);
      for (const p of await page.evaluate(() => window.__clip.popup('[role="tooltip"]')))
        if (p.cut) note(where, `tooltip cut ${p.cut.px}px ${p.cut.side} (${p.what}) by ${p.cut.by}`);
    }
  }
  await page.mouse.move(2, 2);
}

const focused = new Set();
async function focusPass(page, where, root) {
  await page.keyboard.press('Tab');
  const items = await page.evaluate((sel) => window.__clip.collect(document.querySelector(sel)), root);
  for (const [i, item] of items.entries()) {
    if (item.disabled || item.tag === 'LABEL') continue;
    const r = await page.evaluate((k) => window.__clip.focusMark(k), i);
    if (!r) continue;
    const id = `${where}|${item.sig}|${r.cut?.side ?? ''}`;
    if (focused.has(id)) continue;
    focused.add(id);
    if (!r.mark) note(where, `no focus mark (${r.what})`);
    else if (r.cut) note(where, `focus mark cut ${r.cut.px}px ${r.cut.side} (${r.what}) by ${r.cut.by}`);
  }
}

/** Opens every select list of a window and looks whether it is completely visible. */
async function listPass(page, where, root) {
  const n = await page.locator(`${root} [role="combobox"]`).count();
  for (let i = 0; i < n; i += 1) {
    const box = page.locator(`${root} [role="combobox"]`).nth(i);
    if (!(await box.isVisible()) || !(await box.isEnabled())) continue;
    await box.scrollIntoViewIfNeeded();
    await box.click({ timeout: 3000 }).catch(() => note(where, `combobox ${i} cannot be clicked`));
    for (const p of await page.evaluate(() => window.__clip.popup('[role="listbox"]')))
      if (p.cut) note(where, `list cut ${p.cut.px}px ${p.cut.side} (${p.what}) by ${p.cut.by}`);
    await page.keyboard.press('Escape');
  }
}

/** Opens every menu of the menu bar and every submenu, and looks whether it is completely visible. */
async function menuPass(page, where, root) {
  const bars = page.locator(`${root} [role="menubar"] > span > button`);
  const n = await bars.count();
  for (let i = 0; i < n; i += 1) {
    await bars.nth(i).click();
    await openMenus(page, where);
    await page.keyboard.press('Escape');
    await page.mouse.move(2, 2);
  }
}

/** Walks through the open menu and its submenus with the mouse. */
async function openMenus(page, where, depth = 0) {
  const look = async () => {
    for (const p of await page.evaluate(() => window.__clip.popup('[role="menu"]')))
      if (p.cut) note(where, `menu cut ${p.cut.px}px ${p.cut.side} (${p.what}) by ${p.cut.by}`);
  };
  await look();
  const parents = page.locator('[role="menu"]').nth(depth).locator('> li > button[aria-haspopup="menu"]');
  const n = await parents.count();
  for (let i = 0; i < n; i += 1) {
    if (await parents.nth(i).isDisabled()) continue;
    await parents.nth(i).hover();
    await page.waitForTimeout(40);
    await openMenus(page, where, depth + 1);
  }
}

const settle = async (page) => {
  await page.waitForTimeout(200);
  await page
    .waitForFunction(() => !document.querySelector('main')?.innerText.includes('geladen …'), null, {
      timeout: 8000,
    })
    .catch(() => {});
};
async function shot(page, name) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

/** All tab paths of a window: outer tabs, and inside each the inner ones. */
async function eachTab(page, root, visit) {
  const lists = async () => page.locator(`${root} [role="tablist"]`).count();
  const count = await lists();
  if (count === 0) return visit('');
  const outer = page.locator(`${root} [role="tablist"]`).first();
  const total = await outer.locator('[role="tab"]').count();
  for (let i = 0; i < total; i += 1) {
    const tab = page.locator(`${root} [role="tablist"]`).first().locator('[role="tab"]').nth(i);
    const name = ((await tab.textContent()) ?? String(i)).trim();
    await tab.click();
    await settle(page);
    await visit(name);
    const inner = await lists();
    for (let k = 1; k < inner; k += 1) {
      const tabs = page.locator(`${root} [role="tablist"]`).nth(k).locator('[role="tab"]');
      const m = await tabs.count();
      for (let j = 1; j < m; j += 1) {
        const label = ((await tabs.nth(j).textContent()) ?? String(j)).trim();
        await tabs.nth(j).click();
        await settle(page);
        await visit(`${name} > ${label}`);
      }
    }
  }
  return undefined;
}

async function runApp(page, theme, size, app) {
  const root = `[data-window="${app}"]`;
  const spec = APPS[app];
  await page.evaluate(
    ([id, params, mode]) => {
      const os = window.__vault.os;
      for (const win of [...os.getState().windows]) os.getState().closeWindow(win.id);
      os.setState({ lastRects: {} });
      os.getState().grantPinScope(id);
      os.getState().openWindow(id, params ?? {});
      if (mode === 'min') os.getState().setRect(id, { w: 1, h: 1 });
    },
    [app, spec.params, size],
  );
  await page.waitForSelector(`${root} [data-app-ready="${app}"]`, { state: 'attached', timeout: 30000 });
  if (app === 'archive' || app === 'replay')
    await page
      .waitForSelector(`${root} [data-scene-ready], ${root} [data-archive-list]`, { timeout: 90000 })
      .catch(() => {});
  await page.waitForTimeout(300);
  await settle(page);
  await menuPass(page, `${theme}/${size} ${app}:menu`, root);
  const visit = async (name) => {
    const where = `${theme}/${size} ${app}${name ? `:${name}` : ''}`;
    await measure(page, where, root);
    await shot(page, `${size}-${app}${name ? `-${name.replace(/[^\wäöüß]+/gi, '_')}` : ''}-${theme}`);
    if (size === 'min' || size === 'default') await listPass(page, where, root);
    if (!FAST && size === 'default') {
      await focusPass(page, where, root);
      await hoverPass(page, where, root, theme);
    }
  };
  if (spec.urls)
    for (const url of spec.urls) {
      await page.fill(`${root} [data-browser-address="true"]`, `http://forum.eichenhain.lan${url}`);
      await page.press(`${root} [data-browser-address="true"]`, 'Enter');
      await settle(page);
      await visit(url);
    }
  else await eachTab(page, root, visit);
}

async function runShell(page, theme, size) {
  const where = (name) => `${theme}/${size} shell:${name}`;
  await page.evaluate(() => {
    const os = window.__vault.os.getState();
    for (const win of [...os.windows]) os.closeWindow(win.id);
  });
  await measure(page, where('desktop'), 'main');
  await shot(page, `${size}-shell-desktop-${theme}`);
  if (!FAST && size === 'default') {
    await focusPass(page, where('desktop'), 'main');
    await hoverPass(page, where('desktop'), 'main', theme);
  }
  await page.click('[data-start="true"]');
  await openMenus(page, where('start menu'));
  await shot(page, `${size}-shell-start-${theme}`);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // Context menus: in the corner of the desktop (worst place), on an icon, on the taskbar.
  const view = page.viewportSize();
  for (const [name, x, y] of [
    ['corner menu', view.width - 6, view.height - 60],
    ['icon menu', 60, 60],
    ['taskbar menu', view.width / 2, view.height - 12],
  ]) {
    await page.mouse.click(x, y, { button: 'right' });
    await openMenus(page, where(name));
    await shot(page, `${size}-shell-${name.replace(' ', '_')}-${theme}`);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
  await page.click('[data-tray="volume"]');
  await settle(page);
  await measure(page, where('volume'), 'main');
  await shot(page, `${size}-shell-volume-${theme}`);
  await page.keyboard.press('Escape');
}

const runs = THEMES.flatMap((theme) => SIZES.map((size) => ({ theme, size })));
await Promise.all(
  Array.from({ length: Math.min(3, runs.length) }, async () => {
    for (let run = runs.shift(); run; run = runs.shift()) {
      const { theme, size } = run;
      const viewport = size === 'small' ? { width: 1280, height: 720 } : { width: 1440, height: 900 };
      const { page, context } = await open(theme, viewport);
      for (const app of WANTED) {
        if (size === 'min' && FIXED.has(app)) continue;
        try {
          if (app === 'shell') await runShell(page, theme, size);
          else await runApp(page, theme, size, app);
        } catch (error) {
          note(`${theme}/${size} ${app}`, `stopped: ${String(error.message).split('\n')[0]}`);
        }
      }
      await context.close();
    }
  }),
);
await browser.close();

if (findings.length) {
  const unique = [...new Set(findings)];
  console.error(`[check-ui] ${unique.length} finding(s):`);
  for (const f of unique) console.error(`  ${f}`);
  process.exit(1);
}
console.log('[check-ui] nothing cut off, every control answers');
