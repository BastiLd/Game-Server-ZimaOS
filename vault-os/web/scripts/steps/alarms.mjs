// ALARME.log (PLAN 9.22): the feed with three unread alarms, a test alarm with its toast,
// one channel, then everything marked as read.
export default async function alarms(page, ctx) {
  const win = '[data-window="alarms"]';
  await page.waitForSelector(`${win} [data-alarm-feed="10"]`);
  await page.waitForSelector('[data-bell-count="3"]');
  await page.waitForTimeout(400);
  await ctx.shot('feed');

  await page.click(`${win} [data-alarms-test="true"]`);
  await page.waitForSelector('[data-toast]');
  await page.waitForSelector('[data-bell-count="4"]');
  await page.hover('[data-toast]');
  await page.waitForTimeout(400);
  await ctx.shot('toast');
  await page.click('[data-toast-close="true"]');

  await page.click(`${win} [data-alarm-channel="combat-log"]`);
  await page.waitForSelector(`${win} [data-alarm-feed="2"]`);
  await page.waitForTimeout(300);
  await ctx.shot('kanal');

  await page.click(`${win} [data-alarm-channel="all"]`);
  await page.click(`${win} [data-alarms-all="true"]`);
  await page.waitForSelector('[data-bell-count="0"]');
  await page.waitForTimeout(300);
}
