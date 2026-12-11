// (Opus 5.5) Extras of PLAN 9.23: screensaver, blue screen and the desktop widget.
export default async function extras(page, ctx) {
  await page.waitForSelector('[data-screen="desktop"]');
  // Widget through the desktop context menu.
  await page.mouse.click(900, 500, { button: 'right' });
  await page.getByText('Server-Status anzeigen').click();
  await page.waitForSelector('[data-widget="server"]');
  await page.waitForTimeout(1200);
  await ctx.shot('widget');
  // Screensaver started by hand (the idle time is 120 s).
  await page.evaluate(() => window.__vault.system.getState().setSaver(true));
  await page.waitForSelector('[data-saver]');
  await page.waitForTimeout(2500);
  await ctx.shot('bildschirmschoner');
  await page.keyboard.press('Shift');
  await page.waitForSelector('[data-saver]', { state: 'detached' });
  // Blue screen through five quick clicks on the logo in the about dialog.
  await page.evaluate(() => void window.__vault.launch('about'));
  await page.waitForSelector('[data-about-logo="true"]');
  for (let i = 0; i < 5; i += 1) await page.click('[data-about-logo="true"]');
  await page.waitForSelector('[data-bsod="true"]');
  await page.waitForTimeout(500);
  await ctx.shot('bluescreen');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-bsod="true"]', { state: 'detached' });
  await page.waitForSelector('[data-screen="bios"], [data-screen="logo"]', { timeout: 5000 });
}
