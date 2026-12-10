// Boot sequence (PLAN 9.1): power screen, BIOS text, start logo.
export default async function boot(page, ctx) {
  await page.waitForSelector('[data-screen="power"]');
  // The prompt blinks; take the picture while it is visible.
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector('[data-screen="power"] p:last-child')).visibility === 'visible',
  );
  await ctx.shot('start');
  await page.keyboard.press('Space');
  await page.waitForSelector('[data-screen="bios"]');
  await page.waitForTimeout(3000);
  await ctx.shot('bios');
  await page.waitForSelector('[data-screen="logo"]');
  await page.waitForTimeout(700);
}
