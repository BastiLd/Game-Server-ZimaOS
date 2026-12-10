// EINSTELLUNGEN.exe (PLAN 9.20): a value outside its range, three unsaved changes, the
// generated config.yml, the pages Sicherheit, Darstellung und Ton and Rollen und Rechte,
// then saving with the PIN.
export default async function settings(page, ctx) {
  const win = '[data-window="settings"]';
  const tab = (id) => page.click(`${win} [data-side-tab="${id}"]`);
  const field = `${win} [data-setting="radar.horizontal-chunks"] input`;
  await page.waitForSelector(field);
  await page.waitForTimeout(300);
  await ctx.shot('radar');

  await page.fill(field, '20');
  await page.waitForSelector(`${win} [data-setting-invalid="true"]`);
  await page.waitForTimeout(200);
  await ctx.shot('bereich');
  await page.fill(field, '12');
  await page.click(`${win} [data-toggle="radar.include-staff"]`);
  await page.click(`${win} [data-toggle="voice.log-metadata"]`);
  await page.waitForSelector(`${win} [data-settings-pending="3"]`);

  await tab('config');
  await page.waitForSelector(`${win} [data-config-line="changed"]`);
  await page.waitForTimeout(200);
  await ctx.shot('config');

  await tab('dna');
  await page.waitForTimeout(200);
  await ctx.shot('dna');
  await tab('security');
  await page.waitForTimeout(200);
  await ctx.shot('sicherheit');
  await tab('lockdown');
  await page.waitForTimeout(200);
  await ctx.shot('lockdown');
  await tab('display');
  await page.waitForTimeout(200);
  await ctx.shot('darstellung');

  await tab('roles');
  await page.click(`${win} [data-cell="chat.view@observer"]`);
  await page.waitForSelector(`${win} [data-cell-changed="true"]`);
  await page.waitForTimeout(200);
  await ctx.shot('rollen');

  await page.click(`${win} [data-settings-save="true"]`);
  await page.waitForSelector('[data-pin="true"]');
  for (const digit of '2580') await page.keyboard.press(digit);
  await page.click('[data-pin-confirm="true"]');
  await page.waitForSelector(`${win} [data-settings-saved="true"]`, { timeout: 10000 });
  await page.waitForTimeout(300);
}
