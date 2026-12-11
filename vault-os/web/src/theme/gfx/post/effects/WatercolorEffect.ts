import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import {
  type Camera,
  Color,
  PerspectiveCamera,
  type Texture,
  Uniform,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { watercolorFragment } from '../../shaders/watercolor.glsl';
import { WATERCOLOR_POST } from '../config';

export interface WatercolorOptions {
  noise: Texture;
  /** Halftone dots (off on "Mittel" and "Niedrig"). */
  halftone?: boolean;
  /** Pigment and paper (off on "Niedrig"). */
  pigment?: boolean;
  /** Print offset of the line plate (off on "Niedrig"). */
  offset?: boolean;
  /** Wobble on twos (off with reduced motion). */
  wobble?: boolean;
}

const linear = (hex: string): Vector3 => {
  const color = new Color(hex);
  return new Vector3(color.r, color.g, color.b);
};

export class WatercolorEffect extends Effect {
  private camera: PerspectiveCamera | null = null;
  private readonly wobbleOn: boolean;

  constructor({ noise, halftone = true, pigment = true, offset = true, wobble = true }: WatercolorOptions) {
    const c = WATERCOLOR_POST;
    super('WatercolorEffect', watercolorFragment, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['uNoise', new Uniform(noise)],
        ['uStep', new Uniform(0)],
        ['uPixel', new Uniform(1)],
        ['uAngle', new Uniform(0.001)],
        ['uInk', new Uniform(linear(c.ink))],
        ['uHalftone', new Uniform(linear(c.halftoneColor))],
        ['uPink', new Uniform(linear(c.offsetPink))],
        ['uTurquoise', new Uniform(linear(c.offsetTurquoise))],
        ['uEdgeThreshold', new Uniform(c.edgeThreshold)],
        ['uEdgeWidth', new Uniform(c.edgeWidth)],
        ['uWobble', new Uniform(wobble ? c.wobble : 0)],
        ['uLevels', new Uniform(c.posterizeLevels)],
        ['uSoftness', new Uniform(c.posterizeSoftness)],
        ['uPigmentEdge', new Uniform(pigment ? c.pigmentEdge : 0)],
        ['uPigmentGrain', new Uniform(pigment ? c.pigmentGrain : 0)],
        ['uHalftoneSize', new Uniform(c.halftoneSize)],
        ['uHalftoneBelow', new Uniform(c.halftoneBelow)],
        ['uHalftoneOn', new Uniform(halftone ? 1 : 0)],
        ['uOffsetShift', new Uniform(new Vector2(c.offsetShift[0], c.offsetShift[1]))],
        ['uOffsetOpacity', new Uniform(offset ? c.offsetOpacity : 0)],
        ['uPaper', new Uniform(pigment ? c.paper : 0)],
        ['uDepthNoise', new Uniform(c.depthNoise)],
      ]),
    });
    this.wobbleOn = wobble;
  }

  /** The effect pass hands over the camera that drew the scene. */
  override set mainCamera(value: Camera) {
    this.camera = value instanceof PerspectiveCamera ? value : null;
  }

  override update(renderer: WebGLRenderer): void {
    const size = renderer.getDrawingBufferSize(new Vector2());
    const set = (name: string, value: number): void => {
      const uniform = this.uniforms.get(name);
      if (uniform) uniform.value = value;
    };
    set('uPixel', renderer.getPixelRatio());
    if (this.camera) set('uAngle', (this.camera.fov * Math.PI) / 180 / Math.max(1, size.y));
    if (this.wobbleOn)
      set('uStep', Math.floor((performance.now() / 1000) * WATERCOLOR_POST.wobbleRate) % 4096);
  }
}
