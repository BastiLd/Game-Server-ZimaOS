#!/usr/bin/env node
// (Opus 5.5) Stage 10 checks, B3 to B5: the alpha label on the start logo, in the tray and in
// the about dialog; the alpha notice before the login appears exactly once per visitor and
// not again after a reload; the trademark note in the login window and the about dialog; no
// feedback or community entry while the constants in config/brand.ts are empty. Everything
// runs at 1280 × 720, the smallest supported size, where the tray must not wrap or push
// anything aside. Needs a running server on http://localhost:3000 (or --base).
import { argOf, launchBrowser } from './lib/browser.mjs';
import { counts } from './lib/console.mjs';
import { measureContrast, measureFonts, MIN_FONT } from './lib/a11y.mjs';

const base = argOf('--base') ?? 'http://localhost:3000';
const THEMES = (argOf('--themes') ?? 'realistic,watercolor,pixel').split(',').filter(Boolean);
const ALPHA = 'ALPHA 0.1';
const NOTICE = 'Alpha 0.1. Alle Daten sind erfunden. Gib keine echten Passwörter ein.';
const MOJANG =
  'Kein offizielles Minecraft-Produkt. Nicht von Mojang oder Microsoft genehmigt oder damit verbunden.';

const browser = await launchBrowser();
const problems = [];

