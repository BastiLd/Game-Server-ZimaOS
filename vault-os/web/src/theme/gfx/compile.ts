// (Opus 5.5) Shader precompilation (PLAN 12.7 and 12.8). After the scene is built and after
// every theme or level change, all materials in the scene are compiled, the hidden ones too
// (X-ray ghost, silhouettes, glow), so the first X-ray or camera cut does not stall. With the
// parallel compile extension the page stays responsive; without it (software renderers) the
// compile runs at once, which costs what the next frame would have cost anyway.
import type { Camera, Scene, WebGLRenderer } from 'three';

export function precompile(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
  if (gl.extensions.has('KHR_parallel_shader_compile')) {
    void gl.compileAsync(scene, camera).catch(() => undefined);
    return;
  }
  gl.compile(scene, camera);
}
