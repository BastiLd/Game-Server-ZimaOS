// Particles, lockdown cage and voice waves (PLAN 11.4). (Opus 5.5) Everything is a pure
// function of the replay time: a jump shows the same picture as playing up to it.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Points,
  PointsMaterial,
  RingGeometry,
  ShaderMaterial,
} from 'three';
import type { ThemeName } from '@/config/brand';
import type { ReplayData, Vec3 } from '@/data/types';
import type { SceneState } from '../choreo/state';
import { LAVA_POINT } from '../choreo/state';
import { hash3 } from '../world/generate';
import { DOOR, TRIPWIRE } from '../world/layout';

export const MAX_PARTICLES = 300;

interface Emitter {
  /** Particles this emitter may use at most. */
  count: number;
  /** Fills particle i (0 … count-1); returns false when it is not alive. */
  fill: (i: number, out: { p: Vec3; c: [number, number, number] }) => boolean;
}

const COLORS: Record<ThemeName, Record<string, [number, number, number]>> = {
  realistic: {
    spark: [1, 0.75, 0.3],
    dust: [0.6, 0.6, 0.62],
    smoke: [0.35, 0.33, 0.33],
    swirl: [0.7, 0.4, 1],
    pulse: [1, 0.15, 0.1],
    cage: [1, 0.25, 0.25],
    pop: [0.6, 0.95, 1],
  },
  watercolor: {
    spark: [0.97, 0.87, 0.53],
    dust: [0.55, 0.5, 0.6],
    smoke: [0.6, 0.55, 0.7],
    swirl: [0.62, 0.55, 0.94],
    pulse: [0.9, 0.38, 0.3],
    cage: [0.9, 0.38, 0.3],
    pop: [0.5, 0.84, 0.82],
  },
  pixel: {
    spark: [1, 1, 0.33],
    dust: [0.67, 0.67, 0.67],
    smoke: [0.33, 0.33, 0.33],
    swirl: [1, 0.33, 1],
    pulse: [1, 0.33, 0.33],
    cage: [1, 0.33, 0.33],
    pop: [0.33, 1, 1],
  },
};

const r = (i: number, k: number, seed: number): number => hash3(i, k, 77, seed);

