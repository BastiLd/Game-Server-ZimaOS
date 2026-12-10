// Start menu with the submenus Programme > Ermittlung open (PLAN 9.6).
export default async function startMenu(page) {
  await page.waitForSelector('[data-screen="desktop"]');
  await page.click('[data-start="true"]');
  await page.waitForSelector('[data-start-menu="true"]');
  await page.getByRole('menuitem', { name: 'Programme' }).hover();
  await page.getByRole('menuitem', { name: 'Ermittlung' }).hover();
  await page.getByRole('menuitem', { name: 'LOCKDOWN.exe' }).hover();
}
