// (Opus 5.5) Context loss of a 3D canvas (PLAN 12.9). The window shows "Grafik wird
// wiederhergestellt …" while the context is lost; after `webglcontextrestored` the canvas is
// mounted again from scratch, so the material library, atlases and environment are rebuilt,
// while camera, playhead and drawers stay in their stores.
import type { WebGLRenderer } from 'three';

export function watchContext(
  gl: WebGLRenderer,
  onContext: (lost: boolean) => void,
  remount: () => void,
): void {
  const canvas = gl.domElement;
  let retired = false;
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    // Unmounting the old canvas loses its context once more; that is no new loss.
    if (!retired) onContext(true);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (retired) return;
    retired = true;
    // The old context is let go again before the remount: disposing the old resources on a
    // restored context would delete objects that no longer belong to it.
    gl.forceContextLoss();
    // The unmount asks for the loss once more; on a lost context the browser warns about it.
    gl.forceContextLoss = () => undefined;
    onContext(false);
    remount();
  });
}
