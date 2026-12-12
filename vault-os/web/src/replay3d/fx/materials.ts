// Materials of the replay (PLAN 12.2, 12.4 and 12.6). (Opus 5.5) One library per window:
// it builds every material at most once per theme and disposes them with the window. The
// world materials read the baked light of the chunk meshes (attribute `aLight`: sky and
// block light), fade out for the X-ray view with a screen-door dither and are cut by the
// plane of the slider "Schnitt Y".
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  LineBasicMaterial,
  LinearMipmapLinearFilter,
  type Material,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  Plane,
  ShaderChunk,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { ThemeName } from '@/config/brand';
import type { SkinSpec } from '@/data/types';
import { addShaderPatch, pixelSnap } from '@/theme/gfx/materials';
import { toonRamp } from '@/theme/gfx/textures';
import { drawSkin } from '../players/skin';
import { textures } from '@/textures';
import { packTiles } from '@/textures/tiles';
import { drawAtlas } from '../world/atlas';
import { LAVA_FRAME_STEP } from '../world/mesh';

type Shader = WebGLProgramParametersWithUniforms;
type Lit = MeshStandardMaterial | MeshToonMaterial | MeshLambertMaterial;

/** Shield colours of the figures (PLAN 11.4), per theme (PLAN 12.5: pixel takes EGA). */
export const SHIELD: Record<ThemeName, Record<string, string>> = {
  realistic: {
    suspect: '#ff5a4e',
    accomplice: '#5fd36a',
    listener: '#b48cff',
    owner: '#5aa0ff',
    admin: '#f0c040',
  },
  watercolor: {
    suspect: '#e5604d',
    accomplice: '#5fae7a',
    listener: '#9d8cf0',
    owner: '#6f9fe0',
    admin: '#d9a520',
  },
  pixel: {
    suspect: '#FF5555',
    accomplice: '#55FF55',
    listener: '#FF55FF',
    owner: '#5555FF',
    admin: '#FFFF55',
  },
};

const XRAY_LOOK: Record<ThemeName, { ghost: string; lines: string; cavity: string; ink: string }> = {
  realistic: { ghost: '#9fe8ff', lines: '#9fe8ff', cavity: '#4fd8ff', ink: '#9fe8ff' },
  watercolor: { ghost: '#e9dfcb', lines: '#2b2540', cavity: '#7fd6d0', ink: '#2b2540' },
  // (Opus 5.5) a blue screen door with cyan lines: cyan on cyan read as one flat area.
  pixel: { ghost: '#5555ff', lines: '#55ffff', cavity: '#55ffff', ink: '#55ffff' },
};

const BAYER_GLSL = `
const float RV_BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float rvBayer(vec2 p) {
  ivec2 q = ivec2(mod(floor(p), 4.0));
  return (RV_BAYER[q.x + q.y * 4] + 0.5) / 16.0;
}
`;

/** The light chunk with the moon (directional light) scaled by the sky light of the vertex. */
const LIGHTS = ShaderChunk.lights_fragment_begin
  .replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= rvSky;',
  )
  .replace(
    'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );',
    'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * mix( uUnderground, 1.0, rvSky );',
  );

export interface WorldOptions {
  kind: 'opaque' | 'cutout' | 'lava' | 'roof' | 'trace';
}

export interface Shared {
  xray: { value: number };
  lavaFrame: { value: number };
  blockTint: { value: Color };
  blockGain: { value: number };
  underground: { value: number };
  traceGlow: { value: number };
  snap: { value: Vector2 };
}

export class ReplayMaterials {
  readonly shared: Shared = {
    xray: { value: 0 },
    lavaFrame: { value: 0 },
    blockTint: { value: new Color('#ffb066') },
    blockGain: { value: 1.2 },
    underground: { value: 0.25 },
    traceGlow: { value: 0 },
    snap: { value: new Vector2(160, 100) },
  };
  /** The slider "Schnitt Y": only the terrain is cut (PLAN 12.6). */
  readonly cut = new Plane(new Vector3(0, -1, 0), 1000);
  private readonly materials = new Map<string, Material>();
  private readonly textures = new Map<string, Texture>();
  private ramp: Texture | null = null;

  constructor(private readonly seed: number) {}

  private cached<T extends Material>(key: string, build: () => T): T {
    let material = this.materials.get(key) as T | undefined;
    if (!material) {
      material = build();
      this.materials.set(key, material);
    }
    return material;
  }

  atlas(theme: ThemeName): Texture {
    const key = `atlas:${theme}`;
    let texture = this.textures.get(key);
    if (!texture) {
      const canvas = drawAtlas(theme, this.seed, packTiles(textures()));
      texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.magFilter = NearestFilter;
      // Mipmaps in the realistic and watercolor themes only (PLAN 12.8).
      texture.generateMipmaps = theme !== 'pixel';
      texture.minFilter = theme === 'pixel' ? NearestFilter : LinearMipmapLinearFilter;
      texture.anisotropy = theme === 'pixel' ? 1 : 4;
      this.textures.set(key, texture);
    }
    return texture;
  }

