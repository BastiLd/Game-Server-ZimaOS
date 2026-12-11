// (Opus 5.5) Small windows of PLAN 9.23: one picture per window, each alone on the desktop.
const only = async (page, id, params) => {
  await page.evaluate(() => {
    const os = window.__vault.os.getState();
    for (const win of [...os.windows]) os.closeWindow(win.id);
  });
  await page.evaluate(([app, p]) => void window.__vault.launch(app, p), [id, params ?? {}]);
  await page.waitForSelector(`[data-window="${id}"] [data-app-ready="${id}"]`, { state: 'attached' });
  await page.waitForTimeout(400);
};

export default async function system(page, ctx) {
  await page.waitForSelector('[data-screen="desktop"]');
  await only(page, 'trash');
  await page.click('[data-window="trash"] tbody tr >> nth=0');
  await ctx.shot('papierkorb');
  await page.click('[data-trash="empty"]');
  await page.click('[data-modal="true"] button[data-default="true"]');
  await page.waitForSelector('[data-window="trash"] [data-state="empty"]');
  await ctx.shot('papierkorb-leer');

  await only(page, 'properties', { target: 'archive' });
  await ctx.shot('eigenschaften');
  await page.click('[data-window="properties"] [role="tab"] >> nth=1');
  await ctx.shot('eigenschaften-details');

  await only(page, 'about');
  await ctx.shot('ueber');
  await page.click('[data-about-licenses-button="true"]');
  await page.waitForSelector('[data-about-licenses="true"]');
  await ctx.shot('lizenzen');

  await only(page, 'help', { topic: 'replay' });
  await ctx.shot('hilfe');

  await only(page, 'notepad');
  await page.click('[data-notepad="true"]');
  await page.keyboard.press('End');
  await page.keyboard.type('Zeugen SpielerZ befragen');
  await ctx.shot('notizblock');

  await page.evaluate(() => {
    for (const id of ['tracker', 'chat', 'taskmgr']) void window.__vault.launch(id);
  });
  await page.waitForSelector(`[data-window="taskmgr"] [data-app-ready="taskmgr"]`, { state: 'attached' });
  await page.waitForTimeout(600);
  await ctx.shot('taskmanager');
  await page.click('[data-window="taskmgr"] [role="tab"] >> nth=1');
  await page.waitForTimeout(3500);
  await ctx.shot('taskmanager-leistung');
}
