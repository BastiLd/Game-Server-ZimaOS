// MaterialLibrary (PLAN 12.1 and 12.4): scenes ask for a slot, the library answers with the
// material of the active theme and builds every material at most once per theme. A library
// belongs to one window and is disposed with it.
import {
  AdditiveBlending,
  BackSide,
  Color,
  CustomBlending,
  DoubleSide,
  FrontSide,
  type Material,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  type Side,
  type Texture,
  OneMinusDstColorFactor,
  Vector2,
  type WebGLProgramParametersWithUniforms,
  ZeroFactor,
} from 'three';
import type { ThemeName } from '@/config/brand';
import { paintTexture, type TextureName, toonRamp } from './textures';

export type Slot =
  | 'steel'
  | 'wood'
  | 'floor'
  | 'wall'
  | 'prop'
  | 'pad'
  | 'paperEdge'
  /** Folders, tabs and label plates: one atlas the scene paints and hands over. */
  | 'labels'
  | 'lampGlow'
  | 'neonGlow'
  /** Pulsing outline of a search hit. */
  | 'highlight'
  /** Additive sheen over a drawer label. */
  | 'labelGlow'
  /** (Opus 5.5) Frame around the tab of the hovered folder. */
  | 'hoverFrame'
  /** (Opus 5.5) Plate over the face of the hovered tab (lightens it where the theme wants). */
  | 'hoverPlate';

type Shader = WebGLProgramParametersWithUniforms;
type Patch = (shader: Shader) => void;

/** Adds a shader patch without losing the ones a material already has. */
export function addShaderPatch(material: Material, key: string, patch: Patch): void {
  const before = material.onBeforeCompile.bind(material);
  const keyBefore = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => `${keyBefore()}|${key}`;
  material.needsUpdate = true;
}

interface SlotLook {
  color: string;
  texture?: TextureName;
  /** Texture repeats per metre of UV. */
  vertexColors?: boolean;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

/** Base colour of the page material (the page texture is multiplied with it). */
const PAGE_TINT: Record<ThemeName, string> = {
  realistic: '#a6a6a6',
  watercolor: '#c4c4c4',
  pixel: '#ffffff',
};

type UnlitSlot = 'highlight' | 'labelGlow' | 'hoverFrame' | 'hoverPlate';

const LOOKS: Record<ThemeName, Record<Exclude<Slot, UnlitSlot>, SlotLook>> = {
  realistic: {
    steel: { color: '#6B7480', texture: 'steel', vertexColors: true, metalness: 0.8, roughness: 0.45 },
    wood: { color: '#ffffff', texture: 'wood', roughness: 0.7 },
    floor: { color: '#ffffff', texture: 'floor', roughness: 0.85 },
    wall: { color: '#ffffff', texture: 'wall', roughness: 0.95 },
    prop: { color: '#ffffff', vertexColors: true, roughness: 0.6, metalness: 0.2 },
    pad: { color: '#ffffff', texture: 'pad', roughness: 0.9 },
    paperEdge: { color: '#e9e4d6', roughness: 0.95 },
    labels: { color: '#ffffff', roughness: 0.9 },
    lampGlow: { color: '#201408', emissive: '#ffd7a1', emissiveIntensity: 4 },
    neonGlow: { color: '#101418', emissive: '#dfeaff', emissiveIntensity: 5 },
  },
  watercolor: {
    steel: { color: '#ffffff', texture: 'steel', vertexColors: true },
    wood: { color: '#ffffff', texture: 'wood' },
    floor: { color: '#ffffff', texture: 'floor' },
    wall: { color: '#ffffff', texture: 'wall' },
    prop: { color: '#ffffff', vertexColors: true },
    pad: { color: '#ffffff', texture: 'pad' },
    paperEdge: { color: '#f6f0e4' },
    labels: { color: '#ffffff' },
    lampGlow: { color: '#f7de87', emissive: '#f7de87', emissiveIntensity: 0.25 },
    neonGlow: { color: '#ffffff', emissive: '#f6f0e4', emissiveIntensity: 0.25 },
  },
  pixel: {
    steel: { color: '#ffffff', texture: 'steel', vertexColors: true },
    wood: { color: '#ffffff', texture: 'wood' },
    floor: { color: '#ffffff', texture: 'floor' },
    wall: { color: '#ffffff', texture: 'wall' },
    prop: { color: '#ffffff', vertexColors: true },
    pad: { color: '#ffffff', texture: 'pad' },
    paperEdge: { color: '#AAAAAA' },
    labels: { color: '#ffffff' },
    lampGlow: { color: '#FFFF55', emissive: '#FFFF55', emissiveIntensity: 1 },
    neonGlow: { color: '#FFFFFF', emissive: '#FFFFFF', emissiveIntensity: 1 },
  },
};

const HIGHLIGHT: Record<ThemeName, string> = {
  realistic: '#9fe8ff',
  watercolor: '#f4a6c0',
  pixel: '#55FFFF',
};

/**
 * (Opus 5.5) Hover mark per theme, chosen by picture (BUILD-LOG, archive hover):
 * - realistic: a warm light rim and a faint additive sheen, the tab looks lit;
 * - watercolor: a frame of the ink colour of the line pass, the tab is drawn bolder;
 * - pixel: an inverting frame (destination colour flipped, like an XOR cursor), no plate.
 */
const HOVER_MARK: Record<ThemeName, { frame: string; plate: number }> = {
  realistic: { frame: '#fff6d8', plate: 0.07 },
  watercolor: { frame: '#2B2540', plate: 0 },
  pixel: { frame: '#ffffff', plate: 0 },
};

export interface LibraryOptions {
  anisotropy: number;
}

export class MaterialLibrary {
  /** Half the render size in pixels: the grid the pixel theme snaps its vertices to. */
  readonly snap = { value: new Vector2(160, 100) };
  private readonly materials = new Map<string, Material>();
  private readonly textures = new Map<string, Texture>();
  private ramp: Texture | null = null;
  private disposed = false;

