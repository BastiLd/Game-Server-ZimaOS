// INVENTAR.exe (PLAN 9.17): live inventory, the snapshot after the theft with the shovel
// selected, the comparison with another snapshot, the ender chest and a missing snapshot.
export default async function inventory(page, ctx) {
  const win = '[data-window="inventory"]';
  const pick = async (label, text) => {
    await page.locator(win).getByRole('combobox', { name: label, exact: true }).click();
    await page.locator(`${win} [role="option"]`, { hasText: text }).first().click();
  };
  await page.waitForSelector(`${win} [data-slot="hotbar:0"]`);
  await page.hover(`${win} [data-slot="hotbar:0"]`);
  await page.waitForTimeout(400);
  await ctx.shot('live');

  await pick('Zeitpunkt', 'nach Entnahme');
  await page.waitForSelector(`${win} [data-inventory-moment="taken"] [data-slot-item="iron_shovel"]`);
  await page.click(`${win} [data-slot-item="iron_shovel"]`);
  await page.waitForTimeout(300);
  await ctx.shot('entnahme');

  await page.click(`${win} [data-inventory-compare="true"]`);
  await page.waitForSelector(`${win} [data-inventory-diff="true"]`);
  await page.waitForTimeout(300);
  await ctx.shot('vergleich');
  await page.click(`${win} [data-inventory-compare="true"]`);

  await pick('Zeitpunkt', 'nach Aufheben');
  await page.waitForSelector(`${win} [data-inventory-moment="picked"] [data-slot-item="iron_shovel"]`);
  await page.waitForTimeout(300);
  await ctx.shot('aufheben');

  await page.locator(`${win} [role="tab"]`, { hasText: 'Endertruhe' }).click();
  await page.waitForTimeout(300);
  await ctx.shot('endertruhe');

  await pick('Spieler', 'SpielerY');
  await page.waitForSelector(`${win} [data-inventory="SpielerY"]`);
  await pick('Zeitpunkt', 'Beim Verlassen');
  await page.waitForSelector(`${win} [data-inventory-state="missing"]`);
  await page.waitForTimeout(300);
}
