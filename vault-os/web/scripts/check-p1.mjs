#!/usr/bin/env node
// Stage 4 checks (PLAN 14, stage 4): the nine P1 windows show the fixed values of PLAN 9.14
// to 9.22, their actions answer (preview, PIN, /auth, "nicht verfügbar"), the settings
// write the generated config.yml, the tray bell follows the alarm feed, and every window
// reaches its loading, empty and error state through ?state=.
// Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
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
const NOT_AVAILABLE = 'Diese Funktion ist in der Vorschau nicht verfügbar.';
const flat = (text) => (text ?? '').replace(/­/g, '').replace(/\s+/g, ' ').trim();

const ROLLBACK_ROWS = [
  ['00:33:11.300', 'Stolperdraht', '147, 12, -14', 'ruhend → ausgelöst', 'SpielerX'],
  ['00:33:11.350', 'Redstone-Leitung', '146, 2, -15', 'aus → an', 'Redstone'],
  ['00:33:12.100', 'Redstone-Lampe', '146, -6, -17', 'aus → an', 'Redstone'],
  ['00:33:14.200', 'Hebel', '146, -7, -17', 'aus → an', 'SpielerZ'],
  ['00:33:14.250', 'Redstone-Leitung', '146, -7, -16', 'aus → an', 'Redstone'],
  ['00:33:15.904', 'Kolben (Kolbentür)', '144, 12, -14', 'eingefahren → ausgefahren', 'Redstone'],
];
const AUDIT_ROWS = [
  ['07.12.2026 19:15:06', 'ADMIN_01', 'Anmeldung am Web-Panel (2FA bestätigt)'],
  ['07.12.2026 03:00:12', 'System', 'Backup erstellt (1,84 GB)'],
  ['07.12.2026 01:04:10', 'ADMIN_01', 'Verwarnung ausgesprochen', 'SpielerX'],
  ['07.12.2026 01:02:48', 'ADMIN_01', 'Lockdown aufgehoben', 'SpielerX, 2026-LCK-0007'],
  ['07.12.2026 00:36:40', 'ADMIN_01', 'In den Verhörraum versetzt', 'SpielerX'],
  ['07.12.2026 00:36:10', 'ADMIN_01', 'Lockdown ausgelöst', 'SpielerX, 2026-LCK-0007'],
  ['07.12.2026 00:36:07', 'ADMIN_01', 'In-Game-Bestätigung (Stufe 3)'],
  ['07.12.2026 00:36:02', 'ADMIN_01', 'Sicherheits-PIN bestätigt (Stufe 2)'],
  ['07.12.2026 00:21:14', 'ADMIN_01', 'Anmeldung am Web-Panel (2FA bestätigt)'],
];
const ALARMS = [
  ['00:30:12', '#item-alarm', 'Kritisch', 'Wertgegenstand von Nicht-Besitzer entnommen', '2026-ITM-88492'],
  ['00:33:11', '#redstone-falle', 'Warnung', 'Falle ausgelöst', 'Stolperdraht (147, 12, -14)'],
  ['00:36:10', '#lockdown', 'Kritisch', 'Lockdown ausgelöst', '2026-LCK-0007'],
  ['00:38:40', '#item-alarm', 'Warnung', 'Item in Lava zerstört', '(153, 11, -10)'],
  ['00:41:55', '#combat-log', 'Kritisch', 'Verlassen während des Lockdowns', 'NPC-Klon'],
  ['00:44:03', '#combat-log', 'Hinweis', 'Wiedereintritt, sofort wieder im Lockdown', 'SpielerX'],
  ['03:00:12', '#system', 'Info', 'Backup erfolgreich', '1,84 GB'],
  ['17:20:30', '#sicherheit', 'Hinweis', 'Watchlist-Spieler beigetreten', 'Spawn (12, 68, -45)'],
  ['17:20:30', '#system', 'Info', 'Verbindung getrennt (Timed out)', '(-310, 70, 205)'],
  ['19:09:31', '#system', 'Warnung', 'TPS-Einbruch', '14,2 TPS für 38 Sekunden'],
];
const P1 = ['panel', 'players', 'map', 'inventory', 'rollback', 'forum', 'settings', 'admin', 'alarms'];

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
    if (msg.type() === 'error' || msg.type() === 'warning') fail(`console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => fail(`page error: ${err.message}`));
  let checked = 0;
  const a11y = async (where) => {
    const contrast = await measureContrast(page);
    for (const line of contrast.bad) fail(`${where}: contrast below 4.5:1: ${line}`);
    for (const [el, size] of await measureFonts(page, MIN_FONT[theme]))
      fail(`${where}: font below ${MIN_FONT[theme]} px: ${el} = ${size}px`);
    checked += contrast.checked;
  };
  const textOf = async (selector) => flat(await page.locator(selector).first().innerText());
  const has = async (selector, needles, where) => {
    const text = await textOf(selector);
    // Badges and pixel buttons are upper case through CSS, innerText follows that.
    const lower = text.toLocaleLowerCase('de');
    for (const needle of needles)
      expect(lower.includes(needle.toLocaleLowerCase('de')), `${where}: missing "${needle}"`);
    return text;
  };
  const open = async (app, extra = '') => {
    await page.goto(`${base}/?start=desktop&open=${app}${extra}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector(`[data-window="${app}"] [data-app-ready]`, { state: 'attached' });
  };
  const enterPin = async () => {
    await page.waitForSelector('[data-pin="true"]');
    await page.keyboard.type('2580');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  };
  const passAuth = async () => {
    await page.waitForSelector('[data-auth="waiting"]');
    await page.waitForSelector('[data-auth]', { state: 'detached', timeout: 9000 });
  };
  /** The "nicht verfügbar" dialog is open; closes it. */
  const expectNotAvailable = async (where) => {
    await page.waitForSelector('[data-modal="true"]');
    expect(
      (await textOf('[data-modal="true"]')).includes(NOT_AVAILABLE),
      `${where}: no "nicht verfügbar" dialog`,
    );
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
  };
  const pick = async (win, label, text) => {
    await page.locator(win).getByRole('combobox', { name: label, exact: true }).click();
    await page.locator(`${win} [role="option"]`, { hasText: text }).first().click();
  };
  const sideTab = (win, id) => page.click(`${win} [data-side-tab="${id}"]`);
  const run = (name) => !ONLY || ONLY.includes(name);
  /** One failing step must not hide the findings of the other sections. */
  const section = async (name, body) => {
    try {
      await body();
    } catch (err) {
      fail(`${name}: stopped: ${String(err.message).split('\n')[0]}`);
      await page.keyboard.press('Escape').catch(() => {});
    }
  };

  // ---- 1. SERVER_PANEL ------------------------------------------------------------------------------
  if (run('panel'))
    await section('panel', async () => {
      const win = '[data-window="panel"]';
      await open('panel');
      await page.waitForSelector(`${win} [data-console-log="true"]`);
      await has(
        `${win} [data-panel-header]`,
        ['EICHENHAIN', 'ONLINE', 'Paper 1.21.4 (Mock)', '3 Tage 14:22', '5/20'],
        'panel header',
      );
      await a11y('panel console');
      await page.fill(`${win} [data-console-input="true"]`, 'list');
      await page.press(`${win} [data-console-input="true"]`, 'Enter');
      await page.waitForFunction(
        (sel) => document.querySelector(sel)?.textContent?.includes('Es sind 5 von 20 Spielern online'),
        `${win} [data-console-log="true"]`,
      );
      await sideTab(win, 'resources');
      await page.waitForSelector(`${win} [data-chart="cpu"] svg`);
      await a11y('panel resources');
      await sideTab(win, 'backups');
      await page.waitForSelector(`${win} [data-backup-now="true"]`);
      await has(
        `${win} [data-side-page="backups"]`,
        [
          'backup-2026-12-07-0300.zip',
          '1,84 GB',
          'vor-rollback-test.zip',
          'Aufbewahrung: 20 Backups oder 30 Tage',
        ],
        'panel backups',
      );
      await a11y('panel backups');
      await sideTab(win, 'schedules');
      await page.waitForSelector(`${win} [data-schedule="backup"]`);
      await has(`${win} [data-side-page="schedules"]`, ['03:00', '03:30', '04:00'], 'panel schedules');
      await a11y('panel schedules');
      await sideTab(win, 'files');
      await page.waitForSelector(`${win} [data-files-path="true"]`);
      await a11y('panel files');
      // The server state is global: the tray turns red.
      await page.evaluate(() => window.__vault.server.getState().stop());
      await page.waitForSelector('[data-tray-server="down"]', { timeout: 9000 });
      await a11y('panel offline');
    });

  // ---- 2. SPIELER ---------------------------------------------------------------------------------------
  if (run('players'))
    await section('players', async () => {
      const win = '[data-window="players"]';
      await open('players');
      await page.waitForSelector(`${win} [data-player-row="SpielerX"]`);
      await has(win, ['Alle 14', 'Online 5', 'Offline 9', 'Gebannt 1', 'Verwarnt 2'], 'players chips');
      await page.click(`${win} [data-player-row="SpielerX"]`);
      await page.waitForSelector(`${win} [data-dossier-of="SpielerX"]`);
      await has(
        `${win} [data-dossier-of="SpielerX"]`,
        ['14.09.2026', '63 h 12 min', '41', '17:20:30', '12, 68, -45', '1.21.4', '•••.•••.•••.•••'],
        'players dossier',
      );
      await a11y('players overview');
      await page.click(`${win} [data-dossier-ip="true"]`);
      await enterPin();
      await page.waitForFunction(
        (sel) => document.querySelector(sel)?.textContent?.includes('203.0.113.'),
        `${win} [data-dossier-of="SpielerX"]`,
      );
      await page.locator(`${win} [role="tab"]`, { hasText: 'Akten' }).first().click();
      await has(
        `${win} [data-dossier-of="SpielerX"]`,
        ['2026-ITM-88492', '2026-LOG-0412', '2026-LCK-0007', '2026-PER-0031'],
        'players cases',
      );
      await a11y('players cases');
      await page.locator(`${win} [role="tab"]`, { hasText: 'Statistik' }).first().click();
      await a11y('players stats');
    });

  // ---- 3. INVENTAR ------------------------------------------------------------------------------------
  if (run('inventory'))
    await section('inventory', async () => {
      const win = '[data-window="inventory"]';
      await open('inventory');
      await page.waitForSelector(`${win} [data-slot="hotbar:0"]`);
      await page.locator(win).getByRole('combobox', { name: 'Zeitpunkt', exact: true }).click();
      await has(
        `${win} [role="listbox"]`,
        [
          'Live (19:20:00)',
          'Beim Beitritt 17:20:30',
          '00:30:12.337 nach Entnahme',
          '00:33:42.540 nach Aufheben',
        ],
        'inventory moments',
      );
      await page.locator(`${win} [role="option"]`, { hasText: 'nach Entnahme' }).first().click();
      await page.waitForSelector(
        `${win} [data-inventory-moment="taken"] [data-slot="hotbar:3"][data-slot-item="iron_shovel"]`,
      );
      await page.click(`${win} [data-slot-item="iron_shovel"]`);
      await a11y('inventory snapshot');
    });

  // ---- 4. KARTE --------------------------------------------------------------------------------------------
  if (run('map'))
    await section('map', async () => {
      const win = '[data-window="map"]';
      const canvas = `${win} [data-map-canvas="true"]`;
      await open('map');
      await page.waitForSelector(canvas);
      await page.waitForTimeout(500);
      const hoverBlock = async (x, z) => {
        const view = await page.locator(canvas).evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return {
            left: rect.left,
            top: rect.top,
            w: rect.width,
            h: rect.height,
            cx: Number(el.dataset.mapCx),
            cz: Number(el.dataset.mapCz),
          };
        });
        const zoom = Number(await page.getAttribute(`${win} [data-map-zoom]`, 'data-map-zoom'));
        await page.mouse.move(
          view.left + (x + 0.5 - view.cx) * zoom + view.w / 2,
          view.top + (z + 0.5 - view.cz) * zoom + view.h / 2,
        );
      };
      await hoverBlock(141, -22);
      const status = await page.locator(`${win} [data-map-status="true"]`).innerText();
      expect(status === 'X 141  Z -22  Chunk (8, -2)  Wald', `map status: "${status}"`);
      await has(
        win,
        ['00:25:00', '00:44:03', 'Oberwelt', 'Nether', 'Ende', 'Y 12 (Tunnel)', 'Y -8 (Nische)'],
        'map',
      );
      for (const name of ['SpielerA', 'SpielerX', 'SpielerY', 'SpielerZ', 'ADMIN_01'])
        expect(
          (await page.locator(`${win} [data-map-player="${name}"]`).count()) === 1,
          `map: player ${name} missing`,
        );
      // Zoom stays between 0,5 and 8 pixels per block.
      for (let i = 0; i < 30; i += 1) await page.mouse.wheel(0, -200);
      expect(
        (await page.getAttribute(`${win} [data-map-zoom]`, 'data-map-zoom')) === '8.00',
        'map: zoom above 8',
      );
      for (let i = 0; i < 40; i += 1) await page.mouse.wheel(0, 200);
      expect(
        (await page.getAttribute(`${win} [data-map-zoom]`, 'data-map-zoom')) === '0.50',
        'map: zoom below 0,5',
      );
      // Frame times while the map is dragged and zoomed (terrain is drawn from the cached tiles).
      await page.click(`${win} [data-map-fit="all"]`);
      const canvasBox = await page.locator(`${win} [data-map-canvas]`).boundingBox();
      const mid = { x: canvasBox.x + canvasBox.width / 2, y: canvasBox.y + canvasBox.height / 2 };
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
      await page.mouse.move(mid.x, mid.y);
      await page.mouse.down();
      for (let i = 1; i <= 60; i += 1) await page.mouse.move(mid.x + i * 3, mid.y + Math.sin(i / 6) * 60);
      await page.mouse.up();
      for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, -120);
      for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, 120);
      const frames = await page.evaluate(() => {
        cancelAnimationFrame(window.__raf);
        const list = window.__frames.slice(2);
        const sorted = [...list].sort((x, y) => x - y);
        return {
          count: list.length,
          avg: list.reduce((x, y) => x + y, 0) / list.length,
          p95: sorted[Math.floor(sorted.length * 0.95)],
        };
      });
      console.log(
        `[check] ${theme}: map drag and zoom: ${frames.count} frames, avg ${frames.avg.toFixed(1)} ms, p95 ${frames.p95.toFixed(1)} ms`,
      );
      // Headless Chrome renders in software here; the limit only catches real stalls.
      expect(frames.avg < 34, `map: drag and zoom average ${frames.avg.toFixed(1)} ms per frame`);
      await page.click(`${win} [data-map-fit="case"]`);
      await page.click(`${win} [data-map-level="tunnel"]`, { force: true });
      await pick(win, 'Marker wählen', 'Stolperdraht');
      await has(`${win} [data-map-marker]`, ['00:33:11.300', 'SpielerX', '147, 12, -14'], 'map marker');
      await a11y('map tunnel');
      // Time bar: the clock runs while playing.
      const before = await page.getAttribute(`${win} [data-map-time]`, 'data-map-time');
      await page.click(`${win} [data-map-play]`);
      await page.waitForTimeout(1600);
      await page.click(`${win} [data-map-play]`);
      expect(
        (await page.getAttribute(`${win} [data-map-time]`, 'data-map-time')) !== before,
        'map: time bar does not play',
      );
      await page.click(`${win} [data-map-save="true"]`);
      await expectNotAvailable('map save');
      await page.locator(`${win} [role="tab"]`, { hasText: 'Nether' }).click();
      await has(win, ['Keine Daten in der Vorschau'], 'map nether');
      await a11y('map nether');
    });

  // ---- 5. ROLLBACK --------------------------------------------------------------------------------------
  if (run('rollback'))
    await section('rollback', async () => {
      const win = '[data-window="rollback"]';
      await open('rollback');
      await page.waitForSelector(`${win} [data-rollback-preview="true"]`);
      await has(win, ['Ein Rollback verändert die Welt. Vorher wird ein Backup erstellt.'], 'rollback');
      expect(
        (await page.locator(win).getByRole('textbox', { name: 'Datum' }).inputValue()) === '07.12.2026',
        'rollback: date is not 07.12.2026',
      );
      expect(
        await page.isDisabled(`${win} [data-rollback-run="true"]`),
        'rollback: run enabled before the preview',
      );
      const started = Date.now();
      await page.click(`${win} [data-rollback-preview="true"]`);
      await page.waitForSelector(`${win} [data-rollback-summary="true"]`);
      expect(Date.now() - started >= 550, 'rollback: preview answered faster than 600 ms');
      await has(`${win} [data-rollback-summary="true"]`, ['6 Änderungen in 2 Chunks'], 'rollback summary');
      const table = await textOf(`${win} [aria-label="Änderungen der Vorschau"]`);
      for (const row of ROLLBACK_ROWS)
        for (const cell of row) expect(table.includes(cell), `rollback table: missing "${cell}"`);
      await a11y('rollback preview');
      await page.click(`${win} [data-rollback-run="true"]`);
      await enterPin();
      await passAuth();
      await page.waitForSelector(`${win} [data-rollback-outcome="done"]`, { timeout: 15000 });
      await has(
        `${win} [data-rollback-outcome="done"]`,
        ['Rollback abgeschlossen: 6 Blöcke wiederhergestellt (Vorschau).', 'Rückgängig machen'],
        'rollback outcome',
      );
      await a11y('rollback done');
      await page.click(`${win} [data-rollback-undo="true"]`);
      await page.waitForSelector(`${win} [data-rollback-outcome="undone"]`);
      // Empty selection and a region that is too large.
      await page.click(`${win} [data-rollback-action="state"]`, { force: true });
      await page.click(`${win} [data-rollback-preview="true"]`);
      await page.waitForSelector(`${win} [data-rollback-state="empty"]`);
      await has(win, ['Keine Änderungen im gewählten Bereich.'], 'rollback empty');
      await page.locator(win).getByRole('textbox', { name: 'X bis' }).fill('5000');
      await page.waitForSelector(`${win} [data-rollback-large="true"]`);
      await a11y('rollback large');
      await page.evaluate(() => window.__vault.server.setState({ status: 'offline' }));
      await page.waitForSelector(`${win} [data-rollback-offline="true"]`);
      expect(
        await page.isDisabled(`${win} [data-rollback-run="true"]`),
        'rollback: run enabled while offline',
      );
    });

  // ---- 6. EINSTELLUNGEN ---------------------------------------------------------------------------
  if (run('settings'))
    await section('settings', async () => {
      const win = '[data-window="settings"]';
      const field = `${win} [data-setting="radar.horizontal-chunks"] input`;
      await open('settings');
      await page.waitForSelector(field);
      await has(
        `${win} [data-settings-bar="true"]`,
        ['Keine Änderungen', 'Verwerfen', 'Standardwerte', 'Speichern'],
        'settings bar',
      );
      await has(
        win,
        ['radar.horizontal-chunks', 'replay.voice-range-blocks', 'voice.record-audio'],
        'settings keys',
      );
      expect(
        await page.isDisabled(`${win} [data-toggle="voice.record-audio"]`),
        'settings: locked switch can be changed',
      );
      await page.fill(field, '20');
      await page.waitForSelector(`${win} [data-setting-invalid="true"]`);
      expect(
        await page.isDisabled(`${win} [data-settings-save="true"]`),
        'settings: save enabled with a wrong value',
      );
      await a11y('settings out of range');
      await page.fill(field, '12');
      await page.click(`${win} [data-toggle="radar.include-staff"]`);
      await page.click(`${win} [data-toggle="voice.log-metadata"]`);
      await has(`${win} [data-settings-bar="true"]`, ['3 ungespeicherte Änderungen'], 'settings count');
      await sideTab(win, 'config');
      expect(
        (await page.locator(`${win} [data-config-line="changed"]`).count()) === 3,
        'settings: config.yml marks other than 3 lines',
      );
      await has(
        `${win} [data-config-view="true"]`,
        ['horizontal-chunks: 12', 'include-staff: false', 'log-metadata: false', 'server-name: EICHENHAIN'],
        'settings config.yml',
      );
      await has(win, ['Die Datei wird in der Vorschau nicht geschrieben.'], 'settings config note');
      await a11y('settings config');
      await page.click(`${win} [data-settings-save="true"]`);
      await page.waitForSelector(`${win} [data-settings-saved="true"]`);
      await has(`${win} [data-settings-bar="true"]`, ['Gespeichert (Vorschau)'], 'settings saved');
      for (const id of ['dna', 'logging', 'lockdown']) {
        await sideTab(win, id);
        await a11y(`settings ${id}`);
      }
      await sideTab(win, 'security');
      await has(
        win,
        [
          'Aktive Sitzungen',
          'dieses Gerät',
          'Büro-PC',
          '07.12.2026 00:21',
          'abgelaufen',
          '2FA einrichten',
          'IP-Freigabe',
          'Keine Einschränkung',
        ],
        'settings security',
      );
      await a11y('settings security');
      // A change on the page Sicherheit needs the PIN.
      await page.click(`${win} [data-toggle="security.ingame-confirmation"]`);
      await page.click(`${win} [data-settings-save="true"]`);
      await enterPin();
      await page.waitForSelector(`${win} [data-settings-saved="true"]`);
      await sideTab(win, 'display');
      await a11y('settings display');
      await page.click(`${win} [data-theme-card="pixel"]`);
      expect(
        (await page.getAttribute('html', 'data-theme')) === 'pixel',
        'settings: theme card does not switch',
      );
      await page.click(`${win} [data-theme-card="${theme}"]`);
      await page.click(`${win} [data-font-scale="125"]`, { force: true });
      expect(
        (await page.evaluate(() => document.documentElement.style.getPropertyValue('--fs-scale'))) === '1.25',
        'settings: font size 125 % not applied',
      );
      await page.click(`${win} [data-font-scale="100"]`, { force: true });
      await sideTab(win, 'roles');
      await has(
        win,
        ['Administrator', 'Ermittler', 'Moderator', 'Beobachter', 'Nebelwolf', 'Tannenzapfen', 'LavaLisa'],
        'settings roles',
      );
      expect(
        (await page.locator(`${win} [data-cell]`).count()) === 84,
        'settings: matrix does not have 21 × 4 cells',
      );
      expect(
        await page.isDisabled(`${win} [data-cell="roles.edit@admin"]`),
        'settings: administrator column not locked',
      );
      expect(
        (await page.locator(`${win} [data-cell-on="true"]`).count()) === 21 + 12 + 7 + 3,
        'settings: default rights differ from the table',
      );
      await a11y('settings roles');
      // A right of level "hoch": extra confirmation, then the PIN.
      await page.click(`${win} [data-cell="rollback.run@moderator"]`);
      await page.waitForSelector(`${win} [data-cell-changed="true"]`);
      await page.click(`${win} [data-settings-save="true"]`);
      await page.waitForSelector('[data-modal="true"]');
      expect(
        (await textOf('[data-modal="true"]')).includes('Rollback ausführen'),
        'settings: no confirmation for a high right',
      );
      await page.getByRole('button', { name: 'Ja' }).click();
      await enterPin();
      await page.waitForSelector(`${win} [data-settings-saved="true"]`);
    });

  // ---- 7. ADMIN_TOOLS -------------------------------------------------------------------------------
  if (run('admin'))
    await section('admin', async () => {
      const win = '[data-window="admin"]';
      await open('admin');
      await page.waitForSelector(`${win} [data-admin-card="vanish"]`);
      await has(
        win,
        [
          'Angemeldet als ADMIN_01. Alle Aktionen werden im Audit-Log festgehalten.',
          'Unsichtbar für Spieler, Beitritts- und Austrittsmeldungen unterdrückt, im Radar als VANISHED markiert.',
          'Behälter ohne Geräusch und Animation ansehen. Zugriffe werden trotzdem protokolliert.',
          '/vanish',
          '/silentchest',
          '/inspect',
          'INVENTAR.exe öffnen',
          'Zu Spieler teleportieren',
          'An alle senden',
          '0 / 256',
        ],
        'admin tools',
      );
      expect((await page.locator(`${win} [data-admin-card]`).count()) === 6, 'admin: not six cards');
      await page.click(`${win} [data-toggle="vanish"]`);
      await has(`${win} [data-admin-card="vanish"]`, ['EIN'], 'admin vanish');
      await page.click(`${win} [data-admin-inspect="true"]`);
      await page.waitForSelector(`${win} [data-admin-inspect-count="2"]`);
      await has(
        `${win} [data-admin-card="inspect"]`,
        [
          '00:28:10.502',
          'SpielerA',
          'legt ein Item in Truhen-Slot 12',
          '00:30:12.337',
          'SpielerX',
          'entnimmt Truhen-Slot 12',
        ],
        'admin inspect',
      );
      await a11y('admin tools');
      await page.click(`${win} [data-admin-spectate="true"]`);
      await enterPin();
      await expectNotAvailable('admin spectate');
      await page.fill(`${win} [data-admin-broadcast="true"]`, 'x'.repeat(300));
      expect(
        (await page.getAttribute(`${win} [data-admin-counter]`, 'data-admin-counter')) === '256',
        'admin: broadcast longer than 256 characters',
      );
      await page.click(`${win} [data-admin-send="true"]`);
      await expectNotAvailable('admin broadcast');
      await page.locator(`${win} [role="tab"]`, { hasText: 'Audit-Log' }).click();
      await page.waitForFunction(
        (sel) => Number(document.querySelector(sel)?.dataset.auditCount) >= 14,
        `${win} [data-audit-count]`,
      );
      const log = await textOf(`${win} [aria-label="Audit-Log"]`);
      for (const row of AUDIT_ROWS)
        for (const cell of row) expect(log.includes(cell), `audit log: missing "${cell}"`);
      for (const added of ['Vanish eingeschaltet', 'Block abgefragt'])
        expect(log.includes(added), `audit log: session row "${added}" missing`);
      expect(!log.includes('2580') && !log.includes('482913'), 'audit log: a secret appears in the log');
      expect(
        (await page.locator(`${win} button`, { hasText: /Löschen|Leeren/ }).count()) === 0,
        'audit log: has a delete button',
      );
      await a11y('admin audit');
    });

  // ---- 8. ALARME and toasts -----------------------------------------------------------------------
  if (run('alarms'))
    await section('alarms', async () => {
      const win = '[data-window="alarms"]';
      await open('alarms');
      await page.waitForSelector(`${win} [data-alarm-feed="10"]`);
      const cards = await page.locator(`${win} [data-alarm]`).allInnerTexts();
      expect(cards.length === 10, `alarms: ${cards.length} cards, expected 10`);
      ALARMS.forEach((row, i) => {
        const text = flat(cards[i]);
        for (const cell of row)
          expect(text.toLowerCase().includes(cell.toLowerCase()), `alarm ${i + 1}: missing "${cell}"`);
      });
      const unread = await page
        .locator(`${win} [data-alarm-read="false"]`)
        .evaluateAll((els) => els.map((el) => el.dataset.alarm));
      expect(unread.length === 3, `alarms: ${unread.length} unread, expected 3`);
      expect(
        (await page.getAttribute('[data-tray="alarms"]', 'data-bell-count')) === '3',
        'alarms: tray bell does not show 3',
      );
      expect(
        (await page.locator(`${win} [data-alarm-replay="true"]`).count()) === 6,
        'alarms: replay not on exactly six cards',
      );
      for (const name of [
        '#alle',
        '#item-alarm',
        '#redstone-falle',
        '#lockdown',
        '#combat-log',
        '#sicherheit',
        '#system',
      ])
        expect((await textOf(`${win} nav`)).includes(name), `alarms: channel ${name} missing`);
      await a11y('alarms feed');
      await page.click(`${win} [data-alarms-test="true"]`);
      await page.waitForSelector('[data-toast]');
      await has('[data-toast]', ['Test-Alarm (Vorschau)', 'Öffnen'], 'toast');
      expect(
        (await page.getAttribute('[data-tray="alarms"]', 'data-bell-count')) === '4',
        'alarms: bell does not follow the feed',
      );
      const box = await page.locator('[data-toast]').boundingBox();
      expect(box && Math.round(box.width) === 320, `toast: width ${box?.width}, expected 320`);
      await a11y('alarms toast');
      // At most three toasts; hovering pauses the timer.
      for (let i = 0; i < 3; i += 1) await page.click(`${win} [data-alarms-test="true"]`);
      expect((await page.locator('[data-toast]').count()) === 3, 'toasts: more than three at once');
      await page.hover('[data-toast] >> nth=0');
      await page.waitForTimeout(6600);
      expect(
        (await page.locator('[data-toast]').count()) === 1,
        'toasts: hover does not pause exactly one toast',
      );
      await page.mouse.move(10, 10);
      await page.waitForSelector('[data-toast]', { state: 'detached', timeout: 8000 });
      // "Nicht stören" with a right click on the bell.
      await page.click('[data-tray="alarms"]', { button: 'right' });
      expect(
        (await page.getAttribute('[data-tray="alarms"]', 'data-bell-dnd')) === 'on',
        'bell: right click does not set "Nicht stören"',
      );
      await page.click(`${win} [data-alarms-test="true"]`);
      await page.waitForTimeout(400);
      expect(
        (await page.locator('[data-toast]').count()) === 0,
        'toasts: shown although "Nicht stören" is on',
      );
      await page.click('[data-tray="alarms"]', { button: 'right' });
      await page.click(`${win} [data-alarm-channel="combat-log"]`);
      await page.waitForSelector(`${win} [data-alarm-feed="2"]`);
      await page.click(`${win} [data-alarm-channel="all"]`);
      await page.click(`${win} [data-alarm-filter="info"]`, { force: true });
      await page.waitForFunction((sel) => !document.querySelector(sel), `${win} [data-alarm-level="info"]`);
      await page.click(`${win} [data-alarm-filter="info"]`, { force: true });
      await page.fill(`${win} [data-alarm-search="true"]`, 'Stolperdraht');
      await page.waitForSelector(`${win} [data-alarm-feed="1"]`);
      await page.fill(`${win} [data-alarm-search="true"]`, '');
      await page.click(`${win} [data-alarms-all="true"]`);
      await page.waitForSelector('[data-bell-count="0"]');
      // "Akte öffnen" leads into the archive.
      await page.locator(`${win} [data-alarm-case="2026-ITM-88492"]`).first().click();
      await enterPin();
      await page.waitForSelector('[data-window="archive"] [data-params="true"]');
    });

  // ---- 9. FORUM ------------------------------------------------------------------------------------------
  if (run('forum'))
    await section('forum', async () => {
      const win = '[data-window="forum"]';
      const address = `${win} [data-browser-address="true"]`;
      const go = async (path) => {
        await page.fill(address, `http://forum.eichenhain.lan${path}`);
        await page.press(address, 'Enter');
        await page.waitForSelector(`${win} [data-forum-url="${path}"]`);
      };
      await open('forum');
      await page.waitForSelector(`${win} [data-forum-section="meldungen"]`);
      await has('[data-window="forum"]', ['VAULT-BROWSER – EICHENHAIN-Forum'], 'forum title');
      expect((await page.inputValue(address)) === 'http://forum.eichenhain.lan/', 'forum: address bar');
      await has(
        win,
        [
          'EICHENHAIN Community',
          'Angemeldet als ADMIN_01 (Administrator)',
          'VAULT-FORUM 0.1 (fiktiv)',
          'Ankündigungen',
          'Allgemeines',
          'Bauprojekte',
          'Handel und Märkte',
          'Meldungen und Beschwerden',
          'Ban-Einsprüche',
          'Staff-Bereich',
        ],
        'forum home',
      );
      const topics = await page.locator(`${win} [data-forum-section] td >> nth=0`).count();
      expect(topics === 1, 'forum: section table changed');
      const counts = await page
        .locator(`${win} [data-forum-section]`)
        .evaluateAll((rows) => rows.map((row) => Number(row.querySelectorAll('td')[0]?.textContent ?? 0)));
      expect(counts.reduce((sum, n) => sum + n, 0) >= 12, 'forum: fewer than 12 topics');
      await a11y('forum home');
      await page.click(`${win} [data-forum-link="/bereich/allgemeines"]`);
      await page.waitForSelector(`${win} [data-forum-pages="1/3"]`);
      await has(
        win,
        ['Vorstellungsrunde', 'Wer baut am Marktplatz mit?', 'Angepinnt', 'Seite 1 von 3'],
        'forum section',
      );
      await a11y('forum section');
      await go('/bereich/staff');
      await has(win, ['Dienstplan', 'Lockdown-Protokoll 2026-LCK-0007'], 'forum staff');
      await go('/bereich/ankuendigungen');
      await has(
        win,
        ['Serverregeln (Stand 01.12.2026)', 'Wartung am Dienstag um 04:00'],
        'forum announcements',
      );
      await go('/thema/eisenschaufel-verschwunden');
      await has(
        win,
        [
          'Eisenschaufel aus meiner Truhe verschwunden',
          'In Bearbeitung',
          '07.12.2026 01:12',
          'Effizienz II',
          '07.12.2026 01:20',
          'Danke für die Meldung. Die Akte ist angelegt, wir melden uns.',
          '07.12.2026 01:31',
          'Verknüpfte Akte: 2026-ITM-88492',
          'Zitieren',
          'Melden',
          'Antworten',
        ],
        'forum story topic',
      );
      await a11y('forum topic');
      await page.click(`${win} [data-forum-mod="pin"]`);
      await expectNotAvailable('forum moderation');
      await page.fill(`${win} [data-forum-editor="true"]`, 'Wir werten gerade die Protokolle aus.');
      await page.click(`${win} [data-forum-send="true"]`);
      await page.waitForSelector(`${win} [data-forum-post^="local-"]`);
      await has(
        `${win} [data-forum-post^="local-"]`,
        ['ADMIN_01', '07.12.2026 19:2', 'Wir werten gerade die Protokolle aus.'],
        'forum reply',
      );
      await page.locator(`${win} [data-forum-report="true"]`).first().click();
      await page.waitForSelector('[data-report-send="true"]');
      await page.click('[data-report-send="true"]');
      await page.waitForSelector('[data-modal="true"]');
      await page.keyboard.press('Enter');
      await page.click(`${win} [data-forum-case="true"]`);
      await enterPin();
      await page.waitForSelector('[data-window="archive"] [data-params="true"]');
      await page.evaluate(() => {
        const os = window.__vault.os.getState();
        os.closeWindow(os.windows.find((w) => w.appId === 'archive').id);
      });
      await go('/thema/mein-hafen');
      expect(
        (await page.locator(`${win} svg[aria-label^="Platzhalterbild"]`).count()) === 3,
        'forum: placeholder pictures missing',
      );
      await go('/mitglieder');
      await page.waitForSelector(`${win} [data-forum-members="14"]`);
      await a11y('forum members');
      await go('/profil/SpielerA');
      await has(win, ['Profil von SpielerA', 'Rang', 'Beiträge', 'Mitglied seit'], 'forum profile');
      await page.fill(`${win} [data-forum-search="true"]`, 'Laternen');
      await page.click(`${win} [data-forum-search-go="true"]`);
      await page.waitForSelector(`${win} [data-forum-hit="mein-hafen"]`);
      expect(
        (await page.locator(`${win} [data-forum-hit] mark`).count()) > 0,
        'forum: search hits are not marked',
      );
      await a11y('forum search');
      await go('/neu?bereich=allgemeines');
      await page.fill(`${win} [data-forum-new-title="true"]`, 'Testthema der Vorschau');
      await page.fill(`${win} [data-forum-new-text="true"]`, 'Nur ein Test.');
      await page.click(`${win} [data-forum-create="true"]`);
      await has(`${win} [data-forum-title="true"]`, ['Testthema der Vorschau'], 'forum new topic');
      await go('/gibt-es-nicht');
      await has(win, ['404 – Seite nicht gefunden'], 'forum 404');
      await a11y('forum 404');
      await page.click(`${win} [data-browser="back"]`);
      await has(`${win} [data-forum-title="true"]`, ['Testthema der Vorschau'], 'forum back');
      await page.click(`${win} [data-browser="forward"]`);
      await page.waitForSelector(`${win} [data-forum-error="missing"]`);
      await page.click(`${win} [data-bookmark="rules"]`);
      await has(win, ['Serverregeln (Stand 01.12.2026)', 'Dieses Thema ist geschlossen.'], 'forum rules');
      // Another host stays offline: the preview sends no request.
      await page.fill(address, 'https://example.org/');
      await page.press(address, 'Enter');
      await page.waitForSelector(`${win} [data-forum-error="offline"]`);
    });

  // ---- 10. forced states ---------------------------------------------------------------------------------
  if (run('states'))
    await section('states', async () => {
      for (const app of P1) {
        for (const state of ['loading', 'empty', 'error']) {
          await page.goto(`${base}/?start=desktop&open=${app}&state=${state}`, { waitUntil: 'networkidle' });
          await page.waitForSelector(`[data-window="${app}"] [data-state="${state}"]`);
          await a11y(`${app} state ${state}`);
        }
      }
    });
  await context.close();
  console.log(`[check] ${theme}: P1 windows ok, ${checked} text nodes checked for contrast and size`);
}

await browser.close();
if (problems.length) {
  console.error(`[check] ${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check] all stage 4 checks passed');