  constructor(private readonly options: LibraryOptions) {}

  /** The material of a slot in a theme. Shared: never change it per object. */
  get(slot: Slot, theme: ThemeName): Material {
    const key = `${slot}:${theme}`;
    let material = this.materials.get(key);
    if (!material) {
      material = this.build(slot, theme);
      this.materials.set(key, material);
    }
    return material;
  }

  /** A fresh material of the paper kind for one sheet; the caller owns and disposes it. */
  createPage(theme: ThemeName, side: Side, map: Texture | null): Material {
    // Paper under the desk lamp gets several times the light of the room. A white sheet
    // would clip and swallow the thin strokes of the print, so the realistic sheet is
    // darker than its texture. (Opus 5.5) The same holds for the toon sheet of the
    // watercolor theme; the pixel theme has weak point lights and stays white.
    const color = PAGE_TINT[theme];
    const material = this.surface(theme, { color, roughness: 0.95 }, map);
    material.side = side;
    return material;
  }

  texture(name: TextureName, theme: ThemeName): Texture {
    const key = `${name}:${theme}`;
    let texture = this.textures.get(key);
    if (!texture) {
      texture = paintTexture(name, theme, this.options.anisotropy);
      this.textures.set(key, texture);
    }
    return texture;
  }

  /** Hands the atlas of the scene to the `labels` slot of a theme. */
  setLabels(theme: ThemeName, atlas: Texture): void {
    const material = this.get('labels', theme) as
      MeshStandardMaterial | MeshToonMaterial | MeshLambertMaterial;
    material.map = atlas;
    material.needsUpdate = true;
  }

  setRenderSize(width: number, height: number): void {
    this.snap.value.set(Math.max(1, width / 2), Math.max(1, height / 2));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const material of this.materials.values()) material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.ramp?.dispose();
    this.materials.clear();
    this.textures.clear();
  }

