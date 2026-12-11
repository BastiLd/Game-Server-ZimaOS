#!/usr/bin/env node
// Stage 3 checks (PLAN 14, stage 3): the fixed values of PLAN 5 appear exactly in
// DNA_SUCHE, ONLINE_TRACKER, LOCKDOWN and CHAT_INTERCEPT (case ids, times, distances,
// witness rows), the security dialogs sit where the registry says, and every window
// reaches its loading, empty and error state through ?state=.
// Needs a running dev server on http://localhost:3000 (or --base).
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { counts, waitForArchiveCase } from './lib/console.mjs';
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
const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch(browsers[0] ? { executablePath: browsers[0], args } : { args });
const problems = [];

const SCRIPT_CHAT = [
  '[00:28:31] <SpielerA> neue schaufel liegt jetzt in der truhe, finger weg',
  '[00:28:44] <SpielerX> effizienz 2? nicht schlecht',
  '[00:28:52] <SpielerA> jap, hab ewig dafuer gesammelt',
  '[00:30:15] <SpielerX> bin kurz weg, muss was erledigen',
  '[00:30:41] <SpielerY> komm runter zur alten mine',
  '[00:30:50] <SpielerX> bin unterwegs',
  '[00:33:05] [VOICE] SpielerX spricht 7 s (in Hoerweite: SpielerY, SpielerZ)',
  '[00:33:12] <SpielerX> was war das',
  '[00:33:21] <SpielerX> der weg ist zu!!',
  '[00:33:25] <SpielerY> hab dir doch gesagt, das hier ist nicht sicher',
  '[00:33:39] <SpielerY> gib her',
  '[00:33:44] <SpielerY> danke',
  '[00:36:12] [SERVER] SpielerX wurde von ADMIN_01 festgesetzt',
];
const STATIONS = [
  [99399, '00:25:00.118', 'SpielerA', '120.4, 64.0, -40.2'],
  [99400, '00:28:10.502', 'SpielerA', 'Hotbar-Slot 2 → Truhen-Slot 12'],
  [99401, '00:30:12.337', 'SpielerX', 'Truhen-Slot 12 → Hotbar-Slot 4'],
  [99402, '00:33:40.412', 'SpielerX', '152.14, 12.00, -11.88'],
  [99403, '00:33:42.540', 'SpielerY', '152.4, 12.0, -11.6'],
  [99404, '00:38:40.200', 'SpielerY', '153, 11, -10'],
];
const TRACKER_ROWS = [
  ['ADMIN_01', 'online', 'seit 16:45:12', '18:10:04'],
  ['SpielerA', 'online', 'seit 17:02:40', '17:44:19'],
  ['SpielerZ', 'online', 'seit 17:18:02', '18:31:47'],
  ['SpielerX', 'JOINED', 'um 17:20:30', 'Spawn 12, 68, -45, Client 1.21.4'],
  ['SpielerY', 'LEFT', 'um 17:20:30', 'letzte Position -310, 70, 205, Grund: Connection Lost (Timed out)'],
];
const flat = (text) =>
  (text ?? '')
    .replace(/\u00ad/g, '')
    .replace(/\s+/g, ' ')
    .trim();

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
    for (const needle of needles) expect(text.includes(needle), `${where}: missing "${needle}"`);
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
  };
  const passAuth = async () => {
    await page.waitForSelector('[data-auth="waiting"]');
    expect(flat(await page.textContent('[data-auth]')).includes('/auth 482913'), 'auth dialog: code missing');
    await page.waitForSelector('[data-auth]', { state: 'detached', timeout: 9000 });
  };
  const closeWindow = (id) => page.evaluate((winId) => window.__vault.os.getState().closeWindow(winId), id);

  // ---- 1. DNA_SUCHE: hits, item card, the six stations ------------------------------------------
  const dna = '[data-window="dna"]';
  await open('dna');
  await page.waitForSelector(`${dna} [data-station="99402"]`);
  expect((await page.locator(`${dna} [data-hit]`).count()) === 10, 'dna: expected 10 hits without a filter');
  await has(
    `${dna} [data-hit="#DNA-88492"]`,
    ['2026-ITM-88492', 'Eisenschaufel, Effizienz II', 'SpielerY', 'ZERSTÖRT'],
    'dna hit',
  );
  await has(
    `${dna} [data-item-card]`,
    ['Eisenschaufel', 'Effizienz II', '241/250', '#DNA-88492', '07.12.2026', '00:25:00.118'],
    'dna item card',
  );
  for (const [id, time, actor, detail] of STATIONS)
    await has(`${dna} [data-station="${id}"]`, [time, actor, detail], `dna station ${id}`);
  await has(
    `${dna} [data-station="99401"]`,
    ['Aus Truhe genommen', 'Truhe in der Lagerhütte', '122, 64, -40'],
    'dna station 99401',
  );
  await a11y('dna lifeline');

  // options of the lifeline
  await page.getByLabel('Chat einblenden (±2 Minuten)').check({ force: true });
  await has(
    dna,
    [
      '[00:30:15] <SpielerX> bin kurz weg, muss was erledigen',
      '[00:33:39] <SpielerY> gib her',
      '[00:33:05] [VOICE] SpielerX spricht 7 s (in Hoerweite: SpielerY, SpielerZ)',
    ],
    'dna chat option',
  );
  await page.getByLabel('Zeugen einblenden').check({ force: true });
  await has(
    dna,
    [
      'SpielerY 4,2 Blöcke (frei)',
      'SpielerZ 21,3 Blöcke (Wand dazwischen)',
      'SpielerA 12,6 Blöcke (Wand dazwischen (Hütte))',
    ],
    'dna witness option',
  );
  await a11y('dna lifeline with chat and witnesses');
  await page.getByLabel('Chat einblenden (±2 Minuten)').uncheck({ force: true });
  await page.getByLabel('Zeugen einblenden').uncheck({ force: true });

  // ---- 2. event file #99402 ------------------------------------------------------------------------
  await page.click(`${dna} [data-station="99402"]`);
  await page.waitForSelector('[data-event-file="99402"]');
  const panel = '[data-panel="event"]';
  await has(
    panel,
    [
      'EREIGNIS-AKTE #99402 – ITEM-TRANSFER',
      '07.12.2026 00:33:40.412',
      'Verdächtiger',
      'SpielerX',
      'Ping 27 ms, SURVIVAL',
      'Item gedroppt (Taste Q)',
      'Hotbar-Slot 4 → Welt',
      'Entity #4912',
      '152.14, 12.00, -11.88',
      '2026-LOG-0412',
      'Personen in Sichtweite',
      'Nachfolgendes Ereignis (+2,1 s)',
      '00:33:42.540',
    ],
    'event 99402',
  );
  const witnessRows = [
    ['SpielerY', '4,2 Blöcke', 'frei', 'Blick Nordwest, schaut direkt zu SpielerX'],
    ['SpielerZ', '21,3 Blöcke', 'Wand dazwischen', 'SNEAKING', '[IN HÖRWEITE – POTENZIELLER LAUSCHER]'],
    [
      'SpielerA',
      '74,0 Blöcke',
      'Wand dazwischen',
      'außerhalb der Hörweite, 52 Blöcke höher',
      'zählt nicht als Zeuge',
    ],
    [
      'ADMIN_01',
      '90,0 Blöcke',
      'Wand dazwischen',
      'VANISHED, außerhalb der Hörweite, 63 Blöcke höher',
      'zählt nicht als Zeuge',
    ],
  ];
  for (const row of witnessRows) {
    const text = flat(await page.locator(`${panel} tbody tr`, { hasText: row[0] }).first().innerText());
    for (const cell of row) expect(text.includes(cell), `event 99402 witness ${row[0]}: missing "${cell}"`);
  }
  expect(
    !flat(await page.locator(`${panel} tbody tr`, { hasText: 'SpielerY' }).first().innerText()).includes(
      'LAUSCHER',
    ),
    'event 99402: SpielerY wrongly marked as listener',
  );
  await a11y('event file');
  await page.click(`${panel} [data-event-next="true"]`);
  await page.waitForSelector('[data-event-file="99403"]');
  await has(
    panel,
    ['EREIGNIS-AKTE #99403 – ITEM-AUFNAHME', '00:33:42.540', 'SpielerY', 'Welt → Inventar-Slot 12'],
    'event 99403',
  );
  await page.keyboard.press('Escape');
  await page.waitForSelector(panel, { state: 'detached' });

  // ---- 3. event file #99401: the removal, then replay and case file -----------------------------------
  await page.click(`${dna} [data-station="99401"]`);
  await page.waitForSelector('[data-event-file="99401"]');
  await has(
    panel,
    [
      'EREIGNIS-AKTE #99401 – ITEM-ENTNAHME',
      '00:30:12.337',
      'Ping 24 ms, SURVIVAL',
      'Nordwest (Yaw 135°, Pitch 35°)',
      '2026-ITM-88492',
      '122, 64, -40',
    ],
    'event 99401',
  );
  for (const row of [
    ['SpielerA', '12,6 Blöcke', 'Wand dazwischen (Hütte)', 'baut, Blick Nord'],
    ['SpielerY', '41,0 Blöcke', 'Wand dazwischen (Hütte)', 'steht, hält Ausschau (Blick Nordwest zur Hütte)'],
    [
      'SpielerZ',
      '79,6 Blöcke',
      'Erde dazwischen',
      'SNEAKING, außerhalb der Hörweite, 72 Blöcke tiefer',
      'zählt nicht als Zeuge',
    ],
    ['ADMIN_01', '105,6 Blöcke', 'Wand dazwischen', 'VANISHED'],
  ]) {
    const text = flat(await page.locator(`${panel} tbody tr`, { hasText: row[0] }).first().innerText());
    for (const cell of row) expect(text.includes(cell), `event 99401 witness ${row[0]}: missing "${cell}"`);
  }
  await page.click(`${panel} [data-event-replay="true"]`);
  // (Opus 5.5) REPLAY.exe of stage 6: event ± 60 s, cut to the data (from 00:30:00), playhead on the event.
  await page.waitForSelector('[data-window="replay"] [data-replay-state="ready"]', { timeout: 90000 });
  await has('[data-window="replay"]', ['2026-ITM-88492'], 'replay entry from the event file');
  const replayTime = await page.getAttribute('[data-window="replay"] [data-replay-time]', 'data-replay-time');
  expect(
    replayTime === '1812337',
    `replay from the event file starts at t = ${replayTime} (want 00:30:12.337)`,
  );
  await closeWindow('replay');
  await page.click(`${dna} [data-station="99402"]`);
  await page.waitForSelector('[data-event-file="99402"]');
  await page.click(`${panel} [data-event-case="true"]`);
  await enterPin();
  await waitForArchiveCase(page, '2026-LOG-0412');
  await has('[data-window="archive"]', ['2026-LOG-0412'], 'archive entry from the event file');
  await closeWindow('archive');

  // ---- 4. batch and map tabs ---------------------------------------------------------------------------
  await page.locator(dna).getByRole('tab', { name: 'Karte' }).click();
  await page.waitForSelector(`${dna} svg[role="img"]`);
  await has(
    dna,
    [
      'Lagerhütte',
      'Mineneingang',
      'Spiralrampe',
      'Kolbentür',
      'Stolperdraht',
      'Kammer',
      'Lava-Becken',
      'Lauscher-Nische',
      'SpielerX',
      'Außerhalb des Ausschnitts: ADMIN_01',
    ],
    'dna map',
  );
  expect(
    (await page.locator(`${dna} [data-map-track]`).count()) === 4,
    'dna map: expected four figures inside the map',
  );
  await a11y('dna map');
  await page.locator(dna).getByRole('tab', { name: 'Charge' }).click();
  await has(dna, ['Dieses Item ist ein Einzelstück', '#BATCH-4410-QTY64'], 'dna batch tab of a single item');
  await page.click(`${dna} [data-batch-open="true"]`);
  await page.waitForSelector(`${dna} [data-batch="#BATCH-4410-QTY64"]`);
  await has(
    dna,
    [
      '#BATCH-4410-QTY64 · 64 × Diamant',
      '#BATCH-4410-SUB1-QTY10 · 10 × Diamant',
      '#BATCH-4410-QTY54 · 54 × Diamant',
      'entnommen von SpielerX um 00:12:31',
      'Kontrolle: 64 = 10 + 54',
    ],
    'dna batch',
  );
  await a11y('dna batch');

  // ---- 5. search ---------------------------------------------------------------------------------------
  const search = async (field, value) => {
    await page.fill(`${dna} [data-dna-${field}="true"]`, value);
    await page.click(`${dna} [data-dna-search="true"]`);
    await page.waitForFunction(
      (sel) => document.querySelector(sel)?.innerText.includes('Treffer'),
      `${dna} [class*="statusBar"]`,
    );
    await page.waitForTimeout(800);
  };
  await search('id', '88492');
  expect(
    (await page.locator(`${dna} [data-hit]`).count()) === 1,
    'dna search 88492: expected exactly one hit',
  );
  await search('id', 'gibt-es-nicht');
  await has(dna, ['Keine Treffer für diese Suche.', '0 Treffer'], 'dna search without hits');
  await search('id', '');
  await search('coords', '152, 12, -12');
  expect(
    (await page.locator(`${dna} [data-hit]`).count()) === 1,
    'dna search by coordinates: expected one hit',
  );
  await search('coords', '');
  await search('player', 'SpielerX');
  expect(
    (await page.locator(`${dna} [data-hit]`).count()) === 2,
    'dna search by player: expected the shovel and the batch',
  );

  // ---- 6. ONLINE_TRACKER ----------------------------------------------------------------------------------
  const tracker = '[data-window="tracker"]';
  await open('tracker');
  await page.waitForSelector(`${tracker} tbody tr`);
  expect(
    (await textOf(`${tracker} [data-tracker-header="true"]`)) ===
      'SERVER-PRÄSENZ-PROTOKOLL // 07.12.2026 – 17:20:00 bis 17:20:59',
    'tracker: header differs from PLAN 9.10',
  );
  expect(
    (await page.locator(`${tracker} tbody tr`).count()) === TRACKER_ROWS.length,
    'tracker: expected five rows',
  );
  for (const row of TRACKER_ROWS) {
    const text = flat(await page.locator(`${tracker} tbody tr`, { hasText: row[0] }).first().innerText());
    for (const cell of row) expect(text.includes(cell), `tracker row ${row[0]}: missing "${cell}"`);
  }
  for (const status of ['online', 'joined', 'left'])
    expect(
      (await page.locator(`${tracker} [data-status="${status}"]`).count()) > 0,
      `tracker: no drawn dot for ${status}`,
    );
  await has(tracker, ['3 online, 1 JOINED, 1 LEFT', '00:00', '24:00'], 'tracker status and band');
  await a11y('tracker');
  // the band sets the time
  const band = await page.locator(`${tracker} [data-tracker-band="true"]`).boundingBox();
  await page.mouse.click(band.x + band.width * 0.25, band.y + 6);
  await page
    .waitForFunction(
      (sel) => document.querySelector(sel)?.textContent.includes('06:0'),
      `${tracker} [data-tracker-header="true"]`,
      { timeout: 4000 },
    )
    .catch(() => fail('tracker: click on the band did not set the time'));
  await page.locator(`${tracker} [data-tracker-band="true"]`).focus();
  const before = await textOf(`${tracker} [data-tracker-header="true"]`);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  expect(
    (await textOf(`${tracker} [data-tracker-header="true"]`)) !== before,
    'tracker: arrow key on the band did not move the time',
  );
  // a single moment
  await page.getByLabel('Zeitpunkt').check({ force: true });
  await page.click(`${tracker} [data-tracker-query="true"]`);
  await page.waitForFunction(
    (sel) => !document.querySelector(sel)?.textContent.includes(' bis '),
    `${tracker} [data-tracker-header="true"]`,
  );
  // another day is empty
  await page.fill(`${tracker} [data-tracker-date="true"]`, '08.12.2026');
  await page.click(`${tracker} [data-tracker-query="true"]`);
  await page
    .waitForFunction(
      (sel) =>
        document.querySelector(sel)?.textContent.includes('Keine Spieler im gewählten Zeitraum online.'),
      tracker,
      { timeout: 5000 },
    )
    .catch(() => fail('tracker: empty text missing for a day without sessions'));
  await a11y('tracker empty');
  await page.fill(`${tracker} [data-tracker-date="true"]`, '32.13.2026');
  await page.click(`${tracker} [data-tracker-query="true"]`);
  await page.waitForSelector('[data-modal="true"]');
  expect(
    flat(await page.textContent('[data-modal="true"]')).includes('TT.MM.JJJJ'),
    'tracker: no warning for an invalid date',
  );
  await page.keyboard.press('Enter');

  // ---- 7. LOCKDOWN ---------------------------------------------------------------------------------------
  const lockdown = '[data-window="lockdown"]';
  await open('lockdown');
  await page.waitForSelector(`${lockdown} [data-lockdown-trigger="true"]`);
  expect(
    await page.isDisabled(`${lockdown} [data-lockdown-trigger="true"]`),
    'lockdown: trigger must be disabled without a player',
  );
  expect(
    (await page.locator(`${lockdown} tbody tr`).count()) === 5,
    'lockdown: expected five players online',
  );
  const xRow = flat(await page.locator(`${lockdown} tbody tr`, { hasText: 'SpielerX' }).first().innerText());
  for (const cell of ['SURVIVAL', 'Oberwelt 14, 70, -41', '38 ms'])
    expect(xRow.includes(cell), `lockdown row SpielerX: missing "${cell}"`);
  await has(
    lockdown,
    [
      '5 von 20 Plätzen belegt',
      'Kein Spieler gewählt.',
      'Archivierter Verlauf 2026-LCK-0007 vom 07.12.2026',
      '#DNA-88492',
      'Kein Lockdown aktiv',
    ],
    'lockdown start',
  );
  expect(
    (await page.locator(`${lockdown} [data-lockdown-chat="archive"] > div`).count()) >= 8,
    'lockdown: interrogation needs 8 to 10 lines',
  );
  await a11y('lockdown nobody selected');
  await page.locator(lockdown).getByRole('tab', { name: 'Anti-Combat-Log' }).click();
  await has(
    lockdown,
    [
      'Leave',
      '00:41:55',
      'Inventar gesperrt',
      'NPC-Klon bleibt stehen',
      'Rejoin',
      '00:44:03',
      'sofort wieder im Lockdown',
    ],
    'lockdown combat log',
  );
  await a11y('lockdown combat log');
  await page.locator(lockdown).getByRole('tab', { name: 'Protokoll' }).click();
  await has(
    lockdown,
    [
      'Protokoll 2026-LCK-0007',
      '00:36:02',
      'Sicherheits-PIN bestätigt (Stufe 2)',
      '00:36:07',
      '/auth 482913',
      '00:36:10',
      'Lockdown ausgelöst',
      '00:36:40',
      '00:41:55.320',
      '00:44:03.118',
    ],
    'lockdown protocol',
  );
  await a11y('lockdown protocol');
  // cancelled at the PIN: nothing happens
  await page.locator(`${lockdown} tbody tr`, { hasText: 'SpielerX' }).first().click();
  await page.click(`${lockdown} [data-lockdown-trigger="true"]`);
  await page.waitForSelector('[data-pin="true"]');
  expect(
    flat(await page.textContent('[data-pin="true"]')).includes('Aktion: Lockdown gegen SpielerX auslösen'),
    'lockdown: PIN dialog does not name the action',
  );
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  expect(
    (await page.getAttribute(`${lockdown} [data-lockdown-state]`, 'data-lockdown-state')) === 'none',
    'lockdown: state changed although the PIN was cancelled',
  );
  // the full chain
  await page.click(`${lockdown} [data-lockdown-trigger="true"]`);
  await enterPin();
  await passAuth();
  await page.waitForSelector(`${lockdown} [data-lockdown-banner="true"]`);
  const banner = await textOf(`${lockdown} [data-lockdown-banner="true"]`);
  expect(/^SpielerX – LOCKDOWN AKTIV seit 19:2\d:\d\d/.test(banner), `lockdown: banner text is "${banner}"`);
  expect(
    await page.isDisabled(`${lockdown} [data-lockdown-trigger="true"]`),
    'lockdown: trigger must be disabled while active',
  );
  await page.fill(`${lockdown} [data-lockdown-input="true"]`, 'Wo ist die Schaufel?');
  await page.keyboard.press('Enter');
  await page
    .waitForFunction(
      (sel) => document.querySelectorAll(sel).length >= 3,
      `${lockdown} [data-lockdown-chat="live"] > div`,
      { timeout: 6000 },
    )
    .catch(() => fail('lockdown: no answer in the live interrogation chat'));
  await a11y('lockdown active');
  await page.click(`${lockdown} [data-lockdown-lift="true"]`);
  await page.getByRole('button', { name: 'Ja', exact: true }).click();
  await enterPin();
  await passAuth();
  await page.waitForSelector(`${lockdown} [data-lockdown-lifted="true"]`);
  expect(
    /^Lockdown gegen SpielerX aufgehoben um 19:2\d:\d\d\.$/.test(
      await textOf(`${lockdown} [data-lockdown-lifted="true"]`),
    ),
    'lockdown: lifted text differs',
  );
  await a11y('lockdown lifted');

  // ---- 8. CHAT_INTERCEPT -----------------------------------------------------------------------------------
  const chat = '[data-window="chat"]';
  const log = `${chat} [data-chat-log="true"]`;
  await open('chat');
  await page.waitForSelector(`${log} [data-channel]`);
  const lines = (await page.locator(`${log} [data-channel]`).allInnerTexts()).map(flat);
  for (const line of SCRIPT_CHAT)
    expect(lines.includes(line), `chat: script line missing or changed: ${line}`);
  expect(
    lines.length - SCRIPT_CHAT.length >= 55 && lines.length - SCRIPT_CHAT.length <= 72,
    `chat: ${lines.length - SCRIPT_CHAT.length} filler lines, expected about 60`,
  );
  const colourOf = (name) =>
    page.evaluate(
      ([sel, who]) => {
        const el = [...document.querySelectorAll(sel)].find((node) => node.textContent.includes(`<${who}>`));
        return el ? getComputedStyle(el).color : null;
      },
      [`${log} [data-channel="chat"]`, name],
    );
  const colours = await Promise.all(['SpielerA', 'SpielerX', 'SpielerY', 'SpielerZ'].map(colourOf));
  expect(new Set(colours).size === 4, `chat: players do not have their own colours (${colours.join(' | ')})`);
  expect(
    (await page.locator(`${log} [data-channel="voice"] [role="img"]`).count()) >= 4,
    'chat: voice lines need a level bar',
  );
  expect(
    (await page.locator(`${chat} audio, ${chat} video`).count()) === 0,
    'chat: no audio playback allowed',
  );
  await a11y('chat');
  // channel filters
  await page.getByLabel('System', { exact: true }).uncheck({ force: true });
  await page.waitForFunction(
    (sel) => document.querySelectorAll(sel).length === 0,
    `${log} [data-channel="system"]`,
  );
  await page.getByLabel('Voice', { exact: true }).uncheck({ force: true });
  await page.waitForFunction(
    (sel) => document.querySelectorAll(sel).length === 0,
    `${log} [data-channel="voice"]`,
  );
  await page.getByLabel('System', { exact: true }).check({ force: true });
  await page.getByLabel('Voice', { exact: true }).check({ force: true });
  await page.waitForFunction(
    (sel) => document.querySelectorAll(sel).length > 0,
    `${log} [data-channel="voice"]`,
  );
  // search with marks
  await page.fill(`${chat} [data-chat-search="true"]`, 'schaufel');
  await page.waitForSelector(`${log} mark`);
  const marks = await page.locator(`${log} mark`).count();
  expect(marks >= 3, `chat search: ${marks} marks for "schaufel"`);
  await has(chat, [`Treffer 1 von ${marks}`], 'chat search status');
  await page.press(`${chat} [data-chat-search="true"]`, 'Enter');
  await has(chat, [`Treffer 2 von ${marks}`], 'chat search next hit');
  await a11y('chat search');
  await page.fill(`${chat} [data-chat-search="true"]`, '');
  // period
  await page.fill(`${chat} [data-chat-from="true"]`, '00:33');
  await page.fill(`${chat} [data-chat-to="true"]`, '00:33');
  await page.waitForFunction((sel) => {
    const n = document.querySelectorAll(sel).length;
    return n > 0 && n < 12;
  }, `${log} [data-channel]`);
  const inWindow = (await page.locator(`${log} [data-channel]`).allInnerTexts()).map(flat);
  expect(
    inWindow.every((line) => line.startsWith('[00:33:')),
    'chat: period filter lets other minutes through',
  );
  expect(inWindow.length === 7, `chat: ${inWindow.length} lines between 00:33:00 and 00:33:59, expected 7`);
  await page.fill(`${chat} [data-chat-from="true"]`, '');
  await page.fill(`${chat} [data-chat-to="true"]`, '');
  // a time stamp opens the case file
  await page.locator(`${log} button`, { hasText: '[00:33:39]' }).click();
  await enterPin();
  await waitForArchiveCase(page, '2026-LOG-0412');
  await has('[data-window="archive"]', ['2026-LOG-0412'], 'archive entry from the chat');

  // ---- 9. forced states ------------------------------------------------------------------------------------
  for (const app of ['dna', 'tracker', 'lockdown', 'chat']) {
    for (const state of ['loading', 'empty', 'error']) {
      await page.goto(`${base}/?start=desktop&open=${app}&state=${state}`, { waitUntil: 'networkidle' });
      await page.waitForSelector(`[data-window="${app}"] [data-state="${state}"]`);
      await a11y(`${app} state ${state}`);
    }
  }
  await context.close();
  console.log(`[check] ${theme}: P0 windows ok, ${checked} text nodes checked for contrast and size`);
}

await browser.close();
if (problems.length) {
  console.error(`[check] ${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
console.log('[check] all stage 3 checks passed');
