// Tokens of the printed pages in the archive (PLAN 10.6). The drawing code is the same for
// all themes; only these values change: paper, ink, accents, fonts and line style.
import type { ThemeName } from '@/config/brand';
import type { ActorTone } from '@/data/types';

export interface PageTokens {
  theme: ThemeName;
  /** Size of the drawing in pixels at quality "Mittel". */
  width: number;
  height: number;
  /** Realistic and watercolor pages grow with the quality level, pixel pages never do. */
  scalable: boolean;
  paper: string;
  /** A slightly darker paper tone for boxes and the inside of the cover. */
  paperShade: string;
  ink: string;
  dim: string;
  red: string;
  blue: string;
  green: string;
  /** Wash behind headings (watercolor) or null. */
  wash: string | null;
  tones: Record<ActorTone, string>;
  font: { title: string; body: string; label: string; mono: string };
  size: { title: number; heading: number; body: number; small: number };
  margin: number;
  /** Line height as a factor of the font size. */
  leading: number;
  line: number;
  /** Vertical jitter of words in pixels (ink on rough paper). */
  jitter: number;
  freehand: boolean;
  /** The four colours every pixel is snapped to, or null. */
  palette: readonly string[] | null;
}

const SANS = "'Trebuchet MS', 'Segoe UI', Arial, sans-serif";

export const PAGE_TOKENS: Record<ThemeName, PageTokens> = {
  realistic: {
    theme: 'realistic',
    width: 1024,
    height: 1448,
    scalable: true,
    paper: '#f3efe4',
    paperShade: '#e6e0cf',
    ink: '#1c1a16',
    dim: '#4f4a40',
    red: '#a3221c',
    blue: '#1f3f8a',
    green: '#1d6b3a',
    wash: null,
    tones: {
      owner: '#1f3f8a',
      suspect: '#a3221c',
      accomplice: '#8a5a00',
      listener: '#5b2a86',
      admin: '#1d6b3a',
      system: '#4f4a40',
      other: '#2f4f4f',
    },
    font: {
      title: "'Special Elite', 'Courier Prime', monospace",
      body: "'Special Elite', 'Courier Prime', monospace",
      label: SANS,
      mono: "'Courier Prime', monospace",
    },
    size: { title: 66, heading: 40, body: 28, small: 26 },
    margin: 92,
    leading: 1.36,
    line: 2.5,
    jitter: 0,
    freehand: false,
    palette: null,
  },
  watercolor: {
    theme: 'watercolor',
    width: 1024,
    height: 1448,
    scalable: true,
    paper: '#fbf6ea',
    paperShade: '#f1e8d4',
    ink: '#2b2540',
    dim: '#5a4a3a',
    red: '#c8432f',
    blue: '#3d4fa0',
    green: '#1f7a5c',
    wash: '#9d8cf0',
    tones: {
      owner: '#3d4fa0',
      suspect: '#c8432f',
      accomplice: '#a8730a',
      listener: '#7a4fb8',
      admin: '#1f7a5c',
      system: '#5a4a3a',
      other: '#2f6f7a',
    },
    font: {
      title: "'Caveat', 'Patrick Hand', cursive",
      // The sans face only fills in glyphs the hand font lacks (arrows).
      body: `'Patrick Hand', ${SANS}`,
      label: `'Patrick Hand', ${SANS}`,
      mono: "'Courier Prime', monospace",
    },
    size: { title: 84, heading: 50, body: 31, small: 27 },
    margin: 92,
    leading: 1.3,
    line: 3,
    jitter: 0.6,
    freehand: true,
    palette: null,
  },
  pixel: {
    theme: 'pixel',
    width: 256,
    height: 362,
    scalable: false,
    paper: '#c8c8b8',
    paperShade: '#c8c8b8',
    ink: '#101018',
    dim: '#101018',
    red: '#b01818',
    blue: '#2030a0',
    green: '#2030a0',
    wash: null,
    tones: {
      owner: '#2030a0',
      suspect: '#b01818',
      accomplice: '#b01818',
      listener: '#2030a0',
      admin: '#101018',
      system: '#101018',
      other: '#101018',
    },
    font: {
      title: "'Press Start 2P', monospace",
      body: "'Silkscreen', monospace",
      label: "'Silkscreen', monospace",
      mono: "'Silkscreen', monospace",
    },
    size: { title: 8, heading: 8, body: 8, small: 8 },
    margin: 12,
    leading: 1.25,
    line: 1,
    jitter: 0,
    freehand: false,
    palette: ['#c8c8b8', '#101018', '#b01818', '#2030a0'],
  },
};

/** Quality factor of the texture size: Hoch 2, Mittel 1, Niedrig 0.5 (PLAN 10.4). */
export function pageSize(theme: ThemeName, factor: number): { width: number; height: number; scale: number } {
  const tk = PAGE_TOKENS[theme];
  const scale = tk.scalable ? factor : 1;
  return { width: Math.round(tk.width * scale), height: Math.round(tk.height * scale), scale };
}
