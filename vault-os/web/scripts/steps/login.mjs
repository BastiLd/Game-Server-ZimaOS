// Login (PLAN 9.2): the failed attempt with its dialog, then the filled form.
export default async function login(page, ctx) {
  await page.waitForSelector('[data-screen="login"]');
  await page.fill('[data-login="password"] , input[type="password"]', 'falsch');
  await page.click('[data-login="submit"]');
  await page.waitForSelector('[data-modal="true"]');
  await page.waitForTimeout(600);
  await ctx.shot('fehler');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-modal="true"]', { state: 'detached' });
  await page.fill('input[type="password"]', 'tresor-2026');
  for (let i = 0; i < 6; i += 1) await page.fill(`[data-login-code="${i}"]`, String((i * 3 + 4) % 10));
  await page.locator('input[type="password"]').focus();
}