for (const theme of THEMES) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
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
  const notices = () => page.locator('[data-alpha-notice]').count();
  const toLogin = async (watchLogo) => {
    await page.waitForSelector('[data-screen="power"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-screen="bios"]');
    if (watchLogo) {
      // B3: the label on the start logo; the boot shows the logo after the BIOS text.
      await page.waitForSelector('[data-screen="logo"]', { timeout: 10000 });
      const label = await page.textContent('[data-alpha-label="boot"]');
      expect(label?.trim() === ALPHA, `start logo shows "${label}"`);
      await a11y('start logo');
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-screen="login"]');
  };

  try {
    // ---- first visit: the notice opens over the login, exactly once --------------------------
    await page.goto(base, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await toLogin(true);
    await page.waitForSelector('[data-alpha-notice]');
    await page.waitForTimeout(800);
    expect((await notices()) === 1, `first visit shows ${await notices()} notices`);
    const dialog = page.locator('[data-modal="true"]').filter({ has: page.locator('[data-alpha-notice]') });
    const text = (await dialog.innerText()).replace(/\s+/g, ' ');
    expect(text.includes(NOTICE), `notice text is "${text}"`);
    // The pixel theme writes titles in capitals (CSS), so the title is compared without case.
    expect(text.toLowerCase().startsWith('hinweis'), `notice title is not "Hinweis": "${text.slice(0, 30)}"`);
    const focusInNotice = await page.evaluate(
      () =>
        document.activeElement?.closest('[data-modal="true"]')?.querySelector('[data-alpha-notice]') !== null,
    );
    expect(focusInNotice, 'the notice does not hold the focus, typing would reach the login form');
    await a11y('alpha notice');
    // B5: the trademark note in the login window.
    const legal = (await page.textContent('[data-legal="login"]'))?.trim();
    expect(legal === MOJANG, `login note is "${legal}"`);
    expect((await page.locator('[data-legal="login"] a').count()) === 0, 'contact link shown while empty');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-alpha-notice]', { state: 'detached' });
    await page.waitForTimeout(800);
    expect((await notices()) === 0, 'the notice came back after closing it');
    await a11y('login');

    // ---- reload: the notice stays away ------------------------------------------------------
    await page.reload({ waitUntil: 'load' });
    await toLogin(false);
    await page.waitForTimeout(1500);
    expect((await notices()) === 0, 'the notice appears again after a reload');

    // ---- login and desktop ------------------------------------------------------------------
    await page.fill('[data-login="password"]', 'alpha');
    for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, String(i + 1));
    await page.click('[data-login="submit"]');
    await page.waitForSelector('[data-screen="desktop"]', { timeout: 15000 });
    await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
    expect((await notices()) === 0, 'the notice appears on the desktop');

    // B3: tray label at 1280 px: one line, fully inside the window, nothing pushed out.
    const tray = await page.evaluate(() => {
      const label = document.querySelector('[data-alpha-label="tray"]');
      const trayEl = label?.closest('[role="group"]');
      if (!label || !trayEl) return null;
      const r = label.getBoundingClientRect();
      const kids = [...trayEl.children].map((el) => el.getBoundingClientRect());
      const bar = trayEl.parentElement.getBoundingClientRect();
      return {
        text: label.textContent.trim(),
        oneLine: label.scrollHeight <= label.clientHeight + 1 && label.scrollWidth <= label.clientWidth + 1,
        height: r.height,
        lineHeight: parseFloat(getComputedStyle(label).lineHeight) || r.height,
        sameRow: kids.every((k) => Math.abs(k.top + k.height / 2 - (r.top + r.height / 2)) < 6),
        inside: kids.every((k) => k.width > 0 && k.left >= bar.left - 1 && k.right <= window.innerWidth + 1),
        barOverflow: trayEl.parentElement.scrollWidth > trayEl.parentElement.clientWidth + 1,
      };
    });
    expect(tray !== null, 'no alpha label in the tray');
    if (tray) {
      expect(tray.text === ALPHA, `tray label is "${tray.text}"`);
      expect(tray.oneLine && tray.height < tray.lineHeight * 1.8, 'tray label wraps');
      expect(tray.sameRow, 'tray items are not on one row');
      expect(tray.inside, 'a tray item is cut off or pushed out at 1280 px');
      expect(!tray.barOverflow, 'the taskbar overflows at 1280 px');
    }
    await a11y('desktop');

    // B4: no feedback entry in the start menu while FEEDBACK_URL is empty.
    await page.click('[data-start="true"]');
    const menu = await page.locator('[data-start-menu="true"]').innerText();
    expect(!menu.includes('Feedback geben'), 'start menu shows "Feedback geben" while FEEDBACK_URL is empty');
    await page.getByRole('menuitem', { name: 'Programme' }).hover();
    await page.getByRole('menuitem', { name: 'System', exact: true }).hover();
    await page.getByRole('menuitem', { name: 'ÜBER VAULT-OS 95' }).click();
    await page.waitForSelector('[data-window="about"] [data-legal="about"]');
    const about = await page.evaluate(() => ({
      alpha: document.querySelector('[data-alpha-label="about"]')?.textContent.trim(),
      legal: document.querySelector('[data-legal="about"]')?.textContent.trim(),
      links: document.querySelectorAll('[data-window="about"] [data-link]').length,
      clipped: (() => {
        const box = document.querySelector('[data-window="about"]');
        const last = [...box.querySelectorAll('button')].pop();
        return last ? last.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom : true;
      })(),
    }));
    expect(about.alpha === ALPHA, `about shows "${about.alpha}"`);
    expect(about.legal === MOJANG, `about note is "${about.legal}"`);
    expect(about.links === 0, 'about shows community or contact links while the constants are empty');
    expect(!about.clipped, 'the buttons of the about dialog are cut off');
    await a11y('about');

    // B4: HILFE.hlp without the link block.
    await page.keyboard.press('Escape');
    await page.click('[data-start="true"]');
    await page.getByRole('menuitem', { name: 'Hilfe' }).click();
    await page.waitForSelector('[data-window="help"] [data-help-topic]');
    expect(
      (await page.locator('[data-help-links]').count()) === 0,
      'HILFE.hlp shows feedback or community while the constants are empty',
    );
  } catch (err) {
    fail(`aborted: ${err.message.split('\n')[0]}`);
  }
  console.log(`[check:alpha] ${theme}: done`);
  await context.close();
}

await browser.close();
if (problems.length) {
  console.error(`[check:alpha] ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check:alpha] all stage 10 alpha checks passed');
