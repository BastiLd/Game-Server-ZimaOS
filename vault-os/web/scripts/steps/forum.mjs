// FORUM (PLAN 9.19): start page, a section with pages, the story topic with a local
// reply, the picture topic, the member list, a profile, search results and the 404 page.
export default async function forum(page, ctx) {
  const win = '[data-window="forum"]';
  const address = `${win} [data-browser-address="true"]`;
  const open = async (path) => {
    await page.fill(address, `http://forum.eichenhain.lan${path}`);
    await page.press(address, 'Enter');
    await page.waitForSelector(`${win} [data-forum-url="${path}"]`);
    await page.waitForTimeout(250);
  };
  await page.waitForSelector(`${win} [data-forum-section="meldungen"]`);
  await page.waitForTimeout(300);
  await ctx.shot('start');

  await page.click(`${win} [data-forum-link="/bereich/allgemeines"]`);
  await page.waitForSelector(`${win} [data-forum-pages="1/3"]`);
  await page.click(`${win} [data-forum-page="next"]`);
  await page.waitForSelector(`${win} [data-forum-pages="2/3"]`);
  await page.waitForTimeout(250);
  await ctx.shot('bereich');

  await open('/thema/eisenschaufel-verschwunden');
  await page.waitForSelector(`${win} [data-forum-staffbox="2026-ITM-88492"]`);
  await ctx.shot('thema');
  await page.fill(
    `${win} [data-forum-editor="true"]`,
    'Kurzer Zwischenstand: Wir werten gerade die Protokolle aus.',
  );
  await page.click(`${win} [data-forum-format="bold"]`);
  await page.click(`${win} [data-forum-send="true"]`);
  await page.waitForSelector(`${win} [data-forum-post^="local-"]`);
  await page.locator(`${win} [data-forum-post^="local-"]`).scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await ctx.shot('antwort');

  await open('/thema/mein-hafen');
  await ctx.shot('bilder');
  await open('/mitglieder');
  await page.waitForSelector(`${win} [data-forum-members="14"]`);
  await ctx.shot('mitglieder');
  await open('/profil/SpielerA');
  await ctx.shot('profil');

  await page.fill(`${win} [data-forum-search="true"]`, 'Laternen');
  await page.click(`${win} [data-forum-search-go="true"]`);
  await page.waitForSelector(`${win} [data-forum-hits]`);
  await page.waitForTimeout(250);
  await ctx.shot('suche');

  await open('/gibt-es-nicht');
  await page.waitForSelector(`${win} [data-forum-error="missing"]`);
  await ctx.shot('404');
  await page.click(`${win} [data-browser="back"]`);
  await page.waitForTimeout(250);
}
