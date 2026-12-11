import { BlendFunction, Effect } from 'postprocessing';
import { Color, Uniform, Vector3 } from 'three';
import { EGA_PALETTE } from '../../profiles';
import { paletteFragment } from '../../shaders/palette.glsl';
import { PIXEL_POST, type PostTune } from '../config';

/** Dither and palette of the pixel theme. The palette is compared in display space. */
export class PaletteEffect extends Effect {
  constructor({ dither = PIXEL_POST.dither }: { dither?: number } = {}) {
    const palette = EGA_PALETTE.map((hex) => {
      const color = new Color().setStyle(hex).convertLinearToSRGB();
      return new Vector3(color.r, color.g, color.b);
    });
    super('PaletteEffect', paletteFragment, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map<string, Uniform>([
        ['uPalette', new Uniform(palette)],
        ['uDither', new Uniform(dither)],
      ]),
    });
  }

  /** (Opus 5.5) Slider value of `/styleguide/gfx`. */
  tune(values: PostTune): void {
    const uniform = this.uniforms.get('uDither');
    if (uniform && values.dither !== undefined) uniform.value = values.dither;
  }
}
