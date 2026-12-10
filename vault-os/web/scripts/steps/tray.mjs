// Tray details (PLAN 9.6): volume popup with mute, tooltip of the clock, selected desktop icons.
export default async function tray(page) {
  await page.waitForSelector('[data-screen="desktop"]');
  await page.mouse.move(700, 30);
  await page.mouse.down();
  await page.mouse.move(20, 300, { steps: 5 });
  await page.mouse.up();
  await page.click('[data-tray="volume"]');
  await page.waitForSelector('[data-volume-pop="true"]');
  await page.hover('[data-tray="clock"]');
  await page.waitForTimeout(600);
}