export class EffectsRig {
  readonly root = new Group();
  private readonly points: Points;
  private readonly geometry = new BufferGeometry();
  private readonly positions = new Float32Array(MAX_PARTICLES * 3);
  private readonly colors = new Float32Array(MAX_PARTICLES * 3);
  private readonly cage: Mesh;
  private readonly cageRing: Mesh;
  private readonly cageGeometry = new BoxGeometry(3, 3, 3);
  private readonly ringGeometry = new RingGeometry(1.5, 1.7, 48);
  private readonly waveGeometry = new RingGeometry(0.97, 1, 96);
  private readonly cageMaterial: ShaderMaterial;
  private readonly ringMaterial = new MeshBasicMaterial({
    color: '#ff3b30',
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  private readonly waveMaterial = new MeshBasicMaterial({
    color: '#8fd3ff',
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  private readonly waves: Mesh[] = [];
  private readonly hearing: Mesh;
  private theme: ThemeName = 'realistic';
  limit = MAX_PARTICLES;

  constructor(private readonly data: ReplayData) {
    this.geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    this.points = new Points(
      this.geometry,
      new PointsMaterial({
        size: 0.1,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.points.frustumCulled = false;
    this.cageMaterial = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: {
        uF: { value: 0 },
        uTime: { value: 0 },
        uColor: { value: new Color('#ff3b30') },
        uScan: { value: 1 },
      },
      vertexShader: `varying vec2 vUv; varying vec3 vPos;
        void main() { vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vPos; uniform float uF; uniform float uTime; uniform vec3 uColor; uniform float uScan;
        void main() {
          vec2 g = abs(fract(vUv * 6.0 - 0.5) - 0.5) / fwidth(vUv * 6.0);
          float grid = 1.0 - clamp(min(g.x, g.y), 0.0, 1.0);
          float scan = uScan * (0.5 + 0.5 * sin(vPos.y * 18.0 - uTime * 5.0));
          float a = (0.12 + grid * 0.55 + scan * 0.06) * uF;
          gl_FragColor = vec4(uColor, a);
        }`,
    });
    this.cage = new Mesh(this.cageGeometry, this.cageMaterial);
    this.cage.renderOrder = 5;
    this.cageRing = new Mesh(this.ringGeometry, this.ringMaterial);
    this.cageRing.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 3; i += 1) {
      const wave = new Mesh(this.waveGeometry, this.waveMaterial.clone());
      wave.rotation.x = -Math.PI / 2;
      this.waves.push(wave);
      this.root.add(wave);
    }
    this.hearing = new Mesh(
      this.waveGeometry,
      new MeshBasicMaterial({
        color: '#55dd77',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      }),
    );
    this.hearing.rotation.x = -Math.PI / 2;
    this.root.add(this.points, this.cage, this.cageRing, this.hearing);
  }

  applyTheme(theme: ThemeName): void {
    this.theme = theme;
    const points = this.points.material as PointsMaterial;
    points.size = theme === 'pixel' ? 0.16 : 0.1;
    points.transparent = theme !== 'pixel';
    points.blending = theme === 'realistic' ? AdditiveBlending : NormalBlending;
    points.needsUpdate = true;
    const red = theme === 'watercolor' ? '#e5604d' : theme === 'pixel' ? '#FF5555' : '#ff3b30';
    this.cageMaterial.uniforms.uColor = { value: new Color(red) };
    this.ringMaterial.color = new Color(red);
    const wave = theme === 'watercolor' ? '#7fd6d0' : theme === 'pixel' ? '#55FFFF' : '#8fd3ff';
    for (const w of this.waves) (w.material as MeshBasicMaterial).color = new Color(wave);
  }

  private emitters(state: SceneState, t: number): Emitter[] {
    const at = (kind: string): number =>
      this.data.events.find((e) => e.kind === kind)?.t ?? Number.POSITIVE_INFINITY;
    const seed = this.data.seed;
    const c = COLORS[this.theme];
    const list: Emitter[] = [];
    const burst = (
      start: number,
      life: number,
      count: number,
      origin: Vec3,
      color: [number, number, number],
      spread: number,
      up: number,
      gravity: number,
    ) => {
      if (t < start || t > start + life) return;
      list.push({
        count,
        fill: (i, out) => {
          const age = (t - start) / 1000 - r(i, 9, seed) * 0.2;
          if (age < 0 || age > life / 1000) return false;
          const vx = (r(i, 1, seed) - 0.5) * spread;
          const vz = (r(i, 2, seed) - 0.5) * spread;
          const vy = r(i, 3, seed) * up;
          out.p = [origin[0] + vx * age, origin[1] + vy * age - gravity * age * age, origin[2] + vz * age];
          out.c = color;
          return true;
        },
      });
    };
    burst(
      at('tripwire'),
      1000,
      40,
      [TRIPWIRE.x + 0.5, TRIPWIRE.y + 0.15, -12.5],
      c.spark as [number, number, number],
      3,
      2.5,
      4,
    );
    burst(
      at('door'),
      1300,
      40,
      [DOOR.x + 0.5, DOOR.y0 + 0.8, DOOR.z + 0.5],
      c.dust as [number, number, number],
      1.6,
      0.6,
      0.15,
    );
    burst(at('pickup'), 400, 16, [152.14, 12.2, -11.88], c.pop as [number, number, number], 2.2, 2, 1);
    burst(at('destroy'), 2000, 50, LAVA_POINT, c.spark as [number, number, number], 2.4, 3, 3);
    // Smoke over the lava all the time.
    list.push({
      count: 30,
      fill: (i, out) => {
        const phase = (t / 3000 + i / 30) % 1;
        out.p = [153 + r(i, 4, seed) * 2, 12 + phase * 2.6, -10 + r(i, 5, seed) * 2];
        out.c = c.smoke as [number, number, number];
        return true;
      },
    });
    if (state.dissolve) {
      const { at: spot, f } = state.dissolve;
      list.push({
        count: 60,
        fill: (i, out) => {
          const a = r(i, 6, seed) * Math.PI * 2 + f * 9;
          const rad = 0.3 + f * 0.9 * r(i, 7, seed);
          out.p = [
            spot[0] + Math.cos(a) * rad,
            spot[1] + r(i, 8, seed) * 1.8 + f * 1.2,
            spot[2] + Math.sin(a) * rad,
          ];
          out.c = c.swirl as [number, number, number];
          return true;
        },
      });
    }
    for (const pulse of state.pulses) {
      const head = pointOnPath(pulse.path, pulse.f);
      list.push({
        count: 12,
        fill: (i, out) => {
          const back = pointOnPath(pulse.path, Math.max(0, pulse.f - i * 0.006));
          out.p = i === 0 ? head : back;
          out.c = c.pulse as [number, number, number];
          return true;
        },
      });
    }
    if (state.cage && !state.cage.collapse) {
      const spot = state.cage.at;
      list.push({
        count: 30,
        fill: (i, out) => {
          const side = Math.floor(r(i, 10, seed) * 4);
          const u = r(i, 11, seed) * 3 - 1.5;
          const y = ((t / 2000 + r(i, 12, seed)) % 1) * 3;
          const dx = side === 0 ? -1.5 : side === 1 ? 1.5 : u;
          const dz = side === 2 ? -1.5 : side === 3 ? 1.5 : u;
          out.p = [spot[0] + dx, spot[1] + y, spot[2] + dz];
          out.c = c.cage as [number, number, number];
          return true;
        },
      });
    }
    return list;
  }

  update(
    state: SceneState,
    t: number,
    voice: { speaker: Vec3; f: number; ms: number } | null,
    showVoice: boolean,
    still: boolean,
  ): void {
    let n = 0;
    const out = { p: [0, 0, 0] as Vec3, c: [1, 1, 1] as [number, number, number] };
    for (const emitter of this.emitters(state, t)) {
      for (let i = 0; i < emitter.count && n < this.limit; i += 1) {
        if (!emitter.fill(i, out)) continue;
        this.positions.set(out.p, n * 3);
        this.colors.set(out.c, n * 3);
        n += 1;
      }
    }
    this.geometry.setDrawRange(0, n);
    this.geometry.getAttribute('position').needsUpdate = true;
    this.geometry.getAttribute('color').needsUpdate = true;

    const cage = state.cage;
    this.cage.visible = Boolean(cage);
    this.cageRing.visible = Boolean(cage);
    if (cage) {
      const s = cage.collapse ? Math.max(0.05, cage.f) : 1;
      this.cage.position.set(cage.at[0], cage.at[1] + 1.5 * s, cage.at[2]);
      this.cage.scale.set(1, s, 1);
      this.cageMaterial.uniforms.uF = { value: cage.f };
      this.cageMaterial.uniforms.uTime = { value: still ? 0 : t / 1000 };
      this.cageMaterial.uniforms.uScan = { value: still ? 0 : 1 };
      this.cageRing.position.set(cage.at[0], cage.at[1] + 0.02, cage.at[2]);
      const pulse = still ? 1 : 0.6 + 0.4 * Math.sin(((t / 1000) % 1) * Math.PI * 2);
      this.ringMaterial.opacity = 0.7 * pulse * cage.f;
      this.cageRing.scale.setScalar(still ? 1 : 1 + 0.15 * (1 - pulse));
    }

    for (let k = 0; k < this.waves.length; k += 1) {
      const wave = this.waves[k] as Mesh;
      wave.visible = Boolean(voice && showVoice);
      if (!voice || !showVoice) continue;
      const phase = (voice.ms / 1500 + k / 3) % 1;
      const radius = Math.max(0.1, phase * this.data.voiceRange);
      wave.position.set(voice.speaker[0], voice.speaker[1], voice.speaker[2]);
      wave.scale.setScalar(radius);
      (wave.material as MeshBasicMaterial).opacity = (1 - phase) * 0.8;
    }
    this.hearing.visible = Boolean(voice && showVoice);
    if (voice && showVoice) {
      this.hearing.position.set(voice.speaker[0], voice.speaker[1] - 1.5, voice.speaker[2]);
      this.hearing.scale.setScalar(this.data.voiceRange);
    }
  }

  dispose(): void {
    this.geometry.dispose();
    (this.points.material as PointsMaterial).dispose();
    this.cageGeometry.dispose();
    this.ringGeometry.dispose();
    this.waveGeometry.dispose();
    this.cageMaterial.dispose();
    this.ringMaterial.dispose();
    this.waveMaterial.dispose();
    for (const wave of this.waves) (wave.material as MeshBasicMaterial).dispose();
    (this.hearing.material as MeshBasicMaterial).dispose();
  }
}

/** Point at a fraction of a polyline (by length). */
export function pointOnPath(path: readonly Vec3[], f: number): Vec3 {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1] as Vec3;
    const b = path[i] as Vec3;
    total += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  let left = Math.max(0, Math.min(1, f)) * total;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1] as Vec3;
    const b = path[i] as Vec3;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (left <= len || i === path.length - 1) {
      const k = len === 0 ? 0 : Math.min(1, left / len);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
    left -= len;
  }
  return path[path.length - 1] ?? [0, 0, 0];
}
