import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Color, Uniform, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { EGA_PALETTE } from '../../profiles';

// Bodycam block of PLAN 12.3 (Opus 5.5): barrel distortion (outside the picture black),
// vignette 35 %, desaturation 25 %, grain 6 % and the night vision (green, gain x2). It runs
// last in every chain, in every theme and level, and only does something on camera 2. The
// theme only tints the grain; the pixel theme snaps the result back onto the EGA palette.
const fragment = /* glsl */ `
uniform float uOn;
uniform float uNight;
uniform float uBarrel;
uniform float uVignette;
uniform float uDesaturate;
uniform float uGrain;
uniform float uTime;
uniform vec3 uTint;
uniform float uPixel;
uniform vec3 uPalette[16];

float bcHash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float bcBayer(vec2 pixel) {
  int x = int(mod(pixel.x, 4.0));
  int y = int(mod(pixel.y, 4.0));
  int index = y * 4 + x;
  const float matrix[16] = float[16](
    0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0
  );
  return (matrix[index] + 0.5) / 16.0 - 0.5;
}

vec3 bcDisplay(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 bcLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uOn < 0.5) {
    outputColor = inputColor;
    return;
  }
  vec2 d = uv - 0.5;
  // r is 1 in the corners: uv' = c + (uv - c) * (1 + k r^2).
  float r2 = dot(d, d) * 2.0;
  vec2 src = 0.5 + d * (1.0 + uBarrel * r2);
  if (src.x < 0.0 || src.x > 1.0 || src.y < 0.0 || src.y > 1.0) {
    outputColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec3 color = texture2D(inputBuffer, src).rgb;
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(color, vec3(luma), uDesaturate);
  if (uNight > 0.5) color = vec3(luma * 2.0) * vec3(0.35, 1.0, 0.45);
  float edge = smoothstep(0.25, 0.75, length(d) * 1.35);
  color *= 1.0 - uVignette * edge;
  float grain = bcHash(floor(uv * resolution) + vec2(uTime * 61.0, uTime * 17.0)) - 0.5;
  color += grain * uGrain * uTint;
  color = max(color, vec3(0.0));
  if (uPixel > 0.5) {
    vec3 display = clamp(bcDisplay(color), 0.0, 1.0) + bcBayer(gl_FragCoord.xy) * 0.5 / 3.0;
    vec3 best = uPalette[0];
    float bestDistance = 1e9;
    for (int i = 0; i < 16; i++) {
      vec3 diff = display - uPalette[i];
      float distance2 = dot(diff, diff);
      if (distance2 < bestDistance) {
        bestDistance = distance2;
        best = uPalette[i];
      }
    }
    color = bcLinear(best);
  }
  outputColor = vec4(color, inputColor.a);
}
`;

export const BODYCAM_POST = {
  barrel: 0.35,
  vignette: 0.35,
  desaturate: 0.25,
  grain: 0.06,
} as const;

const GRAIN_TINT = {
  realistic: '#ffffff',
  watercolor: '#9d8cf0',
  pixel: '#55ff55',
} as const;

export class BodycamEffect extends Effect {
  private still = false;

  constructor(theme: keyof typeof GRAIN_TINT) {
    const palette = EGA_PALETTE.map((hex) => {
      const color = new Color().setStyle(hex).convertLinearToSRGB();
      return new Vector3(color.r, color.g, color.b);
    });
    const tint = new Color(GRAIN_TINT[theme]);
    super('BodycamEffect', fragment, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ['uOn', new Uniform(0)],
        ['uNight', new Uniform(0)],
        ['uBarrel', new Uniform(BODYCAM_POST.barrel)],
        ['uVignette', new Uniform(BODYCAM_POST.vignette)],
        ['uDesaturate', new Uniform(BODYCAM_POST.desaturate)],
        ['uGrain', new Uniform(BODYCAM_POST.grain)],
        ['uTime', new Uniform(0)],
        ['uTint', new Uniform(new Vector3(tint.r, tint.g, tint.b))],
        ['uPixel', new Uniform(theme === 'pixel' ? 1 : 0)],
        ['uPalette', new Uniform(palette)],
      ]),
    });
  }

  set(options: { on: boolean; night: boolean; still: boolean }): void {
    (this.uniforms.get('uOn') as Uniform<number>).value = options.on ? 1 : 0;
    (this.uniforms.get('uNight') as Uniform<number>).value = options.night ? 1 : 0;
    this.still = options.still;
  }

  override update(_renderer: WebGLRenderer, _input: WebGLRenderTarget, deltaTime?: number): void {
    if (this.still) return;
    const time = this.uniforms.get('uTime') as Uniform<number>;
    time.value = (time.value + (deltaTime ?? 0.016)) % 100;
  }
}
