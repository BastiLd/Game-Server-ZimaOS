// Night sky behind the diorama (PLAN 11.3 and 12.5). (Opus 5.5) Realistic: vertical
// gradient #0B1020 to #1B2A55 with 300 stars and a half moon. Watercolor: a paper wash with
// ink sparks and a moon as a spot of colour. Pixel: black with 1 px stars and an 8 × 8 moon.
import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Points,
  PointsMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three';
import type { ThemeName } from '@/config/brand';
import { hash3 } from './generate';

const LOOK: Record<
  ThemeName,
  { top: string; horizon: string; star: string; starSize: number; moon: string }
> = {
  realistic: { top: '#0B1020', horizon: '#1B2A55', star: '#dfe8ff', starSize: 1.6, moon: '#f2ecd8' },
  watercolor: { top: '#d9d3ea', horizon: '#f6f0e4', star: '#2b2540', starSize: 2.2, moon: '#f7de87' },
  pixel: { top: '#000000', horizon: '#000000', star: '#ffffff', starSize: 1, moon: '#ffff55' },
};

function moonTexture(theme: ThemeName, color: string): CanvasTexture {
  const size = theme === 'pixel' ? 8 : 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (theme === 'pixel') {
      // 8 × 8 half moon, own pixel drawing.
      const rows = [
        '..XXXX..',
        '.XXXX...',
        'XXXX....',
        'XXX.....',
        'XXX.....',
        'XXXX....',
        '.XXXX...',
        '..XXXX..',
      ];
      ctx.fillStyle = color;
      rows.forEach((row, y) => [...row].forEach((c, x) => c === 'X' && ctx.fillRect(x, y, 1, 1)));
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(32, 32, 26, 0, Math.PI * 2);
      ctx.fill();
      // Half moon: cut the right half with a softer shadow.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(46, 28, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      if (theme === 'watercolor') {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#f4a6c0';
        ctx.beginPath();
        ctx.arc(26, 38, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (theme === 'pixel') {
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.generateMipmaps = false;
  }
  return texture;
}

export class SkyRig {
  readonly root = new Group();
  private readonly dome: Mesh;
  private readonly stars: Points;
  private readonly moon: Sprite;
  private readonly domeGeometry = new SphereGeometry(320, 24, 16);
  private readonly starGeometry = new BufferGeometry();
  private moonMap: CanvasTexture | null = null;

  constructor(center: [number, number, number], seed: number) {
    const count = this.domeGeometry.getAttribute('position').count;
    this.domeGeometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(count * 3), 3));
    this.dome = new Mesh(
      this.domeGeometry,
      new MeshBasicMaterial({ side: BackSide, vertexColors: true, fog: false, depthWrite: false }),
    );
    const positions: number[] = [];
    for (let i = 0; positions.length < 300 * 3; i += 1) {
      const u = hash3(i, 1, 0, seed);
      const v = hash3(i, 2, 0, seed);
      const theta = u * Math.PI * 2;
      const y = 0.08 + v * 0.92;
      const r = Math.sqrt(1 - y * y);
      positions.push(Math.cos(theta) * r * 300, y * 300, Math.sin(theta) * r * 300);
    }
    this.starGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.stars = new Points(
      this.starGeometry,
      new PointsMaterial({ sizeAttenuation: false, fog: false, depthWrite: false }),
    );
    this.moon = new Sprite(new SpriteMaterial({ fog: false, depthWrite: false }));
    this.moon.position.set(-150, 170, -140);
    this.moon.scale.set(34, 34, 1);
    this.root.add(this.dome, this.stars, this.moon);
    this.root.position.set(...center);
    this.root.renderOrder = -10;
    this.dome.renderOrder = -10;
  }

  applyTheme(theme: ThemeName): void {
    const look = LOOK[theme];
    const top = new Color(look.top);
    const horizon = new Color(look.horizon);
    const position = this.domeGeometry.getAttribute('position');
    const color = this.domeGeometry.getAttribute('color');
    for (let i = 0; i < position.count; i += 1) {
      const f = Math.max(0, Math.min(1, position.getY(i) / 320));
      const c = horizon.clone().lerp(top, Math.sqrt(f));
      color.setXYZ(i, c.r, c.g, c.b);
    }
    color.needsUpdate = true;
    const stars = this.stars.material as PointsMaterial;
    stars.color = new Color(look.star);
    stars.size = look.starSize;
    stars.needsUpdate = true;
    this.moonMap?.dispose();
    this.moonMap = moonTexture(theme, look.moon);
    const moon = this.moon.material;
    moon.map = this.moonMap;
    moon.needsUpdate = true;
  }

  dispose(): void {
    this.domeGeometry.dispose();
    this.starGeometry.dispose();
    (this.dome.material as MeshBasicMaterial).dispose();
    (this.stars.material as PointsMaterial).dispose();
    this.moon.material.dispose();
    this.moonMap?.dispose();
  }
}
