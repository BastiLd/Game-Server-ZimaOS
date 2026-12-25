// Opens VAULT-OS in a real browser through /vl web, clicks through every window and takes a
// picture of each step. Fails on errors in the console, on requests to anybody but the plugin and
// on names from the example case of the preview. Run play.mjs before, so there is something to
// see. (Opus 5.6)
// MINEFLAYER=<folder> node windows.mjs <game port> <rcon port> <version> <picture folder> [themes]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { join, rcon, sleep } from './lib.mjs';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/package.json');
const { chromium } = createRequire(web)('playwright-core');
const [port, rconPort, version, folder, themes = 'realistic,watercolor,pixel'] = process.argv.slice(2);
const PIN = '481592';
mkdirSync(folder, { recursive: true });

const console_ = await rcon(Number(rconPort), 'test');
const steve = await join('Steve', Number(port), version);
const alex = await join('Alex', Number(port), version);
await console_.run('op Steve');
const from = steve.raw.length;
steve.chat('/vl web');
await sleep(1000);
const [, address, token] = /(https?:\/\/[^"\\]+)#login=([\w-]+)/.exec(steve.raw.slice(from).join('\n'));

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: Number(process.env.SCALE ?? 1),
});
const page = await context.newPage();
page.setDefaultTimeout(5000);
let failures = 0;
const report = (text) => {
  failures += 1;
  console.log(`FAIL ${text}`);
};
// The step with a mistake in the search is answered with 400 on purpose.
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type()) && !/status of 400/.test(m.text())) report(m.text());
});
page.on('pageerror', (error) => report(error.message));
page.on('response', (r) => {
  if (r.status() >= 400 && !r.url().includes('banane')) report(`${r.status()} ${r.url()}`);
});
page.on('request', (r) => {
  if (!r.url().startsWith(address) && !/^(data|blob):/.test(r.url())) report(`outside: ${r.url()}`);
});

let theme = 'login';
/** One step: do it, wait for the pictures and lists, keep a picture. */
const step = async (name, work) => {
  try {
    await work();
    await sleep(900);
    console.log(`PASS ${theme} ${name}`);
  } catch (error) {
    report(`${theme} ${name}: ${error.message.split('\n').slice(0, 2).join(' ')}`);
  }
  await page.screenshot({ path: path.join(folder, `${theme}-${name}.png`) });
  const text = await page.evaluate(() => document.body.innerText);
  const example = /Spieler[XYZ]\b|Mock|2026-[A-Z]{3}-\d{4}/.exec(text);
  if (example) report(`${theme} ${name}: "${example[0]}" comes from the example case`);
};
const icon = async (id) => {
  await page.dblclick(`[data-desk-icon="${id}"]`);
  await sleep(1200);
};
const tab = (name) => page.getByRole('tab', { name, exact: true }).first().click();
const menu = async (...names) => {
  await page.click('[data-start="true"]');
  for (const name of names.slice(0, -1)) await page.getByRole('menuitem', { name }).first().hover();
  await page
    .getByRole('menuitem', { name: names.at(-1) })
    .first()
    .click();
  await sleep(700);
};
const close = async () => {
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Alt+q');
    await sleep(120);
  }
};

await page.goto(`${address}#login=${token}`);
await page.waitForSelector('input');
await step('pin', async () => {
  for (const input of await page.$$('input')) await input.fill(PIN);
});
await page.keyboard.press('Enter');
await page.waitForSelector('[data-screen="desktop"]', { timeout: 8000 });
await sleep(2000);

