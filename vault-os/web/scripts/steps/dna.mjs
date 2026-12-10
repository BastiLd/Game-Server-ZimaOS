// DNA_SUCHE.exe (PLAN 9.9): lifeline, its options, the event file, the map and the batch.
export default async function dna(page, ctx) {
  const win = '[data-window="dna"]';
  await page.waitForSelector(`${win} [data-station="99402"]`);
  await page.waitForTimeout(500);
  await ctx.shot('haupt');

  await page.getByLabel('Chat einblenden (±2 Minuten)').check({ force: true });
  await page.getByLabel('Zeugen einblenden').check({ force: true });
  await page.locator(`${win} [data-station="99401"]`).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await ctx.shot('optionen');

  await page.click(`${win} [data-station="99402"]`);
  await page.waitForSelector('[data-event-file="99402"]');
  await page.waitForTimeout(300);
  await ctx.shot('ereignis');
  await page.keyboard.press('Escape');

  await page.locator(win).getByRole('tab', { name: 'Karte' }).click();
  await page.waitForTimeout(300);
  await ctx.shot('karte');

  await page.locator(win).getByRole('tab', { name: 'Charge' }).click();
  await page.click(`${win} [data-batch-open="true"]`);
  await page.waitForSelector(`${win} [data-batch]`);
  await page.waitForTimeout(300);
}
