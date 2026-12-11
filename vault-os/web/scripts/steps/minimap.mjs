// (Opus 5.5) Mini map of REPLAY.exe (PLAN 11.7, P2): key K at 00:35:30, while the figures
// are spread over the map.
const WIN = '[data-window="replay"]';
const READY = `${WIN} [data-scene-ready]`;

export default async function minimap(page, ctx) {
  await page.waitForSelector(READY, { timeout: 120000 });
  await page.evaluate(() => window.__replay.seek(2_130_000));
  await page.waitForTimeout(800);
  // Focus inside the window (a toolbar button, without pressing it), then the key itself.
  await page.locator(`${WIN} button:not([disabled]):visible`).first().focus();
  await page.keyboard.press('k');
  await page.waitForSelector(`${WIN} [data-minimap]`, { timeout: 5000 });
  await page.waitForTimeout(1200);
  await ctx.shot('an');
}