  private build(slot: Slot, theme: ThemeName): Material {
    if (slot === 'highlight') {
      return new MeshBasicMaterial({
        color: new Color(HIGHLIGHT[theme]),
        side: BackSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
    }
    if (slot === 'hoverFrame') {
      const look = HOVER_MARK[theme];
      const material =
        theme === 'pixel'
          ? new MeshBasicMaterial({
              color: new Color(look.frame),
              blending: CustomBlending,
              blendSrc: OneMinusDstColorFactor,
              blendDst: ZeroFactor,
              depthWrite: false,
            })
          : new MeshBasicMaterial({
              color: new Color(look.frame),
              transparent: false,
              opacity: 1,
              depthWrite: false,
            });
      // In the pixel theme the frame snaps to the same grid as the folder it hangs on.
      if (theme === 'pixel')
        addShaderPatch(material, 'snap', (shader) => pixelSnap(shader, this.snap, false));
      return material;
    }
    if (slot === 'hoverPlate') {
      const look = HOVER_MARK[theme];
      return new MeshBasicMaterial({
        color: new Color('#ffffff'),
        transparent: true,
        opacity: look.plate,
        blending: AdditiveBlending,
        depthWrite: false,
        visible: look.plate > 0,
      });
    }
    if (slot === 'labelGlow') {
      return new MeshBasicMaterial({
        color: new Color(theme === 'pixel' ? '#FFFF55' : '#fff2c4'),
        transparent: true,
        opacity: 0,
        ...(theme === 'watercolor' ? {} : { blending: AdditiveBlending }),
        depthWrite: false,
        side: DoubleSide,
      });
    }
    const look = LOOKS[theme][slot];
    const map = look.texture ? this.texture(look.texture, theme) : null;
    const material = this.surface(theme, look, map);
    material.side = FrontSide;
    return material;
  }

  /** The lit material class of a theme: Standard, Toon or Lambert (PLAN 12.2). */
  private surface(
    theme: ThemeName,
    look: SlotLook,
    map: Texture | null,
  ): MeshStandardMaterial | MeshToonMaterial | MeshLambertMaterial {
    const common = {
      color: new Color(look.color),
      map,
      vertexColors: look.vertexColors ?? false,
      emissive: new Color(look.emissive ?? '#000000'),
      emissiveIntensity: look.emissiveIntensity ?? 1,
    };
    if (theme === 'realistic') {
      return new MeshStandardMaterial({
        ...common,
        roughness: look.roughness ?? 0.8,
        metalness: look.metalness ?? 0,
        roughnessMap: look.metalness ? map : null,
      });
    }
    if (theme === 'watercolor') {
      this.ramp ??= toonRamp();
      return new MeshToonMaterial({ ...common, gradientMap: this.ramp });
    }
    const material = new MeshLambertMaterial({ ...common, flatShading: true });
    addShaderPatch(material, map ? 'snap-affine' : 'snap', (shader) =>
      pixelSnap(shader, this.snap, Boolean(map)),
    );
    return material;
  }
}

/**
 * Vertex snapping and, for textured furniture and figures, affine texture mapping (PLAN
 * 12.2). (Opus 5.5) Shared with the replay, which snaps its chunk meshes without the affine part.
 */
export function pixelSnap(shader: Shader, snap: { value: Vector2 }, affine: boolean): void {
  shader.uniforms.uSnap = snap;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', `uniform vec2 uSnap;\n${affine ? 'varying float vAffine;\n' : ''}void main() {`)
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec3 ndc = gl_Position.xyz / max(gl_Position.w, 1e-4);
        ndc.xy = floor(ndc.xy * uSnap + 0.5) / uSnap;
        gl_Position.xyz = ndc * gl_Position.w;
      }
      ${affine ? '#ifdef USE_MAP\n vAffine = gl_Position.w; vMapUv *= vAffine;\n#endif' : ''}`,
    );
  if (!affine) return;
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'varying float vAffine;\nvoid main() {')
    .replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        diffuseColor *= texture2D( map, vMapUv / vAffine );
      #endif`,
    );
}
