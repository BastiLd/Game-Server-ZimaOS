// Page textures of the open folder (PLAN 10.6): drawn on demand, kept in an LRU per theme
// and freed with dispose() when they fall out.
import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import type { ThemeName } from '@/config/brand';
import type { ArchiveFile } from '@/data/types';
import { renderBack, renderContents, renderPage, renderStamp } from './render';

export interface PageCacheOptions {
  theme: ThemeName;
  /** Size factor of the drawings (quality level). */
  factor: number;
  /** Pages kept at most. */
  capacity: number;
  anisotropy: number;
}

export class PageCache {
  private readonly pages = new Map<string, CanvasTexture>();
  /** Shared sheets of a theme that never fall out: back side, its mirror image and the stamp. */
  private readonly fixed = new Map<string, Texture>();
  private idle: number | null = null;
  private disposed = false;

  constructor(private options: PageCacheOptions) {}

  get theme(): ThemeName {
    return this.options.theme;
  }

  /** Changes theme or size; everything drawn so far is freed. */
  configure(options: PageCacheOptions): void {
    const same =
      options.theme === this.options.theme &&
      options.factor === this.options.factor &&
      options.capacity === this.options.capacity;
    this.options = options;
    if (!same) this.clear();
  }

  page(file: ArchiveFile, index: number, stamped: boolean): CanvasTexture {
    return this.cached(`${file.id}:${index}:${stamped ? 's' : 'p'}`, (canvas) =>
      renderPage(canvas, {
        theme: this.options.theme,
        factor: this.options.factor,
        file,
        index,
        stamp: stamped,
      }),
    );
  }

  /** The inside of the cover; one at a time, it stays as long as its file is on the desk. */
  contents(file: ArchiveFile): Texture {
    const key = `contents:${file.id}`;
    const known = this.fixed.get(key);
    if (known) return known;
    for (const [other, texture] of this.fixed) {
      if (!other.startsWith('contents:')) continue;
      texture.dispose();
      this.fixed.delete(other);
    }
    const texture = this.make((canvas) =>
      renderContents(canvas, { theme: this.options.theme, factor: this.options.factor, file }),
    );
    this.fixed.set(key, texture);
    return texture;
  }

  /** The back of a sheet as it lies on the left pile. */
  back(): Texture {
    return this.fixedTexture('back', () =>
      this.make((canvas) => renderBack(canvas, this.options.theme, this.options.factor, 88492)),
    );
  }

  /** The same sheet for the back face of a turning page (seen from behind, so mirrored). */
  backMirrored(): Texture {
    return this.fixedTexture('mirror', () => {
      const texture = this.back().clone();
      texture.wrapS = RepeatWrapping;
      texture.repeat.x = -1;
      texture.offset.x = 1;
      texture.needsUpdate = true;
      return texture;
    });
  }

  stamp(): Texture {
    return this.fixedTexture('stamp', () =>
      this.make((canvas) => renderStamp(canvas, this.options.theme, this.options.factor)),
    );
  }

  /** Draws pages ahead while the browser is idle, at most two per turn. */
  warm(file: ArchiveFile, indexes: number[], stamped: (index: number) => boolean): void {
    if (this.idle !== null) window.clearTimeout(this.idle);
    const todo = indexes.filter(
      (index) =>
        index >= 0 &&
        index < file.pages.length &&
        !this.pages.has(`${file.id}:${index}:${stamped(index) ? 's' : 'p'}`),
    );
    if (todo.length === 0) return;
    this.idle = window.setTimeout(() => {
      this.idle = null;
      if (this.disposed) return;
      for (const index of todo.slice(0, 2)) this.page(file, index, stamped(index));
      if (todo.length > 2) this.warm(file, todo.slice(2), stamped);
    }, 60);
  }

  clear(): void {
    if (this.idle !== null) window.clearTimeout(this.idle);
    this.idle = null;
    for (const texture of this.pages.values()) texture.dispose();
    for (const texture of this.fixed.values()) texture.dispose();
    this.pages.clear();
    this.fixed.clear();
  }

  dispose(): void {
    this.disposed = true;
    this.clear();
  }

  private cached(key: string, draw: (canvas: HTMLCanvasElement) => void): CanvasTexture {
    const known = this.pages.get(key);
    if (known) {
      // Move to the young end of the map.
      this.pages.delete(key);
      this.pages.set(key, known);
      return known;
    }
    const texture = this.make(draw);
    this.pages.set(key, texture);
    while (this.pages.size > this.options.capacity) {
      const oldest = this.pages.keys().next();
      if (oldest.done) break;
      this.pages.get(oldest.value)?.dispose();
      this.pages.delete(oldest.value);
    }
    return texture;
  }

  private fixedTexture(key: string, create: () => Texture): Texture {
    let texture = this.fixed.get(key);
    if (!texture) {
      texture = create();
      this.fixed.set(key, texture);
    }
    return texture;
  }

  private make(draw: (canvas: HTMLCanvasElement) => void): CanvasTexture {
    const canvas = document.createElement('canvas');
    draw(canvas);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    if (this.options.theme === 'pixel') {
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      texture.generateMipmaps = false;
    } else {
      texture.magFilter = LinearFilter;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.anisotropy = this.options.anisotropy;
    }
    return texture;
  }
}
