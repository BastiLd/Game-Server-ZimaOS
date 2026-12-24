#!/usr/bin/env node
// (Opus 5.6) Round 1.5.0: every function that used to answer "In der Vorschau nicht verfügbar"
// really does something. Each section works like a user: click, type, confirm with the PIN,
// then look at the result in the window (and in the audit log or the downloaded file).
// Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { counts } from './lib/console.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const base = arg('--base') ?? 'http://localhost:3000';
const THEMES = (arg('--themes')?.split(',') ?? ['realistic']).filter(Boolean);
const ONLY = arg('--only')?.split(',') ?? null;
const SHOTS = arg('--shots');
const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(
  (p) => p && existsSync(p),
);
const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];
/** Longest wait for one step; the software renderer of the cloud machine is slow. */
const WAIT = Number(arg('--wait') ?? 12000);
const flat = (text) =>
  (text ?? '')
    .replace(/\u00ad/g, '')
    .replace(/\s+/g, ' ')
    .trim();

async function runTheme(theme) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce',
  });
  await context.addInitScript((t) => window.localStorage.setItem('vaultos.theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT);
  const fail = (message) => problems.push(`[${theme}] ${message}`);
  const expect = (condition, message) => {
    if (!condition) fail(message);
  };
  page.on('console', (msg) => {
    if (counts(msg)) fail(`console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => fail(`page error: ${err.message}`));
  const W = (app) => `[data-window="${app}"]`;
  const open = async (app, params) => {
    await page.goto(`${base}/?start=desktop`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__vault);
    await launch(app, params);
  };
  const launch = async (app, params) => {
    await page.evaluate(([id, p]) => window.__vault.os.getState().openWindow(id, p), [app, params]);
    await page.waitForSelector(`${W(app)} [data-app-ready]`, { state: 'attached' });
  };
  const pin = async () => {
    await page.waitForSelector('[data-pin="true"]');
    await page.keyboard.type('2580');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  };
  const auth = async () => {
    await page.waitForSelector('[data-auth]');
    await page.waitForSelector('[data-auth]', { state: 'detached', timeout: 9000 });
  };
  const yes = () => page.click('[data-modal="true"] button[data-default="true"]');
  const closed = () => page.waitForSelector('[data-modal="true"]', { state: 'detached' });
  const text = async (selector) => flat(await page.locator(selector).first().innerText());
  const has = async (selector, needles, where) => {
    const lower = (await text(selector)).toLocaleLowerCase('de');
    for (const needle of needles)
      expect(lower.includes(needle.toLocaleLowerCase('de')), `${where}: missing "${needle}"`);
  };
  const until = (selector, needle) =>
    page.waitForFunction(
      ([sel, wanted]) => document.querySelector(sel)?.textContent?.includes(wanted),
      [selector, needle],
    );
  const download = async (action) => {
    const [file] = await Promise.all([page.waitForEvent('download'), action()]);
    return { name: file.suggestedFilename(), data: await readFile(await file.path()) };
  };
  const menu = async (app, bar, item, sub) => {
    await page.locator(W(app)).getByRole('menuitem', { name: bar, exact: true }).click();
    await page.getByRole('menuitem', { name: item }).first().click();
    if (sub) await page.locator('[role^="menuitem"]').filter({ hasText: sub }).last().click();
  };
  const audit = () => page.evaluate(() => window.__vault.audit.getState().rows.map((r) => r.action));
  const shot = async (name) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${theme}-${name}.png` });
  };
  const section = async (name, body) => {
    if (ONLY && !ONLY.includes(name)) return;
    try {
      await body();
    } catch (err) {
      fail(`${name}: stopped: ${String(err.message).split('\n')[0]}`);
      await shot(`stopped-${name}`);
    }
  };

  await section('desktop', async () => {
    await open('trash');
    await page.click('[data-desk-icon="map"]', { button: 'right' });
    await page.getByRole('menuitem', { name: 'Umbenennen' }).click();
    await page.fill('[data-prompt="text"]', 'Karte von Basti');
    await page.keyboard.press('Enter');
    await closed();
    await page.reload({ waitUntil: 'networkidle' });
    await until('[data-desk-icon="map"]', 'Karte von Basti');
    await page.focus('[data-desk-icon="map"]');
    await page.keyboard.press('F2');
    await page.fill('[data-prompt="text"]', '');
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () => document.querySelector('[data-desk-icon="map"]').textContent === 'Karte',
    );
  });

  await section('trash', async () => {
    await open('trash');
    const rows = () => page.locator(`${W('trash')} tbody tr`).count();
    await page.click(`${W('trash')} tbody tr:has-text("alte_notizen.txt")`);
    await page.click('[data-trash="restore"]');
    await has('[data-modal="true"]', ['liegt wieder in C:\\VAULT\\NOTIZEN'], 'trash restore');
    await page.keyboard.press('Enter');
    await closed();
    expect((await rows()) === 2, 'trash: restoring did not remove the row');
    await page.click(`${W('trash')} tbody tr:has-text("test_lockdown.log")`);
    await page.click('[data-trash="purge"]');
    await yes();
    await closed();
    expect((await rows()) === 1, 'trash: purging did not remove the row');
  });

  await section('notepad', async () => {
    await open('notepad');
    const area = '[data-notepad="true"]';
    await page.fill(area, 'Schicht am 24.12.');
    await has(W('notepad'), ['Nicht gespeichert'], 'notepad unsaved');
    await page.press(area, 'Control+s');
    await has(W('notepad'), ['Notizen.txt', 'Gespeichert'], 'notepad saved');
    await menu('notepad', 'Format', 'Schriftgröße', 'Sehr groß');
    const size = await page.evaluate(
      (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize),
      area,
    );
    expect(size > 20, `notepad: font size is ${size}px after "Sehr groß"`);
    const file = await download(() => menu('notepad', 'Datei', 'Als Datei herunterladen'));
    expect(
      file.name === 'Notizen.txt' && file.data.toString() === 'Schicht am 24.12.',
      'notepad: wrong download',
    );
    await page.setInputFiles('[data-notepad-open="true"]', {
      name: 'neu.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('aus der Datei'),
    });
    await page.waitForFunction((s) => document.querySelector(s)?.value === 'aus der Datei', area);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__vault);
    await launch('notepad');
    await page.waitForFunction((s) => document.querySelector(s)?.value === 'Schicht am 24.12.', area);
  });

  await section('files', async () => {
    await open('panel');
    const win = W('panel');
    await page.click(`${win} [data-side-tab="files"]`);
    const row = (name) => page.locator(`${win} tbody tr`, { hasText: name });
    await row('ops.json').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Umbenennen' }).click();
    await page.fill('[data-prompt="text"]', 'whitelist.json');
    await has('[data-panel="prompt"]', ['gibt es hier schon'], 'rename to a taken name');
    expect(await page.isDisabled('[data-prompt="ok"]'), 'files: a taken name can be confirmed');
    await page.fill('[data-prompt="text"]', 'operatoren.json');
    await page.keyboard.press('Enter');
    await pin();
    await row('operatoren.json').waitFor();
    const file = await download(async () => {
      await row('operatoren.json').click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Herunterladen' }).click();
    });
    expect(
      file.name === 'operatoren.json' && JSON.parse(file.data.toString()).length === 1,
      'files: wrong download',
    );
    await row('operatoren.json').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Löschen' }).click();
    await yes();
    await pin();
    await row('operatoren.json').waitFor({ state: 'detached' });
    await launch('trash');
    await page.click(`${W('trash')} tbody tr:has-text("operatoren.json")`);
    await page.click('[data-trash="restore"]');
    await page.keyboard.press('Enter');
    await closed();
    await page.evaluate(() => window.__vault.os.getState().closeWindow('trash'));
    await row('operatoren.json').waitFor();

    // Text editor: save, reopen, size and list follow.
    await row('server.properties').dblclick();
    const editor = W('editor');
    await page.waitForSelector(`${editor} textarea`);
    const before = await page.inputValue(`${editor} textarea`);
    await page.fill(`${editor} textarea`, before.replace('max-players=20', 'max-players=44'));
    await page.press(`${editor} textarea`, 'Control+s');
    await pin();
    await has(editor, ['Gespeichert'], 'editor saved');
    await page.evaluate(() => window.__vault.os.getState().closeWindow('editor'));
    await row('server.properties').dblclick();
    await page.waitForFunction(
      (s) => document.querySelector(s)?.value.includes('max-players=44'),
      `${editor} textarea`,
    );
    await page.evaluate(() => window.__vault.os.getState().closeWindow('editor'));

    // Binary file: facts instead of a dead end.
    await row('world').first().dblclick();
    await row('region').dblclick();
    await row('r.0.0.mca').dblclick();
    await has(
      '[data-panel="file-facts"]',
      ['Regionsdatei', '/server/world/region/r.0.0.mca', '11,2 MB'],
      'binary file',
    );
    await shot('file-facts');
    await page.keyboard.press('Escape');
    await closed();
    await page.click(`${win} [data-files-up="true"]`);

    // NBT editor.
    await row('level.dat').dblclick();
    const nbt = W('nbt');
    await page.waitForSelector(`${nbt} [data-nbt-name]`);
    await page.click(`${nbt} [data-nbt-name="Data"]`);
    await page.keyboard.press('ArrowRight');
    await page.click(`${nbt} [data-nbt-name="SpawnX"]`);
    const old = await page.inputValue(`${nbt} [data-nbt-value="true"]`);
    await page.fill(`${nbt} [data-nbt-value="true"]`, /^\d+$/.test(old) ? '7' : old);
    if (/^\d+$/.test(old)) {
      await page.click(`${nbt} [data-nbt-apply="true"]`);
      await page.click(`${nbt} [data-nbt-save="true"]`);
      await pin();
      await has(nbt, ['Gespeichert', '0 Änderungen'], 'nbt saved');
    } else fail(`nbt: first tag has no number ("${old}")`);
    const snbt = await download(() => page.click(`${nbt} [data-nbt-download="true"]`));
    expect(snbt.name === 'level.dat.snbt' && /SpawnX: 7\b/.test(snbt.data.toString()), 'nbt: wrong download');
    const rows = await audit();
    for (const action of [
      'Datei umbenannt',
      'Datei gelöscht',
      'Datei wiederhergestellt',
      'Datei gespeichert',
      'NBT-Datei gespeichert',
    ])
      expect(rows.includes(action), `files: audit log lacks "${action}"`);
  });

  await section('backups', async () => {
    await open('panel');
    const win = W('panel');
    await page.click(`${win} [data-side-tab="backups"]`);
    await page.evaluate(() => window.__vault.files.getState().saveText('ops.json', '[]'));
    await page.click(`${win} tbody tr:has-text("backup-2026-12-06-0300.zip")`);
    await page.click(`${win} [data-backup-restore="true"]`);
    await yes();
    await pin();
    await auth();
    await page.waitForFunction(() =>
      document.querySelector('[data-modal="true"]')?.textContent.includes('ist wiederhergestellt'),
    );
    await page.keyboard.press('Enter');
    await closed();
    expect(
      await page.evaluate(() => window.__vault.files.getState().texts['ops.json'] === undefined),
      'backup: files not reset',
    );
    await page.waitForFunction(() => window.__vault.server.getState().status === 'online', null, {
      timeout: 15000,
    });
  });

  await section('schedules', async () => {
    await open('panel');
    const win = W('panel');
    await page.click(`${win} [data-side-tab="schedules"]`);
    await page.click(`${win} [data-schedule-add="true"]`);
    await page.locator('[data-panel="schedule"]').getByRole('combobox', { name: 'Aufgabe' }).click();
    await page.getByRole('option', { name: 'Befehl' }).click();
    await page.fill('[data-schedule-command="true"]', 'say Guten Abend');
    await page.fill('[data-schedule-time="true"]', '25:00');
    expect(await page.isDisabled('[data-schedule-save="true"]'), 'schedules: 25:00 is accepted');
    // The clock of the preview starts at 19:20:00; the next full minute is soon.
    const next = await page.evaluate(() => {
      const now = new Date(window.__vault.now() + 60000);
      return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    });
    await page.fill('[data-schedule-time="true"]', next);
    await shot('schedule');
    await page.click('[data-schedule-save="true"]');
    await closed();
    await has(`${win} [data-side-page="schedules"]`, ['say Guten Abend', next, 'Entfernen'], 'schedules');
    await page.click(`${win} [data-side-tab="console"]`);
    await page.waitForFunction(
      () => window.__vault.server.getState().lines.some((line) => line.text === '[Server] Guten Abend'),
      null,
      { timeout: 70000 },
    );
    await page.click(`${win} [data-side-tab="schedules"]`);
    await page.click(`${win} [data-schedule-remove]`);
    expect((await page.locator(`${win} [data-schedule-remove]`).count()) === 0, 'schedules: not removed');
  });

  await section('console', async () => {
    await open('panel');
    const input = `${W('panel')} [data-console-input="true"]`;
    const log = `${W('panel')} [data-console-log="true"]`;
    const send = async (command, answer) => {
      await page.fill(input, command);
      await page.press(input, 'Enter');
      await until(log, answer).catch(() => fail(`console: "${command}" does not answer "${answer}"`));
    };
    await send('help', 'Befehle: help, list');
    await send('say Hallo', '[Server] Hallo');
    await send('gibtsnicht', 'Unbekannter Befehl');
    await send('time set noon', 'auf 6000 gesetzt');
    await send('seed', 'Seed: [88492]');
    await send('kick', 'Aufruf: kick <Spieler>');
    await send('give SpielerX bread 3', 'SpielerX erhält 3× Brot');
    await send('kick KupferKarl zu laut', 'KupferKarl wurde vom Server geworfen: zu laut');
    await send('list', 'Es sind 4 von 20');
    await send('inspect 147 12 -14', 'Änderung');
    await page.fill(input, 'ki');
    await page.press(input, 'Tab');
    expect((await page.inputValue(input)) === 'kick', 'console: Tab does not complete a command');
    await page.fill(input, 'tell ');
    await page.press(input, 'Tab');
    const one = await page.inputValue(input);
    await page.press(input, 'Tab');
    const two = await page.inputValue(input);
    expect(/^tell \w+$/.test(one) && two !== one, `console: Tab gives "${one}", "${two}"`);
    const file = await download(() => page.click('[data-console-download="true"]'));
    expect(file.data.toString().includes('[Server] Hallo'), 'console: download lacks lines');
    await page.fill(input, 'stop');
    await page.press(input, 'Enter');
    await pin();
    await page.waitForFunction(() => window.__vault.server.getState().status === 'offline');
    await launch('players');
    await has(W('players'), ['Server offline'], 'players after stop');
  });

  await section('players', async () => {
    await open('players', { player: 'SpielerX' });
    const win = W('players');
    await page
      .locator(`${win} [role="tab"]`, { hasText: /Notizen/ })
      .first()
      .click();
    const act = async (kind, reason) => {
      await page.click(`${win} [data-sanction="${kind}"]`);
      expect(await page.isDisabled('[data-prompt="ok"]'), `${kind}: no reason needed`);
      await page.fill('[data-prompt="reason"]', reason);
      await shot(`sanction-${kind}`);
      await page.click('[data-prompt="ok"]');
      await pin();
    };
    await act('Verwarnung', 'Spam im Chat');
    await has(win, ['Spam im Chat', 'Verwarnt'], 'players warn');
    await act('Mute', 'weiter Spam');
    await has(win, ['1 Stunde: weiter Spam'], 'players mute');
    await act('Ban', 'dritter Verstoß');
    await has(win, ['dritter Verstoß', 'Gebannt', 'Offline', 'Ban aufheben'], 'players ban');
    await page.click(`${win} [data-sanction="pardon"]`);
    await pin();
    await page.waitForSelector(`${win} [data-sanction="Ban"]`);
  });

  await section('inventory', async () => {
    await open('inventory', { player: 'SpielerX' });
    const win = W('inventory');
    await page.waitForSelector(`${win} [data-slot]`);
    expect(
      await page.isDisabled(`${win} [data-inventory-action="Item entfernen"]`),
      'inventory: remove without a slot',
    );
    await page.click(`${win} [data-slot-item="torch"]`);
    await page.click(`${win} [data-inventory-action="Item entfernen"]`);
    await pin();
    await auth();
    await page.waitForSelector(`${win} [data-slot-item="torch"]`, { state: 'detached' });
    await page.click(`${win} [data-inventory-action="Item geben"]`);
    await page.locator('[data-panel="give"]').getByRole('combobox').click();
    await page.getByRole('option', { name: 'Fackel' }).click();
    await shot('give');
    await page.click('[data-give="ok"]');
    await pin();
    await auth();
    await page.waitForSelector(`${win} [data-slot-item="torch"]`);
    await page.click(`${win} [data-inventory-action="Inventar leeren"]`);
    await yes();
    await pin();
    await auth();
    await page.waitForFunction((s) => document.querySelectorAll(s).length === 0, `${win} [data-slot-item]`);
  });

  await section('admin', async () => {
    await open('admin');
    const win = W('admin');
    await page.click(`${win} [data-admin-teleport="true"]`);
    await pin();
    await until(`${win} [data-admin-watch-note]`, 'Du stehst jetzt bei');
    await page.fill(`${win} [data-admin-broadcast="true"]`, 'Neustart um 4 Uhr');
    await page.click(`${win} [data-admin-send="true"]`);
    await until(`${win} [data-admin-broadcast-note]`, 'gesendet');
    expect(
      await page.evaluate(() =>
        window.__vault.server.getState().lines.some((l) => l.text === '[Rundnachricht] Neustart um 4 Uhr'),
      ),
      'admin: broadcast is not in the console',
    );
  });

  await section('forum', async () => {
    await open('forum', { url: '/thema/mein-hafen' });
    const win = W('forum');
    const mod = (id) => page.click(`${win} [data-forum-mod="${id}"]`);
    await mod('pin');
    await mod('close');
    await has(win, ['Loslösen', 'Wieder öffnen', 'Angepinnt', 'Geschlossen'], 'forum pin and close');
    await mod('close');
    await mod('move');
    await page.locator('[data-panel="forum-move"]').getByRole('combobox').click();
    await page.locator('[role="option"][aria-selected="false"]').first().click();
    await shot('forum-move');
    await page.click('[data-forum-move="true"]');
    await closed();
    const title = await text(`${win} [data-forum-title]`);
    await mod('remove');
    await yes();
    await closed();
    await page.waitForSelector(`${win} [data-forum-title]`, { state: 'detached' });
    expect(!(await text(win)).includes(title), 'forum: deleted topic is still listed');
  });

  await section('security', async () => {
    await open('settings', { page: 'security' });
    const win = W('settings');
    const secret = await page.getAttribute(`${win} [data-2fa-secret]`, 'data-2fa-secret');
    await page.fill(`${win} [data-2fa-code="true"]`, '000000');
    await page.click(`${win} [data-2fa-confirm="true"]`);
    await has(win, ['Der Code stimmt nicht'], '2fa wrong code');
    await shot('security');
    const code = await totp(secret);
    await page.fill(`${win} [data-2fa-code="true"]`, code);
    await page.click(`${win} [data-2fa-confirm="true"]`);
    await page.waitForSelector(`${win} [data-2fa="on"]`);
    await page.fill(`${win} [data-ip-text="true"]`, '300.1.1.1');
    expect(await page.isDisabled(`${win} [data-ip-add="true"]`), 'security: 300.1.1.1 is accepted');
    await page.fill(`${win} [data-ip-text="true"]`, '192.168.68.0/24');
    await page.keyboard.press('Enter');
    await page.click(`${win} [data-ip-remove="192.168.68.0/24"]`);
    await page.waitForSelector(`${win} [data-ip-list="empty"]`);
    // Ending the own session leads to the login, which now wants the code of the app.
    await page.click(`${win} [data-session-end="own"]`);
    await yes();
    await page.waitForSelector('[data-screen="login"]');
    await page.fill('[data-login="password"]', 'x');
    const type = async (digits) => {
      for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, digits[i]);
      await page.click('[data-login="submit"]');
    };
    await type('123456');
    await has('[data-modal="true"]', ['Code'], 'login with a wrong code');
    await page.keyboard.press('Enter');
    await closed();
    await type(await totp(secret));
    await page.waitForSelector('[data-screen="desktop"]');
  });

  await section('map', async () => {
    await open('map');
    const win = W('map');
    for (const [world, words] of [
      ['Nether', ['Lavasee', 'Netherwüste']],
      ['Ende', ['Hauptinsel', 'Obsidiansäule']],
    ]) {
      await page.locator(`${win} [role="tab"]`, { hasText: world }).click();
      await has(win, words, `map ${world}`);
      await page.waitForTimeout(400);
      await shot(`map-${world}`);
      const file = await download(() =>
        page.locator(win).getByRole('button', { name: 'Karte speichern' }).click(),
      );
      expect(
        file.data.length > 5000 && file.data.subarray(1, 4).toString() === 'PNG',
        `map ${world}: no picture`,
      );
    }
  });

  await section('help', async () => {
    await open('help', { topic: 'textures' });
    await page.click('[data-help-app="textures"] button');
    await page.waitForSelector(`${W('textures')} [data-app-ready]`, { state: 'attached' });
  });

  await context.close();
  console.log(`[check:funktionen] ${theme}: done`);
}

/** The code an authenticator app shows; computed here independently of the page. */
async function totp(secret) {
  const { createHmac } = await import('node:crypto');
  const bits = [...secret]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', key).update(step).digest();
  const value = hash.readUInt32BE(hash[19] & 15) & 0x7fffffff;
  return String(value % 1000000).padStart(6, '0');
}

for (const theme of THEMES) await runTheme(theme);
await browser.close();
if (problems.length) {
  console.log(`[check:funktionen] ${problems.length} problem(s):`);
  for (const line of problems) console.log(`  ${line}`);
  process.exit(1);
}
console.log('[check:funktionen] every function does what it says');