  /**
   * (Opus 5.5) Round after stage 10, part B: repaints every atlas after a resource pack change.
   * A new size (another pack resolution) needs a new GPU texture, so the old one is freed.
   */
  refreshAtlases(): void {
    const tiles = packTiles(textures());
    for (const theme of ['realistic', 'watercolor', 'pixel'] as const) {
      const texture = this.textures.get(`atlas:${theme}`);
      if (!texture) continue;
      const old = texture.image as HTMLCanvasElement;
      const canvas = drawAtlas(theme, this.seed, tiles);
      if (canvas.width !== old.width) texture.dispose();
      texture.image = canvas;
      texture.needsUpdate = true;
    }
  }

  /** (Opus 5.5) The atlas canvas of a theme as uploaded (dev hook of check:texturen). */
  atlasCanvas(theme: ThemeName): HTMLCanvasElement | null {
    return (this.textures.get(`atlas:${theme}`)?.image as HTMLCanvasElement | undefined) ?? null;
  }

  skin(theme: ThemeName, name: string, spec: SkinSpec): Texture {
    const key = `skin:${theme}:${name}`;
    let texture = this.textures.get(key);
    if (!texture) {
      texture = new CanvasTexture(drawSkin(theme, spec));
      texture.colorSpace = SRGBColorSpace;
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      texture.generateMipmaps = false;
      this.textures.set(key, texture);
    }
    return texture;
  }

  private lit(
    theme: ThemeName,
    params: { map: Texture | null; vertexColors?: boolean; roughness?: number },
  ): Lit {
    const common = {
      color: new Color('#ffffff'),
      map: params.map,
      vertexColors: params.vertexColors ?? false,
    };
    if (theme === 'realistic')
      return new MeshStandardMaterial({ ...common, roughness: params.roughness ?? 0.9, metalness: 0 });
    if (theme === 'watercolor') {
      this.ramp ??= toonRamp();
      return new MeshToonMaterial({ ...common, gradientMap: this.ramp });
    }
    return new MeshLambertMaterial(common);
  }

