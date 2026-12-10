// ONLINE_TRACKER.exe (PLAN 9.10): the query of the script, a moment set on the band,
// the warning for a wrong date and a day without sessions.
export default async function tracker(page, ctx) {
  const win = '[data-window="tracker"]';
  await page.waitForSelector(`${win} tbody tr`);
  await page.waitForTimeout(400);
  await ctx.shot('haupt');

  await page.getByLabel('Zeitpunkt').check({ force: true });
  const band = await page.locator(`${win} [data-tracker-band="true"]`).boundingBox();
  await page.mouse.click(band.x + band.width * (33.7 / 1440), band.y + 6);
  await page.waitForTimeout(900);
  await ctx.shot('zeitpunkt');

  await page.fill(`${win} [data-tracker-date="true"]`, '32.13.2026');
  await page.click(`${win} [data-tracker-query="true"]`);
  await page.waitForSelector('[data-modal="true"]');
  await page.waitForTimeout(300);
  await ctx.shot('warnung');
  await page.keyboard.press('Enter');

  await page.fill(`${win} [data-tracker-date="true"]`, '08.12.2026');
  await page.click(`${win} [data-tracker-query="true"]`);
  await page.waitForTimeout(1200);
}
