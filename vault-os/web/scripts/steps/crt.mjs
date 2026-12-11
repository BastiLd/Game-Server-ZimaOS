// (Opus 5.5) CRT monitor on the archive desk (PLAN 10.1, P2): overview and desk view with an
// open folder, the screen shows the screensaver of the theme.
const WIN = '[data-window="archive"]';
const SCENE = `${WIN} [data-scene-ready]`;

export default async function crt(page, ctx) {
  await page.waitForSelector(SCENE, { timeout: 120000 });
  await page.waitForSelector(`${SCENE}:not([data-busy])`, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await ctx.shot('uebersicht');
  await page.evaluate(() => window.__vault.launch('archive', { case: '2026-ITM-88492' }));
  await page.waitForSelector(`${SCENE}[data-phase="folder"][data-file="2026-ITM-88492"]:not([data-busy])`, {
    timeout: 60000,
  });
  await page.waitForTimeout(1500);
  await ctx.shot('schreibtisch');
}
