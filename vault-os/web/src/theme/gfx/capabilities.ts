// What the graphics hardware can do (PLAN 12.8): checked once on a throwaway canvas.

export interface Capabilities {
  webgl2: boolean;
  maxTextureSize: number;
  /** Name of the renderer as the driver reports it, empty when hidden. */
  renderer: string;
  /** CPU rasterizers start on the lowest level. */
  software: boolean;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render driver|software/i;

let cached: Capabilities | null = null;

export function detectCapabilities(): Capabilities {
  if (cached) return cached;
  const none: Capabilities = { webgl2: false, maxTextureSize: 0, renderer: '', software: false };
  if (typeof document === 'undefined') return none;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (!gl) {
      cached = none;
      return cached;
    }
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    const size: unknown = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const renderer = typeof name === 'string' ? name : '';
    cached = {
      webgl2: true,
      maxTextureSize: typeof size === 'number' ? size : 0,
      renderer,
      software: SOFTWARE.test(renderer),
    };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = none;
  }
  return cached;
}