for (theme of themes.split(',')) {
  await step('desktop', () => page.click(`[data-theme-button="${theme}"]`));

  await step('players', async () => {
    await icon('players');
    await page.click('[data-player-row="Alex"]');
  });
  await step('players-inventory', () => tab('Inventar'));
  await step('players-deeds', () => tab('Taten'));
  await step('players-sessions', () => tab('Sitzungen'));
  await step('players-stats', () => tab('Zahlen'));
  await step('players-map', async () => {
    await tab('Übersicht');
    await page.click('[data-dossier-map]');
  });
  await close();

  await step('log', async () => {
    await icon('admin');
    await page.click('[data-protocol-preset="t:1d a:take"]');
    await sleep(700);
    await page.getByText('nahm 3× Diamant').first().click();
  });
  await step('log-block', () => page.click('[data-log-block]'));
  await step('log-audit', () => tab('Wer hat nachgesehen?'));
  await step('log-mistake', async () => {
    await tab('Suche');
    await page.fill('[data-protocol-query]', 't:banane');
    await page.keyboard.press('Enter');
  });
  await step('log-map', async () => {
    await page.click('[data-protocol-preset="t:7d a:explosion"]');
    await sleep(700);
    await page.getByText('sprengte').first().click();
    await page.click('[data-log-map]');
  });
  await close();

  await step('map-play', async () => {
    await icon('map');
    await page.click('[data-map-play]');
    await sleep(2500);
  });
  await step('map-chest', async () => {
    await page.click('[data-map-play]');
    await page.click('[data-map-now]');
    await sleep(1200);
    const canvas = page.locator('[data-map-canvas]');
    const box = await canvas.boundingBox();
    const [cx, cz, zoom] = await Promise.all(
      ['cx', 'cz', 'zoom'].map(async (key) => Number(await canvas.getAttribute(`data-map-${key}`))),
    );
    // The chest of play.mjs stands at 2, 6.
    await page.mouse.click(
      box.x + box.width / 2 + (2.5 - cx) * zoom,
      box.y + box.height / 2 + (6.5 - cz) * zoom,
    );
    await page.getByRole('button', { name: 'Verlauf ansehen' }).waitFor();
  });
  await step('map-nether', async () => {
    await page.getByRole('combobox', { name: 'Welt' }).click();
    await page.getByRole('option', { name: 'Nether' }).click();
  });
  await close();

  await step('rollback', async () => {
    await icon('rollback');
    await page.getByRole('combobox', { name: 'Person' }).click();
    await page.getByRole('option', { name: 'Alex' }).click();
    await page.click('[data-rollback-count]');
  });
  await step('rollback-sent', () => page.click('[data-rollback-start]'));
  await step('rollback-waits', async () => {
    await page.keyboard.press('Enter');
    await page.getByText('Wartet im Spiel auf /vl confirm').waitFor({ timeout: 8000 });
  });
  steve.chat('/vl cancel');
  await close();

  await step('chat', async () => {
    await icon('chat');
    await page.fill('[data-chat-search]', 'alex');
  });
  await close();
  await step('panel', () => icon('panel'));
  await step('panel-load', () => tab('Auslastung'));
  await step('panel-recorder', () => tab('Aufzeichnung'));
  await close();
  await step('settings', () => icon('settings'));
  await step('settings-file', () => tab('config.yml'));
  await close();
  await step('tracker', () => icon('tracker'));
  await close();
  await step('inventory', () => icon('inventory'));
  await close();
  await step('help', () => page.keyboard.press('F1'));
  await close();
  for (const [name, title] of [
    ['taskmgr', /TASK/],
    ['textures', /TEXTUREN/],
    ['notepad', /NOTIZ/],
    ['about', /BER VAULT/],
  ]) {
    await step(name, () => menu('Programme', 'System', title));
    await close();
  }
  for (const [name, title] of [
    ['archive', /ARCHIV/],
    ['dna', /DNA/],
    ['replay', /REPLAY/],
    ['alarms', /ALARME/],
    ['lockdown', /LOCKDOWN/],
  ]) {
    await step(`missing-${name}`, async () => {
      await menu('Programme', 'Ermittlung', title);
      await page.getByText('Das gibt es noch nicht').first().waitFor();
    });
    await close();
  }
}
await step('logout', async () => {
  await menu('Abmelden');
  await page.getByRole('button', { name: 'Ja' }).click();
  await page.getByText('So kommst du hinein').waitFor();
});

console.log(failures === 0 ? 'all fine' : `${failures} failed`);
await browser.close();
steve.quit();
alex.quit();
console_.close();
process.exit(failures === 0 ? 0 : 1);
