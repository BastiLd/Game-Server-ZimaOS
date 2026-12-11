// One texture for everything with a label in the office: folder tabs, divider tabs, the
// label plates of the drawers and the plain colours of the cardboard. The layout of the
// atlas is the same in every theme, so the geometry never changes on a theme switch.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NearestFilter, SRGBColorSpace } from 'three';
import type { ThemeName } from '@/config/brand';
import type { DrawerId } from '@/data/types';
import { PAGE_TOKENS } from '@/theme/pageTokens';

export interface UvRect {
  u0: number;
  u1: number;
  /** v of the bottom and of the top edge. */
  v0: number;
  v1: number;
}

const COLS = 4;
const ROWS = 16;
export const MAX_FOLDER_CELLS = 40;

export type Swatch = DrawerId | 'divider' | 'paper' | 'dark' | 'plate';
const SWATCHES: readonly Swatch[] = [
  '2025',
  '2026',
  'personen',
  'lockdown',
  'divider',
  'paper',
  'dark',
  'plate',
];

interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

const folderCell = (index: number): Cell => ({
  x: (index % COLS) / COLS,
  y: Math.floor(index / COLS) / ROWS,
  w: 1 / COLS,
  h: 1 / ROWS,
});
const dividerCell = (index: number): Cell => ({ x: index * 0.5, y: 10 / ROWS, w: 0.5, h: 1 / ROWS });
const swatchCell = (index: number): Cell => ({ x: index / 8, y: 11 / ROWS, w: 1 / 8, h: 1 / ROWS });
const drawerCell = (index: number): Cell => ({
  x: (index % 2) * 0.5,
  y: (12 + Math.floor(index / 2) * 2) / ROWS,
  w: 0.5,
  h: 2 / ROWS,
});

const toUv = (cell: Cell): UvRect => ({
  u0: cell.x,
  u1: cell.x + cell.w,
  v0: 1 - cell.y - cell.h,
  v1: 1 - cell.y,
});

export const ATLAS = {
  folder: (index: number): UvRect => toUv(folderCell(index)),
  divider: (index: number): UvRect => toUv(dividerCell(index)),
  drawer: (index: number): UvRect => toUv(drawerCell(index)),
  /** The middle of a colour swatch. */
  swatch: (name: Swatch): [number, number] => {
    const cell = swatchCell(SWATCHES.indexOf(name));
    return [cell.x + cell.w / 2, 1 - cell.y - cell.h / 2];
  },
};

const COLORS: Record<ThemeName, Record<Swatch, string>> = {
  realistic: {
    '2025': '#b9ae98',
    '2026': '#d9b36c',
    personen: '#3f5f9a',
    lockdown: '#a8352b',
    divider: '#cfc7b4',
    paper: '#f3efe4',
    dark: '#2a2d33',
    plate: '#e9e6dc',
  },
  watercolor: {
    '2025': '#e6dcc4',
    '2026': '#F7DE87',
    personen: '#9D8CF0',
    lockdown: '#E5604D',
    divider: '#7FD6D0',
    paper: '#fbf6ea',
    dark: '#2B2540',
    plate: '#fbf6ea',
  },
  pixel: {
    '2025': '#AAAAAA',
    '2026': '#FFFF55',
    personen: '#5555FF',
    lockdown: '#FF5555',
    divider: '#55FFFF',
    paper: '#FFFFFF',
    dark: '#000000',
    plate: '#FFFFFF',
  },
};

export const folderColor = (theme: ThemeName, drawer: DrawerId): string => COLORS[theme][drawer];

export interface AtlasContent {
  /** All folders in the order of their cell numbers. */
  folders: { id: string; title: string }[];
  dividers: string[];
  /** Texts of the four drawer plates. */
  drawers: string[];
}

/** Tab width to height is 0.07 : 0.022, a cell is 4 : 1, so text is drawn narrower. */
const TAB_SQUEEZE = (0.07 / 0.022 / 4) * 1;

export function paintAtlas(theme: ThemeName, content: AtlasContent, anisotropy: number): CanvasTexture {
  const pixel = theme === 'pixel';
  const size = pixel ? 512 : 1024;
  const tk = PAGE_TOKENS[theme];
  const colors = COLORS[theme];
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = colors.paper;
    ctx.fillRect(0, 0, size, size);
    ctx.textBaseline = 'middle';
    const px = (cell: Cell) => ({
      x: Math.round(cell.x * size),
      y: Math.round(cell.y * size),
      w: Math.round(cell.w * size),
      h: Math.round(cell.h * size),
    });
    const fit = (text: string, width: number): string => {
      if (ctx.measureText(text).width <= width) return text;
      let cut = text.length;
      while (cut > 1 && ctx.measureText(`${text.slice(0, cut)}…`).width > width) cut -= 1;
      return `${text.slice(0, cut)}…`;
    };
    /** A paper label with a frame; `draw` works in a space where text is not distorted. */
    const label = (cell: Cell, squeeze: number, draw: (w: number, h: number) => void): void => {
      const r = px(cell);
      ctx.fillStyle = colors.plate;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = colors.dark;
      ctx.lineWidth = pixel ? 1 : 3;
      const inset = pixel ? 0.5 : 2.5;
      ctx.strokeRect(r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2);
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.scale(squeeze, 1);
      draw(r.w / squeeze, r.h);
      ctx.restore();
    };
    content.folders.slice(0, MAX_FOLDER_CELLS).forEach((folder, index) => {
      label(folderCell(index), TAB_SQUEEZE, (w, h) => {
        const short = folder.id.replace(/^\d{4}-/, '');
        ctx.fillStyle = colors.dark;
        if (pixel) {
          ctx.font = `8px ${tk.font.body}`;
          ctx.fillText(fit(short, w - 8), 4, h / 2 + 1);
          return;
        }
        ctx.font = `700 ${Math.round(h * 0.42)}px ${tk.font.mono}`;
        ctx.fillText(fit(short, w - 20), 10, h * 0.33);
        ctx.font = `${Math.round(h * 0.3)}px ${tk.font.label}`;
        ctx.fillText(fit(folder.title, w - 20), 10, h * 0.74);
      });
    });
    content.dividers.forEach((text, index) => {
      label(dividerCell(index), (0.12 / 0.022 / 8) * 1, (w, h) => {
        ctx.fillStyle = theme === 'realistic' ? tk.red : colors.dark;
        ctx.font = pixel ? `8px ${tk.font.title}` : `700 ${Math.round(h * 0.56)}px ${tk.font.label}`;
        ctx.textAlign = 'center';
        ctx.fillText(fit(text, w - 12), w / 2, h / 2 + 1);
        ctx.textAlign = 'left';
      });
    });
    content.drawers.forEach((text, index) => {
      label(drawerCell(index), 1, (w, h) => {
        ctx.fillStyle = colors.dark;
        ctx.font = pixel ? `16px ${tk.font.title}` : `700 ${Math.round(h * 0.52)}px ${tk.font.title}`;
        ctx.textAlign = 'center';
        ctx.fillText(fit(text, w - 16), w / 2, h / 2 + (pixel ? 1 : 3));
        ctx.textAlign = 'left';
      });
    });
    SWATCHES.forEach((name, index) => {
      const r = px(swatchCell(index));
      ctx.fillStyle = colors[name];
      ctx.fillRect(r.x, r.y, r.w, r.h);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (pixel) {
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.generateMipmaps = false;
  } else {
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = anisotropy;
  }
  return texture;
}
