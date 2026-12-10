// KARTE.exe (PLAN 9.16): the way of the case, the tunnel level with a marker selected,
// the niche level and the whole map with the witness radius.
export default async function map(page, ctx) {
  const win = '[data-window="map"]';
  await page.waitForSelector(`${win} [data-map-canvas="true"]`);
  await page.waitForTimeout(900);
  await ctx.shot('fall');

  await page.click(`${win} [data-map-level="tunnel"]`, { force: true });
  await page.locator(win).getByRole('combobox', { name: 'Marker wählen', exact: true }).click();
  await page.locator(`${win} [role="option"]`, { hasText: 'Stolperdraht' }).first().click();
  await page.waitForTimeout(400);
  await ctx.shot('tunnel');

  await page.click(`${win} [data-map-level="niche"]`, { force: true });
  await page.waitForTimeout(300);
  await ctx.shot('nische');

  await page.click(`${win} [data-map-level="surface"]`, { force: true });
  await page.click(`${win} [data-map-layer="radius"]`, { force: true });
  await page.click(`${win} [data-map-layer="chunks"]`, { force: true });
  await page.click(`${win} [data-map-fit="all"]`);
  await page.waitForTimeout(400);
  await ctx.shot('gesamt');
  await page.click(`${win} [data-map-fit="case"]`);
  await page.click(`${win} [data-map-layer="radius"]`, { force: true });
  await page.click(`${win} [data-map-layer="chunks"]`, { force: true });
  await page.waitForTimeout(300);
}