  /** Chunk, roof, lava and trace-object material of a theme. */
  world(theme: ThemeName, options: WorldOptions): Material {
    return this.cached(`world:${options.kind}:${theme}`, () => {
      const { kind } = options;
      const material = this.lit(theme, { map: this.atlas(theme), vertexColors: true });
      material.side = FrontSide;
      if (kind === 'cutout') {
        material.transparent = true;
        material.alphaTest = 0.05;
      }
      if (kind === 'roof') material.transparent = true;
      if (kind === 'lava') {
        material.emissive = new Color('#ffffff');
        material.emissiveMap = material.map;
        material.emissiveIntensity = theme === 'realistic' ? 1.4 : theme === 'watercolor' ? 0.6 : 1;
      }
      if (kind !== 'trace') material.clippingPlanes = [this.cut];
      const steps = theme === 'watercolor' ? 4 : 0;
      const shared = this.shared;
      addShaderPatch(material, `rv-world-${kind}-${steps}`, (shader: Shader) => {
        shader.uniforms.uXray = shared.xray;
        shader.uniforms.uBlockTint = shared.blockTint;
        shader.uniforms.uBlockGain = shared.blockGain;
        shader.uniforms.uUnderground = shared.underground;
        shader.uniforms.uTraceGlow = shared.traceGlow;
        shader.uniforms.uLavaFrame = shared.lavaFrame;
        shader.vertexShader = shader.vertexShader
          .replace(
            'void main() {',
            'attribute vec2 aLight;\nvarying vec2 vLight;\nuniform float uLavaFrame;\nvoid main() {',
          )
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvLight = aLight;')
          .replace(
            '#include <uv_vertex>',
            kind === 'lava'
              ? `#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv.x += uLavaFrame * ${LAVA_FRAME_STEP.toFixed(6)};\n#endif\n#ifdef USE_EMISSIVEMAP\n\tvEmissiveMapUv.x += uLavaFrame * ${LAVA_FRAME_STEP.toFixed(6)};\n#endif`
              : '#include <uv_vertex>',
          );
        const quant = (v: string): string => (steps ? `(floor(${v} * ${steps}.0 + 0.5) / ${steps}.0)` : v);
        shader.fragmentShader = shader.fragmentShader
          .replace(
            'void main() {',
            `varying vec2 vLight;\nuniform float uXray;\nuniform vec3 uBlockTint;\nuniform float uBlockGain;\nuniform float uUnderground;\nuniform float uTraceGlow;\n${BAYER_GLSL}\nvoid main() {\n\tfloat rvSky = ${quant('vLight.x')};\n\tfloat rvBlock = ${quant('vLight.y')};\n${
              kind === 'trace' ? '' : '\tif ( uXray > 0.0 && rvBayer( gl_FragCoord.xy ) < uXray ) discard;\n'
            }`,
          )
          .replace(
            '#include <color_fragment>',
            steps
              ? '#ifdef USE_COLOR\n\tdiffuseColor.rgb *= floor( vColor.r * 4.0 + 0.5 ) / 4.0;\n#endif'
              : '#include <color_fragment>',
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * uBlockTint * pow( rvBlock, 1.6 ) * uBlockGain;${
              kind === 'trace' ? '\n\ttotalEmissiveRadiance += diffuseColor.rgb * uTraceGlow;' : ''
            }`,
          )
          .replace('#include <lights_fragment_begin>', LIGHTS);
        if (theme === 'pixel') pixelSnap(shader, shared.snap, false);
      });
      return material;
    });
  }

  /** Lamp block when it is lit, and other glowing trace parts. */
  glow(theme: ThemeName, color: string): Material {
    return this.cached(`glow:${color}:${theme}`, () => {
      const material = new MeshBasicMaterial({ color: new Color(color) });
      if (theme === 'pixel')
        addShaderPatch(material, 'snap', (shader) => pixelSnap(shader, this.shared.snap, false));
      return material;
    });
  }

  figure(theme: ThemeName, name: string, spec: SkinSpec): Material {
    return this.cached(`figure:${name}:${theme}`, () => {
      const map = this.skin(theme, name, spec);
      const material = this.lit(theme, { map, roughness: 0.85 });
      material.alphaTest = 0.5;
      if (theme === 'pixel') {
        addShaderPatch(material, 'snap-affine', (shader) => pixelSnap(shader, this.shared.snap, true));
        // (Opus 5.5) a little own light: after dither and palette the figures read against the stone.
        material.emissiveMap = map;
        material.emissive = new Color('#ffffff');
        material.emissiveIntensity = 0.8;
      }
      return material;
    });
  }

  silhouette(theme: ThemeName, role: string): Material {
    return this.cached(`silhouette:${role}:${theme}`, () => {
      const material = new MeshBasicMaterial({
        color: new Color(SHIELD[theme][role] ?? '#ffffff'),
        transparent: theme !== 'pixel',
        opacity: theme === 'pixel' ? 1 : theme === 'watercolor' ? 0.6 : 0.5,
        depthTest: false,
        depthWrite: false,
        fog: false,
      });
      if (theme === 'realistic') material.blending = AdditiveBlending;
      return material;
    });
  }

  item(theme: ThemeName): Material {
    return this.cached(`item:${theme}`, () => {
      const material = this.lit(theme, { map: null, vertexColors: true, roughness: 0.4 });
      // Faint cyan sheen of Effizienz II.
      material.emissive = new Color(theme === 'pixel' ? '#55FFFF' : '#2ad4ff');
      material.emissiveIntensity = theme === 'pixel' ? 0.15 : 0.22;
      material.side = DoubleSide;
      if (theme === 'pixel')
        addShaderPatch(material, 'snap', (shader) => pixelSnap(shader, this.shared.snap, false));
      return material;
    });
  }

  /** Ghost of the terrain in the X-ray view (PLAN 12.6, step 2). */
  ghost(theme: ThemeName): Material {
    return this.cached(`ghost:${theme}`, () => {
      const look = XRAY_LOOK[theme];
      const material = new MeshBasicMaterial({
        color: new Color(look.ghost),
        transparent: theme !== 'pixel',
        opacity: 0.12,
        depthWrite: false,
        fog: false,
        side: DoubleSide,
      });
      material.clippingPlanes = [this.cut];
      const lines = new Color(look.lines);
      addShaderPatch(material, `rv-ghost-${theme}`, (shader) => {
        shader.uniforms.uXray = this.shared.xray;
        shader.uniforms.uLine = { value: lines };
        shader.vertexShader = shader.vertexShader
          .replace('void main() {', 'varying vec3 vRvWorld;\nvoid main() {')
          .replace(
            '#include <worldpos_vertex>',
            '#include <worldpos_vertex>\n\tvRvWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            'void main() {',
            `varying vec3 vRvWorld;\nuniform float uXray;\nuniform vec3 uLine;\n${BAYER_GLSL}\nvoid main() {`,
          )
          .replace(
            '#include <opaque_fragment>',
            `{
              vec3 w = fwidth( vRvWorld );
              vec3 d = abs( fract( vRvWorld - 0.5 ) - 0.5 ) / max( w, vec3( 1e-4 ) );
              float line = 0.0;
              if ( w.x > 1e-5 ) line = max( line, 1.0 - clamp( d.x, 0.0, 1.0 ) );
              if ( w.y > 1e-5 ) line = max( line, 1.0 - clamp( d.y, 0.0, 1.0 ) );
              if ( w.z > 1e-5 ) line = max( line, 1.0 - clamp( d.z, 0.0, 1.0 ) );
              // (Opus 5.5) the block grid fades out where a block is only a few pixels wide;
              // far away the lines filled every pixel (in the pixel theme the whole view).
              line *= 1.0 - smoothstep( 0.12, 0.3, max( w.x, max( w.y, w.z ) ) );
              outgoingLight = mix( outgoingLight, uLine, line * 0.6 );
              diffuseColor.a = mix( diffuseColor.a, 0.35, line * 0.5 ) * uXray;
              ${theme === 'pixel' ? 'if ( rvBayer( gl_FragCoord.xy ) >= 0.12 * uXray && line < 0.5 ) discard;' : ''}
            }
            #include <opaque_fragment>`,
          );
        if (theme === 'pixel') pixelSnap(shader, this.shared.snap, false);
      });
      return material;
    });
  }

  /** Cavity outlines (PLAN 12.6, step 3). */
  cavity(theme: ThemeName): LineBasicMaterial {
    return this.cached(`cavity:${theme}`, () => {
      const material = new LineBasicMaterial({
        color: new Color(XRAY_LOOK[theme].cavity),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      });
      material.clippingPlanes = [this.cut];
      return material;
    });
  }

  /** Coloured lines with vertex colours and alpha (trails, item path, sight lines, signals). */
  lines(key: string, depthTest = true): LineBasicMaterial {
    return this.cached(
      `lines:${key}`,
      () =>
        new LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthTest,
          depthWrite: false,
          fog: false,
        }),
    );
  }

  /** Torches: bright, unlit (the flame is the light). */
  torch(theme: ThemeName): Material {
    return this.cached(`torch:${theme}`, () => {
      const material = new MeshBasicMaterial({ map: this.atlas(theme), alphaTest: 0.5, side: DoubleSide });
      if (theme === 'pixel')
        addShaderPatch(material, 'snap', (shader) => pixelSnap(shader, this.shared.snap, false));
      return material;
    });
  }

  /** (Opus 5.5) Half the render size: the grid the pixel theme snaps its vertices to. */
  setRenderSize(width: number, height: number): void {
    this.shared.snap.value.set(Math.max(1, width / 2), Math.max(1, height / 2));
  }

  /**
   * (Opus 5.5) Glass of cage and window panes (PLAN 12.4): realistic Standard at 25 %
   * without a transmission pass, watercolor Toon at 30 % with an ink frame, pixel as
   * screen-door transparency (every second Bayer cell). The pane needs UVs from 0 to 1.
   */
  glass(theme: ThemeName): Material {
    return this.cached(`glass:${theme}`, () => {
      if (theme === 'realistic')
        return new MeshStandardMaterial({
          color: new Color('#cfe6ee'),
          roughness: 0.05,
          metalness: 0,
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
          side: DoubleSide,
        });
      if (theme === 'watercolor') {
        this.ramp ??= toonRamp();
        const material = new MeshToonMaterial({
          color: new Color('#bfe9ee'),
          gradientMap: this.ramp,
          transparent: true,
          opacity: 0.3,
          side: DoubleSide,
        });
        addShaderPatch(material, 'rv-glass-ink', (shader: Shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('void main() {', 'varying vec2 vRvUv;\nvoid main() {')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvRvUv = uv;');
          shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'varying vec2 vRvUv;\nvoid main() {')
            .replace(
              '#include <opaque_fragment>',
              `float rvEdge = min( min( vRvUv.x, 1.0 - vRvUv.x ), min( vRvUv.y, 1.0 - vRvUv.y ) );
              if ( rvEdge < 0.03 ) { outgoingLight = vec3( 0.169, 0.145, 0.251 ); diffuseColor.a = 1.0; }
              #include <opaque_fragment>`,
            );
        });
        return material;
      }
      const material = new MeshLambertMaterial({ color: new Color('#55FFFF'), side: DoubleSide });
      addShaderPatch(material, 'rv-glass-door', (shader: Shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          'void main() {',
          `${BAYER_GLSL}\nvoid main() {\n\tif ( rvBayer( gl_FragCoord.xy ) >= 0.5 ) discard;`,
        );
        pixelSnap(shader, this.shared.snap, false);
      });
      return material;
    });
  }

  dispose(): void {
    for (const material of this.materials.values()) material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.ramp?.dispose();
    this.materials.clear();
    this.textures.clear();
  }
}
