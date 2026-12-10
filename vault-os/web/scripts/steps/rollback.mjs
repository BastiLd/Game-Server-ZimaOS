// ROLLBACK.exe (PLAN 9.18): the preset form, the preview with the six changes and the
// layer view, then the confirmed rollback with the undo button.
export default async function rollback(page, ctx) {
  const win = '[data-window="rollback"]';
  await page.waitForSelector(`${win} [data-rollback-preview="true"]`);
  await page.waitForTimeout(300);
  await ctx.shot('formular');

  await page.click(`${win} [data-rollback-preview="true"]`);
  await page.waitForSelector(`${win} [data-rollback-summary="true"]`);
  await page.waitForTimeout(300);
  await ctx.shot('vorschau');

  await page.click(`${win} [data-rollback-level="-7"]`);
  await page.waitForTimeout(200);
  await ctx.shot('schicht');

  await page.click(`${win} [data-rollback-run="true"]`);
  await page.waitForSelector('[data-pin="true"]');
  for (const digit of '2580') await page.keyboard.press(digit);
  await page.click('[data-pin-confirm="true"]');
  await page.waitForSelector('[data-auth="waiting"]');
  await page.waitForSelector(`${win} [data-rollback-outcome="done"]`, { timeout: 20000 });
  await page.waitForTimeout(300);
}
