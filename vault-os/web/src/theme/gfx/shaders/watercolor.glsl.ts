// The watercolor chain of PLAN 12.3 in one fragment shader: ink edges, wobble, posterize,
// pigment, halftone, print offset and paper, in this order.
//
// Edges come from the depth buffer alone. On a flat surface 1/z is linear across the
// screen, so its second difference is zero; it jumps at silhouettes (depth edges) and at
// creases (normal edges). That finds the same lines as a Sobel on depth and normals and
// needs no second render of the scene with a normal material.
export const watercolorFragment = /* glsl */ `
uniform sampler2D uNoise;
uniform float uStep;        // floor(time * 12): the seed of everything that moves
uniform float uPixel;       // device pixels per CSS pixel
uniform float uAngle;       // angle of one pixel in radians (vertical field of view / height)
uniform vec3 uInk;
uniform vec3 uHalftone;
uniform vec3 uPink;
uniform vec3 uTurquoise;
uniform float uEdgeThreshold;
uniform float uEdgeWidth;
uniform float uWobble;
uniform float uLevels;
uniform float uSoftness;
uniform float uPigmentEdge;
uniform float uPigmentGrain;
uniform float uHalftoneSize;
uniform float uHalftoneBelow;
uniform float uHalftoneOn;
uniform vec2 uOffsetShift;
uniform float uOffsetOpacity;
uniform float uPaper;

float invZ(vec2 uv) {
  return 1.0 / max(1e-4, -getViewZ(readDepth(uv)));
}

// Strength of an edge at uv, 0..1.
float edgeAt(vec2 uv, float width) {
  vec2 d = texelSize * width;
  float c = invZ(uv);
  float lx = abs(invZ(uv - vec2(d.x, 0.0)) + invZ(uv + vec2(d.x, 0.0)) - 2.0 * c);
  float ly = abs(invZ(uv - vec2(0.0, d.y)) + invZ(uv + vec2(0.0, d.y)) - 2.0 * c);
  float l1 = abs(invZ(uv - d) + invZ(uv + d) - 2.0 * c);
  float l2 = abs(invZ(uv + vec2(-d.x, d.y)) + invZ(uv + vec2(d.x, -d.y)) - 2.0 * c);
  float bend = max(max(lx, ly), max(l1, l2) * 0.5) / (c * uAngle * width);
  return smoothstep(uEdgeThreshold, uEdgeThreshold * 2.5, bend);
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  // 2 wobble: the whole picture shifts by a little noise that changes 12 times a second.
  vec2 seed = vec2(uStep * 0.37, uStep * 0.61);
  vec2 wobble = (texture2D(uNoise, uv * vec2(aspect, 1.0) * 1.7 + seed).rg - 0.5) * 2.0;
  vec2 p = uv + wobble * uWobble * uPixel * texelSize;

  vec3 color = clamp(texture2D(inputBuffer, p).rgb, 0.0, 1.0);

  // 3 posterize in display space, with a soft step between the levels.
  vec3 display = pow(color, vec3(1.0 / 2.2));
  vec3 scaled = display * (uLevels - 1.0);
  vec3 lower = floor(scaled);
  vec3 t = smoothstep(0.5 - uSoftness, 0.5 + uSoftness, scaled - lower);
  display = (lower + t) / (uLevels - 1.0);

  // 1 edges (drawn after the colour steps, so the lines stay crisp).
  float width = uEdgeWidth * uPixel;
  float ink = edgeAt(p, width);

  // 4 pigment: colour gathers along the edges, and the wash is grainy.
  float pool = edgeAt(p, width * 3.0);
  float grain = texture2D(uNoise, uv * vec2(aspect, 1.0) * 6.0).b - 0.5;
  display *= 1.0 - uPigmentEdge * pool * (1.0 - ink);
  display += grain * uPigmentGrain;

  // 5 halftone dots in the dark areas, on a grid turned by 45 degrees.
  float light = luma(display);
  if (uHalftoneOn > 0.5) {
    vec2 grid = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (uv * resolution) / (uHalftoneSize * uPixel);
    float dotSize = smoothstep(uHalftoneBelow, 0.0, light) * 0.48;
    float dotMask = 1.0 - smoothstep(dotSize - 0.06, dotSize + 0.06, length(fract(grid) - 0.5));
    display = mix(display, pow(uHalftone, vec3(1.0 / 2.2)), dotMask * 0.75 * step(light, uHalftoneBelow));
  }

  // 6 print offset: the line plate again in pink and turquoise, slightly out of register.
  if (uOffsetOpacity > 0.0) {
    vec2 shift = uOffsetShift * uPixel * texelSize;
    float pink = edgeAt(p - shift, width);
    float turquoise = edgeAt(p + shift, width);
    display = mix(display, pow(uPink, vec3(1.0 / 2.2)), pink * uOffsetOpacity);
    display = mix(display, pow(uTurquoise, vec3(1.0 / 2.2)), turquoise * uOffsetOpacity);
  }
  display = mix(display, pow(uInk, vec3(1.0 / 2.2)), ink);

  // 7 paper grain multiplies everything.
  float paper = texture2D(uNoise, uv * vec2(aspect, 1.0) * 3.0 + 0.31).a;
  display *= 1.0 - uPaper * paper;

  outputColor = vec4(pow(clamp(display, 0.0, 1.0), vec3(2.2)), inputColor.a);
}
`;
