// SPIELER.exe (PLAN 9.15): file of SpielerX with every tab, the unmasked address and a note.
export default async function players(page, ctx) {
  const win = '[data-window="players"]';
  await page.waitForSelector(`${win} [data-player-row="SpielerX"]`);
  await page.click(`${win} [data-player-row="SpielerX"]`);
  await page.waitForSelector(`${win} [data-dossier-of="SpielerX"]`);
  await page.waitForTimeout(300);
  await ctx.shot('haupt');

  await page.click(`${win} [data-dossier-ip="true"]`);
  await page.waitForSelector('[data-pin="true"]');
  await page.keyboard.type('2580');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-pin="true"]', { state: 'detached' });
  await page.waitForTimeout(300);

  const tab = (name) => page.locator(`${win} [role="tab"]`, { hasText: name }).first().click();
  await tab('Inventar');
  await page.waitForSelector(`${win} [data-slot="hotbar:0"]`);
  await page.waitForTimeout(300);
  await ctx.shot('inventar');
  await tab('Sitzungen');
  await page.waitForTimeout(300);
  await ctx.shot('sitzungen');
  await tab('Verwarnungen');
  await page.fill(`${win} [data-note-text="true"]`, 'Gespräch am Spawn geführt, zeigt sich einsichtig.');
  await page.click(`${win} [data-note-add="true"]`);
  await page.waitForTimeout(300);
  await ctx.shot('notizen');
  await tab('Akten');
  await page.waitForTimeout(300);
  await ctx.shot('akten');
  await tab('Statistik');
  await page.waitForTimeout(300);
  await ctx.shot('statistik');
  await tab('Übersicht');
  await page.click(`${win} [data-players-filter="warned"]`);
  await page.waitForTimeout(300);
}
