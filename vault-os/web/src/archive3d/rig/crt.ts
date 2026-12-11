// (Opus 5.5) The CRT monitor on the archive desk (PLAN 10.1, P2). Its beige case is part of
// the merged prop mesh of the office, so it costs no draw call of its own; the screen is one
// plane with a small canvas texture that shows the screensaver of the theme (PLAN 9.23).
import {
  type BufferGeometry,
  CanvasTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import type { ThemeName } from '@/config/brand';
import { drawSaver } from '@/os/saver/draw';
import { DESK } from '../dims';
import { box } from './geo';

/** Middle of the front face; the case stands at the back edge, behind the desk pad. */
export const CRT = {
  x: DESK.x - 0.09,
  z: DESK.z - DESK.d / 2 + 0.19,
  w: 0.3,
  h: 0.24,
  /** Depth of the front part; the tube hump behind it is shallower. */
  d: 0.11,
  foot: 0.03,
} as const;

const SCREEN = { w: 0.22, h: 0.165 } as const;

/** Case, tube hump and foot, painted in old-office beige. */
export function crtCaseGeometry(): BufferGeometry[] {
  const top = DESK.h;
  const beige = '#cfc6ae';
  const dark = '#3a3a36';
  const midY = top + CRT.foot + CRT.h / 2;
  return [
    box([0.16, CRT.foot, 0.14], [CRT.x, top + CRT.foot / 2, CRT.z - 0.1], { color: beige, radius: 0.006 }),
    box([CRT.w, CRT.h, CRT.d], [CRT.x, midY, CRT.z - CRT.d / 2], { color: beige, radius: 0.012 }),
    box([0.22, 0.18, 0.08], [CRT.x, midY + 0.005, CRT.z - CRT.d - 0.04], { color: beige, radius: 0.02 }),
    // Dark bezel around the glass and the power LED.
    box([SCREEN.w + 0.02, SCREEN.h + 0.02, 0.004], [CRT.x, midY + 0.012, CRT.z + 0.001], { color: dark }),
    box([0.008, 0.008, 0.004], [CRT.x + CRT.w / 2 - 0.03, top + CRT.foot + 0.02, CRT.z + 0.002], {
      color: '#3fae5a',
    }),
  ];
}

/** Picture size of the screen; the pixel theme draws coarser so its grid stays visible. */
const pictureSize = (theme: ThemeName): [number, number] => (theme === 'pixel' ? [128, 96] : [256, 192]);

export class CrtRig {
  readonly screen: Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;
  private theme: ThemeName = 'realistic';

  constructor() {
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.material = new MeshBasicMaterial({ map: this.texture, toneMapped: false });
    const geometry = new PlaneGeometry(SCREEN.w, SCREEN.h);
    geometry.translate(CRT.x, DESK.h + CRT.foot + CRT.h / 2 + 0.012, CRT.z + 0.004);
    this.screen = new Mesh(geometry, this.material);
    this.screen.name = 'crt-screen';
  }

  /** Sets the theme and paints the first picture. */
  applyTheme(theme: ThemeName, time: number): void {
    this.theme = theme;
    const [w, h] = pictureSize(theme);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      // A new size needs a new GPU texture; three.js only rebuilds it after a dispose.
      this.texture.dispose();
    }
    const filter = theme === 'pixel' ? NearestFilter : LinearFilter;
    this.texture.magFilter = filter;
    this.texture.minFilter = filter;
    this.texture.generateMipmaps = false;
    this.draw(time);
  }

  /** Paints the screensaver at `time` milliseconds; reduced motion passes STILL_MS. */
  draw(time: number): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    drawSaver(ctx, this.theme, time, this.canvas.width, this.canvas.height);
    // Scan lines of the tube, faint enough to keep the picture readable.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < this.canvas.height; y += 3) ctx.fillRect(0, y, this.canvas.width, 1);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.screen.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
