// (Opus 5.5) Console messages the checks do not count, because they are not ours:
// - the software renderer of the build machine reports a stall whenever a WebGL frame is
//   read back ("GPU stall due to ReadPixels");
// - react-three-fiber 9.8 still creates a THREE.Clock, which three 0.187 marks as deprecated.
// Every other error or warning still fails a check.
export const FOREIGN = [/GPU stall due to ReadPixels/, /THREE\.Clock: This module has been deprecated/];

/** True when a console message of type error or warning should count. */
export const counts = (msg) =>
  (msg.type() === 'error' || msg.type() === 'warning') && !FOREIGN.some((re) => re.test(msg.text()));

/** Waits until the archive window shows the case file `id`, or any file for null (3D folder or 2D list). */
export async function waitForArchiveCase(page, id) {
  await page.waitForFunction(
    (caseId) => {
      const win = document.querySelector('[data-window="archive"]');
      if (!win) return false;
      const scene = win.querySelector('[data-scene-ready]');
      if (scene) {
        const file = scene.getAttribute('data-file');
        return (caseId === null ? Boolean(file) : file === caseId) && !scene.hasAttribute('data-busy');
      }
      return (
        win.querySelector('[data-archive-list]') !== null &&
        (caseId === null || win.textContent.includes(caseId))
      );
    },
    id,
    { timeout: 90000 },
  );
}
