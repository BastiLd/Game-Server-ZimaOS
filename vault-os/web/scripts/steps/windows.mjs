// Window manager (PLAN 9.7): three cascaded windows, then the security dialogs and the window states.
export default async function windows(page, ctx) {
  await page.waitForSelector('[data-window="lockdown"]');
  await page.waitForTimeout(500);
  // Move the active window so the cascade and the inactive title bars are visible.
  const title = page.locator('[data-window="lockdown"] [class*="title"]').first();
  const box = await title.boundingBox();
  await page.mouse.move(box.x + 120, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 110, { steps: 6 });
  await page.mouse.up();
  await ctx.shot('kaskade');

  // Level 2 and 3 of the security chain, started through the dialog service.
  await page.evaluate(
    () =>
      void window.__vault.dialogs.secure({
        action: 'Lockdown gegen SpielerX, Akte 2026-LCK-0007',
        auth: true,
      }),
  );
  await page.waitForSelector('[data-pin="true"]');
  for (const digit of '0000') await page.keyboard.press(digit);
  await page.click('[data-pin-confirm="true"]');
  await page.waitForTimeout(700);
  for (const digit of '27') await page.keyboard.press(digit);
  await ctx.shot('pin');
  for (const digit of '41') await page.keyboard.press(digit);
  await page.click('[data-pin-confirm="true"]');
  await page.waitForSelector('[data-auth="waiting"]');
  await page.waitForTimeout(1200);
  await ctx.shot('auth');
  await page.waitForSelector('[data-auth]', { state: 'detached', timeout: 10000 });
}
