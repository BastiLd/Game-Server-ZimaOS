// ADMIN_TOOLS.exe (PLAN 9.21): the tool cards with Vanish on and the history of the chest
// block, then the audit log with the new session rows on top.
export default async function admin(page, ctx) {
  const win = '[data-window="admin"]';
  await page.waitForSelector(`${win} [data-admin-card="vanish"]`);
  await page.click(`${win} [data-toggle="vanish"]`);
  await page.click(`${win} [data-admin-inspect="true"]`);
  await page.waitForSelector(`${win} [data-admin-inspect-count="2"]`);
  await page.waitForTimeout(300);
  await ctx.shot('werkzeuge');

  await page.fill(
    `${win} [data-admin-broadcast="true"]`,
    'Neustart in 5 Minuten. Bitte sichert eure Sachen.',
  );
  await page.locator(`${win} [data-admin-card="broadcast"]`).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await ctx.shot('rundnachricht');

  await page.locator(`${win} [role="tab"]`, { hasText: 'Audit-Log' }).click();
  await page.waitForSelector(`${win} [data-audit-count]`);
  await page.waitForTimeout(700);
}
