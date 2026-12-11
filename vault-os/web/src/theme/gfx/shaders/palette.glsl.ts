// Pixel chain of PLAN 12.3: 4 x 4 Bayer dither, then the nearest of the 16 EGA colours.
export const paletteFragment = /* glsl */ `
uniform vec3 uPalette[16];
uniform float uDither;

float bayer4(vec2 pixel) {
  int x = int(mod(pixel.x, 4.0));
  int y = int(mod(pixel.y, 4.0));
  int index = y * 4 + x;
  const float matrix[16] = float[16](
    0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0
  );
  return (matrix[index] + 0.5) / 16.0 - 0.5;
}

vec3 toDisplay(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 color = toDisplay(clamp(inputColor.rgb, 0.0, 1.0));
  // One palette step is a third of the range (levels 00, 55, AA, FF).
  color += bayer4(gl_FragCoord.xy) * uDither / 3.0;
  vec3 best = uPalette[0];
  float bestDistance = 1e9;
  for (int i = 0; i < 16; i++) {
    vec3 diff = color - uPalette[i];
    float distance2 = dot(diff, diff);
    if (distance2 < bestDistance) {
      bestDistance = distance2;
      best = uPalette[i];
    }
  }
  outputColor = vec4(toLinear(best), inputColor.a);
}
`;
