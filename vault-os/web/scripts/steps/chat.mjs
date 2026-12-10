// CHAT_INTERCEPT.log (PLAN 9.12): the log, a search with marks, a filter, and the PIN
// that guards the case file behind a time stamp.
export default async function chat(page, ctx) {
  const win = '[data-window="chat"]';
  await page.waitForSelector(`${win} [data-channel]`);
  await page.waitForTimeout(400);
  await ctx.shot('haupt');

  await page.fill(`${win} [data-chat-search="true"]`, 'schaufel');
  await page.waitForSelector(`${win} mark`);
  await page.press(`${win} [data-chat-search="true"]`, 'Enter');
  await page.waitForTimeout(700);
  await ctx.shot('suche');
  await page.fill(`${win} [data-chat-search="true"]`, '');

  await page.fill(`${win} [data-chat-from="true"]`, '00:28');
  await page.fill(`${win} [data-chat-to="true"]`, '00:37');
  await page.getByLabel('System', { exact: true }).uncheck({ force: true });
  await page.waitForTimeout(1000);
  await ctx.shot('filter');

  await page.locator(`${win} button`, { hasText: '[00:33:39]' }).click();
  await page.waitForSelector('[data-pin="true"]');
  await page.waitForTimeout(300);
}
