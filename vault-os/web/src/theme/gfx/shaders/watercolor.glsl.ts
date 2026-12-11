// The watercolor chain of PLAN 12.3 in one fragment shader: ink edges, wobble, posterize,
// pigment, halftone, print offset and paper, in this order.
//
// Edges come from the depth buffer alone. Perspective depth is affine in 1/z, and on a
// flat surface 1/z is linear across the screen, so the second difference of the depth is
// zero; it jumps at silhouettes (depth edges) and at creases (normal edges). That finds
// the same lines as a Sobel on depth and normals and needs no second render of the scene
// with a normal material.
//
// (Opus 5.5) A fixed scale on the second difference failed twice: at grazing angles (desk
// top, floor, a page seen edge-on while it turns) the rounding of the depth buffer and the
// small facets of a curved sheet read as edges and inked whole surfaces. Now each direction
// gives two measures, and the larger one counts:
// - crease: the change of the surface angle between the left and the right neighbour, from
//   the slopes in units of a surface turned 45 degrees away (atan of the slope is the angle);
//   a few degrees between facets stay below the threshold, a box corner does not;
// - jump: one neighbour lies much further away than the other (silhouette), measured as the
//   ratio of the steeper to the flatter slope.
// A floor (uDepthNoise) swallows the rounding on surfaces far away.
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
uniform float uDepthNoise; // rounding of the depth buffer that is not an edge

// Edge measure along one direction (see above), comparable with uEdgeThreshold.
float bendAlong(vec2 uv, vec2 offset, float c, float slope) {
  float a = readDepth(uv - offset);
  float b = readDepth(uv + offset);
  if (abs(a + b - 2.0 * c) < uDepthNoise) return 0.0;
  float left = (c - a) / slope;
  float right = (b - c) / slope;
  float crease = abs(atan(right) - atan(left));
  float steep = max(abs(left), abs(right));
  float gentle = max(min(abs(left), abs(right)), 1.0);
  float jump = (steep / gentle - 1.0) * 0.25;
  return max(crease, jump);
}

// Strength of an edge at uv, 0..1.
float edgeAt(vec2 uv, float width) {
  // (Opus 5.5) Sample whole pixels: the depth texture has no filtering, so a step of 1.5 px
  // became 1 px on one side and 2 px on the other, the two slopes differed by half and the
  // pattern of that rounding (moved by the wobble) showed up as ink blots.
  float stepPx = max(1.0, floor(width + 0.5));
  uv = (floor(uv * resolution) + 0.5) * texelSize;
  vec2 d = texelSize * stepPx;
  float c = readDepth(uv);
  // Depth change per step of a surface turned 45 degrees away from the view:
  // d(depth) = d(1/z) * near * far / (far - near), d(1/z) = (1/z) * angle * step.
  float invZ = (cameraFar - (cameraFar - cameraNear) * c) / (cameraNear * cameraFar);
  float slope = max(1e-7, invZ * uAngle * stepPx * cameraNear * cameraFar / (cameraFar - cameraNear));
  float bend = max(bendAlong(uv, vec2(d.x, 0.0), c, slope), bendAlong(uv, vec2(0.0, d.y), c, slope));
  bend = max(bend, 0.7 * max(bendAlong(uv, d, c, slope), bendAlong(uv, vec2(-d.x, d.y), c, slope)));
  return smoothstep(uEdgeThreshold, uEdgeThreshold * 2.5, bend);
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  // 2 wobble: the whole picture shifts by a little noise that changes 12 times a second.
  // (Opus 5.5) One noise texel spans about 40 px, so lines sway instead of fraying: at
  // 3 px per texel the shift scrambled thin print like the folder tabs.
  vec2 seed = vec2(uStep * 0.37, uStep * 0.61);
  vec2 wobble = (texture2D(uNoise, uv * vec2(aspect, 1.0) * 0.15 + seed).rg - 0.5) * 2.0;
  vec2 p = uv + wobble * uWobble * uPixel * texelSize;

  vec3 color = clamp(texture2D(inputBuffer, p).rgb, 0.0, 1.0);

  // 3 posterize in display space, with a soft step between the levels. (Opus 5.5) Only the
  // brightness is rounded, the hue stays: rounding each channel on its own turned the soft
  // light on the wall into pink, yellow and lilac patches.
  vec3 display = pow(color, vec3(1.0 / 2.2));
  float value = max(max(display.r, display.g), display.b);
  float scaled = value * (uLevels - 1.0);
  float lower = floor(scaled);
  float t = smoothstep(0.5 - uSoftness, 0.5 + uSoftness, scaled - lower);
  display *= ((lower + t) / (uLevels - 1.0)) / max(value, 1e-3);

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
