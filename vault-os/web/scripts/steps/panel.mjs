// SERVER_PANEL.exe (PLAN 9.14): console with a command, resources with crosshair, files with
// context menu, editor, NBT editor with a changed value, backups, schedules, server offline.
export default async function panel(page, ctx) {
  const win = '[data-window="panel"]';
  const tab = (id) => page.click(`${win} [data-side-tab="${id}"]`);
  await page.waitForSelector(`${win} [data-console-log="true"]`);
  await page.fill(`${win} [data-console-input="true"]`, 'li');
  await page.press(`${win} [data-console-input="true"]`, 'Tab');
  await page.press(`${win} [data-console-input="true"]`, 'Enter');
  await page.waitForTimeout(900);
  await ctx.shot('konsole');

  await tab('resources');
  await page.waitForSelector(`${win} [data-chart="cpu"] svg`);
  const chart = await page.locator(`${win} [data-chart="ram"] svg`).boundingBox();
  await page.mouse.move(chart.x + chart.width * 0.6, chart.y + chart.height * 0.5);
  await page.waitForTimeout(300);
  await ctx.shot('ressourcen');

  await tab('files');
  await page.waitForSelector(`${win} [data-files-path="true"]`);
  await page.dblclick(`${win} tbody tr:has-text("plugins")`);
  await page.dblclick(`${win} tbody tr:has-text("VaultLog")`);
  await page.click(`${win} tbody tr:has-text("config.yml")`, { button: 'right' });
  await page.waitForTimeout(300);
  await ctx.shot('dateien');
  await page.keyboard.press('Escape');

  await page.dblclick(`${win} tbody tr:has-text("config.yml")`);
  await page.waitForSelector('[data-window="editor"] [data-editor-area="true"]');
  await page.click('[data-window="editor"] [data-editor-area="true"]', { position: { x: 120, y: 200 } });
  await page.waitForTimeout(400);
  await ctx.shot('editor');
  await page.evaluate(() =>
    window.__vault.os
      .getState()
      .closeWindow(window.__vault.os.getState().windows.find((w) => w.appId === 'editor').id),
  );

  await page.evaluate(() =>
    window.__vault.launch('nbt', { path: 'world/playerdata/7c1e5a90-3b2d-4f6a-9e41-0d8b2a6c5f13.dat' }),
  );
  const nbt = '[data-window="nbt"]';
  await page.waitForSelector(`${nbt} [data-nbt-name="Health"]`);
  await page.click(`${nbt} [data-nbt-name="Health"]`);
  await page.fill(`${nbt} [data-nbt-value="true"]`, '12.0');
  await page.click(`${nbt} [data-nbt-apply="true"]`);
  await page.waitForTimeout(300);
  await ctx.shot('nbt');
  await page.evaluate(() =>
    window.__vault.os
      .getState()
      .closeWindow(window.__vault.os.getState().windows.find((w) => w.appId === 'nbt').id),
  );

  await tab('backups');
  await page.waitForSelector(`${win} [data-backup-now="true"]`);
  await page.click(`${win} [data-backup-now="true"]`);
  await page.waitForTimeout(2200);
  await ctx.shot('backups');
  await page.waitForSelector('[data-modal="true"]', { timeout: 6000 });
  await page.keyboard.press('Enter');

  await tab('schedules');
  await page.waitForSelector(`${win} [data-schedule="backup"]`);
  await page.waitForTimeout(200);
  await ctx.shot('zeitplaene');

  await tab('console');
  await page.evaluate(() => {
    const server = window.__vault.server;
    if (server) server.getState().stop();
  });
  await page.waitForSelector(`${win} [data-server-status="offline"]`, { timeout: 8000 });
  await page.waitForTimeout(300);
}
