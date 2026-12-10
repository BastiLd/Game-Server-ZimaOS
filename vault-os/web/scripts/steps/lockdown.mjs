// LOCKDOWN.exe (PLAN 9.11): nobody selected, the security chain, the active banner
// with a live interrogation line, then the lifted state.
export default async function lockdown(page, ctx) {
  const win = '[data-window="lockdown"]';
  await page.waitForSelector(`${win} [data-lockdown-trigger="true"]`);
  await page.waitForTimeout(400);
  await ctx.shot('leer');

  await page.locator(`${win} tr`, { hasText: 'SpielerX' }).first().click();
  await page.getByLabel('In Verhörraum versetzen').check({ force: true });
  await page.getByLabel('Grund').fill('Verdacht auf Diebstahl, Akte 2026-ITM-88492');
  await page.click(`${win} [data-lockdown-trigger="true"]`);
  await page.waitForSelector('[data-pin="true"]');
  for (const digit of '2741') await page.keyboard.press(digit);
  await page.click('[data-pin-confirm="true"]');
  await page.waitForSelector('[data-auth="waiting"]');
  await page.waitForTimeout(900);
  await ctx.shot('auth');
  await page.waitForSelector(`${win} [data-lockdown-banner="true"]`, { timeout: 10000 });
  await page.fill(`${win} [data-lockdown-input="true"]`, 'Wo ist die Schaufel #DNA-88492?');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3600);
  await ctx.shot('aktiv');

  await page.getByRole('tab', { name: 'Anti-Combat-Log' }).click();
  await page.waitForTimeout(300);
  await ctx.shot('combatlog');
  await page.getByRole('tab', { name: 'Protokoll' }).click();
  await page.waitForTimeout(300);
  await ctx.shot('protokoll');

  await page.click(`${win} [data-lockdown-lift="true"]`);
  await page.getByRole('button', { name: 'Ja' }).click();
  await page.waitForSelector('[data-pin="true"]');
  for (const digit of '2741') await page.keyboard.press(digit);
  await page.click('[data-pin-confirm="true"]');
  await page.waitForSelector(`${win} [data-lockdown-lifted="true"]`, { timeout: 10000 });
  await page.waitForTimeout(300);
}
