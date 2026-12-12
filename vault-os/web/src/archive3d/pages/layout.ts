// Shared drawing helpers of the archive pages (PLAN 10.6): paper, text wrapping, tables,
// lines, stamp, header and footer. Every page type uses these, so all types fit together.
import type { PageTokens } from '@/theme/pageTokens';

export type Ctx = CanvasRenderingContext2D;

/** Small deterministic generator for paper grain, jitter and decoration. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
  return hash;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type FontKind = 'title' | 'heading' | 'body' | 'small' | 'label' | 'mono' | 'bold';

export interface TextOptions {
  font?: FontKind;
  color?: string;
  /** Left edge and width of the text block; default is the page column. */
  x?: number;
  width?: number;
  /** Stop after this many lines and end with an ellipsis. */
  maxLines?: number;
  align?: 'left' | 'right' | 'center';
}

/**
 * One page under construction. All coordinates are pixels of the base size in the tokens;
 * the context is already scaled for the quality level.
 */
export class Sheet {
  readonly ctx: Ctx;
  readonly tk: PageTokens;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  bottom: number;
  /** The writing position; every block moves it down. */
  y: number;
  /** (Opus 5.5) Rows or lines that found no room and wait in the reading mode. */
  omitted = 0;
  private readonly rand: () => number;

  constructor(ctx: Ctx, tk: PageTokens, seed: number) {
    this.ctx = ctx;
    this.tk = tk;
    this.left = tk.margin;
    this.right = tk.width - tk.margin * 0.78;
    this.top = tk.margin * 0.8;
    this.bottom = tk.height - tk.margin;
    this.y = this.top;
    this.rand = seeded(seed);
  }

  get width(): number {
    return this.right - this.left;
  }
  get pixel(): boolean {
    return this.tk.palette !== null;
  }
  /** Space left above the footer. */
  get room(): number {
    return this.bottom - this.y;
  }
  random(): number {
    return this.rand();
  }

  fontOf(kind: FontKind): { css: string; size: number } {
    const { font, size } = this.tk;
    switch (kind) {
      case 'title':
        return { css: `${size.title}px ${font.title}`, size: size.title };
      case 'heading':
        return { css: `${size.heading}px ${font.title}`, size: size.heading };
      case 'small':
        return { css: `${size.small}px ${font.body}`, size: size.small };
      case 'label':
        return { css: `${this.pixel ? '' : 'bold '}${size.small}px ${font.label}`, size: size.small };
      case 'mono':
        return { css: `${size.small}px ${font.mono}`, size: size.small };
      case 'bold':
        return { css: `bold ${size.body}px ${font.body}`, size: size.body };
      default:
        return { css: `${size.body}px ${font.body}`, size: size.body };
    }
  }

  measure(text: string, kind: FontKind = 'body'): number {
    this.ctx.font = this.fontOf(kind).css;
    return this.ctx.measureText(text).width;
  }

  /** Breaks a text into lines that fit the width; long words are split. */
  wrap(text: string, width: number, kind: FontKind = 'body'): string[] {
    this.ctx.font = this.fontOf(kind).css;
    const lines: string[] = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      for (const rawWord of paragraph.split(/\s+/).filter(Boolean)) {
        let word = rawWord;
        while (this.ctx.measureText(word).width > width && word.length > 1) {
          let cut = word.length - 1;
          while (cut > 1 && this.ctx.measureText(word.slice(0, cut)).width > width) cut -= 1;
          if (line) lines.push(line);
          lines.push(word.slice(0, cut));
          line = '';
          word = word.slice(cut);
        }
        const next = line ? `${line} ${word}` : word;
        if (line && this.ctx.measureText(next).width > width) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    return lines;
  }

  /** Draws one line; watercolor ink wobbles word by word. */
  line(text: string, x: number, baseline: number, kind: FontKind = 'body', color?: string): void {
    const { ctx, tk } = this;
    ctx.font = this.fontOf(kind).css;
    ctx.fillStyle = color ?? tk.ink;
    ctx.textBaseline = 'alphabetic';
    const px = this.pixel ? Math.round(x) : x;
    const py = this.pixel ? Math.round(baseline) : baseline;
    if (tk.jitter === 0) {
      ctx.fillText(text, px, py);
      return;
    }
    let cursor = px;
    const space = ctx.measureText(' ').width;
    for (const word of text.split(' ')) {
      ctx.fillText(word, cursor, py + (this.rand() - 0.5) * 2 * tk.jitter * 2.2);
      cursor += ctx.measureText(word).width + space;
    }
  }

  /** A wrapped text block at the writing position. Returns false when the page is full. */
  text(text: string, options: TextOptions = {}): boolean {
    const kind = options.font ?? 'body';
    const x = options.x ?? this.left;
    const width = options.width ?? this.right - x;
    const { size } = this.fontOf(kind);
    const step = Math.round(size * this.tk.leading);
    let lines = this.wrap(text, width, kind);
    const fit = Math.floor(this.room / step);
    const limit = Math.min(options.maxLines ?? Infinity, fit);
    if (limit <= 0) return false;
    const cut = lines.length > limit;
    if (cut) {
      lines = lines.slice(0, limit);
      lines[limit - 1] = `${(lines[limit - 1] ?? '').replace(/.{0,2}$/, '')}…`;
    }
    for (const line of lines) {
      let lx = x;
      if (options.align === 'right') lx = x + width - this.measure(line, kind);
      if (options.align === 'center') lx = x + (width - this.measure(line, kind)) / 2;
      this.line(line, lx, this.y + size, kind, options.color);
      this.y += step;
    }
    return !cut;
  }

  space(factor = 1): void {
    this.y += Math.round(this.tk.size.body * 0.6 * factor);
  }

  /** A straight or, in watercolor, a slightly shaky stroke. */
  stroke(x1: number, y1: number, x2: number, y2: number, color?: string, width?: number): void {
    const { ctx, tk } = this;
    ctx.strokeStyle = color ?? tk.ink;
    ctx.lineWidth = width ?? tk.line;
    ctx.lineCap = this.pixel ? 'butt' : 'round';
    ctx.beginPath();
    if (this.pixel) {
      const off = (ctx.lineWidth % 2) / 2;
      ctx.moveTo(Math.round(x1) + off, Math.round(y1) + off);
      ctx.lineTo(Math.round(x2) + off, Math.round(y2) + off);
    } else if (tk.freehand) {
      const steps = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 46));
      ctx.moveTo(x1, y1);
      for (let i = 1; i <= steps; i += 1) {
        const t = i / steps;
        const wobble = i === steps ? 0 : (this.rand() - 0.5) * 3.2;
        ctx.lineTo(x1 + (x2 - x1) * t + wobble, y1 + (y2 - y1) * t + wobble);
      }
    } else {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }

  rule(color?: string): void {
    this.y += Math.round(this.tk.size.small * 0.3);
    this.stroke(this.left, this.y, this.right, this.y, color);
    this.y += Math.round(this.tk.size.small * 0.45);
  }

  frame(rect: Rect, color?: string, width?: number): void {
    const { x, y, w, h } = rect;
    this.stroke(x, y, x + w, y, color, width);
    this.stroke(x + w, y, x + w, y + h, color, width);
    this.stroke(x + w, y + h, x, y + h, color, width);
    this.stroke(x, y + h, x, y, color, width);
  }

  /** A filled circle or, on pixel pages, a small square. */
  dot(x: number, y: number, radius: number, color: string, hollow = false): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = this.tk.line;
    if (this.pixel) {
      const r = Math.max(1, Math.round(radius));
      if (hollow) ctx.strokeRect(Math.round(x) - r + 0.5, Math.round(y) - r + 0.5, r * 2 - 1, r * 2 - 1);
      else ctx.fillRect(Math.round(x) - r, Math.round(y) - r, r * 2, r * 2);
      return;
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (hollow) ctx.stroke();
    else ctx.fill();
  }

  ring(x: number, y: number, radius: number, color: string, width?: number, dashed = false): void {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = width ?? this.tk.line;
    ctx.setLineDash(dashed ? (this.pixel ? [2, 2] : [10, 8]) : []);
    ctx.beginPath();
    ctx.arc(
      this.pixel ? Math.round(x) + 0.5 : x,
      this.pixel ? Math.round(y) + 0.5 : y,
      radius,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** Heading with a wash (watercolor), an underline (realistic) or a bar (pixel). */
  heading(text: string): void {
    const { ctx, tk } = this;
    const { size } = this.fontOf('heading');
    const lines = this.wrap(text, this.width, 'heading');
    const step = Math.round(size * (this.pixel ? 1.5 : 1.15));
    const height = lines.length * step;
    if (tk.wash) {
      const gradient = ctx.createLinearGradient(this.left, 0, this.right, 0);
      gradient.addColorStop(0, `${tk.wash}66`);
      gradient.addColorStop(0.7, `${tk.wash}22`);
      gradient.addColorStop(1, `${tk.wash}00`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(
        this.left + this.width * 0.42,
        this.y + height * 0.62,
        this.width * 0.5,
        height * 0.62,
        -0.012,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    if (this.pixel) {
      ctx.fillStyle = tk.ink;
      ctx.fillRect(this.left, Math.round(this.y), Math.round(this.width), height + 2);
    }
    for (const line of lines) {
      this.line(
        line,
        this.left + (this.pixel ? 3 : 0),
        this.y + size + (this.pixel ? 2 : 0),
        'heading',
        this.pixel ? tk.paper : tk.ink,
      );
      this.y += step;
    }
    if (this.pixel) this.y += 5;
    else if (!tk.wash) this.rule();
    else this.y += Math.round(size * 0.3);
  }

  /** Label and value pairs in two columns. */
  facts(pairs: Array<[string, string]>, labelWidth?: number): void {
    const widest = Math.max(...pairs.map(([label]) => this.measure(label, 'label')));
    const column = labelWidth ?? Math.min(this.width * 0.42, widest + this.tk.size.small * 0.9);
    const { size } = this.fontOf('body');
    for (const [label, value] of pairs) {
      if (this.room < size * this.tk.leading) return;
      const startY = this.y;
      if (this.pixel) {
        this.line(label, this.left, this.y + size, 'label', this.tk.blue);
        this.y += Math.round(size * this.tk.leading);
        this.text(value, { x: this.left + 6 });
        continue;
      }
      this.line(label, this.left, this.y + size, 'label', this.tk.dim);
      this.text(value, { x: this.left + column, width: this.width - column });
      if (this.y === startY) this.y += Math.round(size * this.tk.leading);
    }
  }

  /**
   * A table. When the columns do not fit (pixel pages), every row becomes a small record.
   * `inline`: (Opus 5.5) a column that a pixel record puts right-aligned on the line of the
   * first column, when both fit, so that a short value costs no line of its own.
   * Returns the number of rows that found no room.
   */
  table(columns: string[], rows: string[][], fractions: number[], reserve = 0, inline?: number): number {
    const { tk } = this;
    const limit = this.bottom - reserve;
    const { size } = this.fontOf('small');
    const step = Math.round(size * tk.leading);
    if (this.pixel) {
      let drawn = 0;
      for (const row of rows) {
        const name = row[0] ?? '';
        const side = inline === undefined ? '' : (row[inline] ?? '');
        const sideFits =
          side !== '' && this.measure(name, 'label') + this.measure(side, 'small') + 8 <= this.width;
        const needed = step * Math.min(row.length - (sideFits ? 1 : 0), 3) + 3;
        if (this.y + needed > limit) break;
        this.line(name, this.left, this.y + size, 'label', tk.blue);
        if (sideFits) this.line(side, this.right - this.measure(side, 'small'), this.y + size, 'small');
        this.y += step;
        for (let c = 1; c < row.length; c += 1) {
          if (sideFits && c === inline) continue;
          const value = row[c] ?? '';
          if (value === '–' || value === '') continue;
          const lines = this.wrap(value, this.width - 6, 'small').slice(0, 2);
          for (const line of lines) {
            if (this.y + step > limit) break;
            this.line(line, this.left + 6, this.y + size, 'small');
            this.y += step;
          }
        }
        this.stroke(this.left, this.y + 1, this.right, this.y + 1, tk.ink, 1);
        this.y += 4;
        drawn += 1;
      }
      return rows.length - drawn;
    }
    const total = fractions.reduce((sum, value) => sum + value, 0);
    const widths = fractions.map((value) => (value / total) * this.width);
    const pad = size * 0.3;
    // No column gets narrower than its longest word; the others give up the difference.
    const needs = widths.map((_, c) => {
      const words = [columns[c] ?? '', ...rows.flatMap((row) => (row[c] ?? '').split(/\s+/))];
      const kinds: FontKind[] = [
        'label',
        ...words.slice(1).map((): FontKind => (c === 0 ? 'mono' : 'small')),
      ];
      return Math.max(...words.map((word, i) => this.measure(word, kinds[i] ?? 'small'))) + pad * 2 + 2;
    });
    const missing = widths.reduce((sum, w, c) => sum + Math.max(0, (needs[c] ?? 0) - w), 0);
    const spare = widths.reduce((sum, w, c) => sum + Math.max(0, w - (needs[c] ?? 0)), 0);
    if (missing > 0 && spare > 0) {
      const give = Math.min(1, missing / spare);
      widths.forEach((w, c) => {
        const need = needs[c] ?? 0;
        widths[c] =
          w < need ? Math.min(need, w + (need - w) * Math.min(1, spare / missing)) : w - (w - need) * give;
      });
    }
    const xs: number[] = [];
    widths.reduce((x, w) => {
      xs.push(x);
      return x + w;
    }, this.left);
    columns.forEach((column, c) =>
      this.line(column, (xs[c] ?? 0) + (c ? pad : 0), this.y + size, 'label', tk.dim),
    );
    this.y += step;
    this.stroke(this.left, this.y, this.right, this.y, tk.ink, tk.line);
    this.y += Math.round(size * 0.3);
    let drawn = 0;
    for (const row of rows) {
      const cells = row.map((cell, c) =>
        this.wrap(cell, (widths[c] ?? 0) - pad * 2, c === 0 ? 'mono' : 'small').slice(0, 3),
      );
      const height = Math.max(...cells.map((lines) => lines.length)) * step;
      if (this.y + height > limit) break;
      cells.forEach((lines, c) =>
        lines.forEach((line, l) =>
          this.line(line, (xs[c] ?? 0) + (c ? pad : 0), this.y + size + l * step, c === 0 ? 'mono' : 'small'),
        ),
      );
      this.y += height;
      this.stroke(
        this.left,
        this.y + size * 0.16,
        this.right,
        this.y + size * 0.16,
        `${tk.dim}88`,
        Math.max(1, tk.line * 0.5),
      );
      this.y += Math.round(size * 0.4);
      drawn += 1;
    }
    return rows.length - drawn;
  }

  /** Reserves a block of the given height and returns its rectangle. */
  block(height: number, gapBefore = 0.6): Rect {
    this.space(gapBefore);
    const rect = { x: this.left, y: this.y, w: this.width, h: Math.min(height, Math.max(0, this.room)) };
    this.y += rect.h;
    return rect;
  }

  /** The rubber stamp: red, tilted, with uneven ink (PLAN 10.5). */
  stamp(text: string, cx: number, cy: number, angle: number): void {
    const { ctx, tk } = this;
    const size = this.pixel ? 8 : tk.size.heading * 1.12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.pixel ? 0 : (angle * Math.PI) / 180);
    ctx.font = `${this.pixel ? '' : 'bold '}${size}px ${this.pixel ? tk.font.title : tk.font.label}`;
    const width = ctx.measureText(text).width;
    const padX = size * 0.55;
    const padY = size * 0.42;
    const box = { x: -width / 2 - padX, y: -size / 2 - padY, w: width + padX * 2, h: size + padY * 2 };
    ctx.strokeStyle = tk.red;
    ctx.fillStyle = tk.red;
    if (this.pixel) {
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(box.x) + 1, Math.round(box.y) + 1, Math.round(box.w), Math.round(box.h));
      ctx.textBaseline = 'middle';
      ctx.fillText(text, Math.round(-width / 2), 1);
      ctx.restore();
      return;
    }
    if (tk.freehand) {
      // A blot of colour with soft edges behind the letters.
      const blot = ctx.createRadialGradient(0, 0, size * 0.4, 0, 0, box.w * 0.62);
      blot.addColorStop(0, `${tk.red}55`);
      blot.addColorStop(1, `${tk.red}00`);
      ctx.fillStyle = blot;
      ctx.beginPath();
      ctx.ellipse(0, 0, box.w * 0.62, box.h * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tk.red;
    }
    ctx.globalAlpha = 0.82;
    ctx.lineWidth = size * 0.11;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.lineWidth = size * 0.04;
    ctx.strokeRect(box.x + size * 0.14, box.y + size * 0.14, box.w - size * 0.28, box.h - size * 0.28);
    ctx.textBaseline = 'middle';
    ctx.fillText(text, -width / 2, size * 0.04);
    // Uneven ink: paper shows through in small specks.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    for (let i = 0; i < 260; i += 1) {
      ctx.globalAlpha = 0.25 + this.rand() * 0.5;
      const r = 1 + this.rand() * 3.2;
      ctx.beginPath();
      ctx.arc(box.x + this.rand() * box.w, box.y + this.rand() * box.h, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A barcode-like strip from the seed (no real symbology). */
  barcode(rect: Rect, seed: number): void {
    const rand = seeded(seed);
    const { ctx, tk } = this;
    ctx.fillStyle = tk.ink;
    let x = rect.x;
    const unit = this.pixel ? 1 : rect.w / 120;
    while (x < rect.x + rect.w - unit * 3) {
      const bar = unit * (1 + Math.floor(rand() * 3));
      ctx.fillRect(
        this.pixel ? Math.round(x) : x,
        rect.y,
        this.pixel ? Math.max(1, Math.round(bar)) : bar,
        rect.h,
      );
      x += bar + unit * (1 + Math.floor(rand() * 3));
    }
  }
}

// ---- paper ----------------------------------------------------------------------------------

const GRAIN = new Map<string, HTMLCanvasElement>();

function grainTile(tk: PageTokens): HTMLCanvasElement {
  const cached = GRAIN.get(tk.theme);
  if (cached) return cached;
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const ctx = tile.getContext('2d');
  if (ctx) {
    const rand = seeded(88492 + tk.theme.length);
    if (tk.freehand) {
      // Watercolor paper: soft grain of light and dark specks.
      for (let i = 0; i < 5200; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(90,70,40,0.045)' : 'rgba(255,255,255,0.10)';
        const r = 0.6 + rand() * 1.8;
        ctx.beginPath();
        ctx.arc(rand() * 256, rand() * 256, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Office paper: fine fibres.
      for (let i = 0; i < 1500; i += 1) {
        ctx.strokeStyle = rand() > 0.45 ? 'rgba(80,60,30,0.05)' : 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 0.6 + rand() * 0.6;
        const x = rand() * 256;
        const y = rand() * 256;
        const a = rand() * Math.PI;
        const l = 3 + rand() * 9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        ctx.stroke();
      }
    }
  }
  GRAIN.set(tk.theme, tile);
  return tile;
}

/**
 * The empty sheet: paper colour, grain, shadow at the fold, punch holes. `side` says where
 * the spine is: sheets on the right have it on the left.
 */
export function drawPaper(ctx: Ctx, tk: PageTokens, seed: number, side: 'left' | 'right' = 'right'): void {
  const { width: W, height: H } = tk;
  const rand = seeded(seed);
  ctx.fillStyle = tk.paper;
  ctx.fillRect(0, 0, W, H);
  const spine = side === 'right' ? 0 : W;
  const dir = side === 'right' ? 1 : -1;
  if (tk.palette) {
    // Dithered shadow at the fold and a hard frame of 2 px.
    ctx.fillStyle = tk.ink;
    for (let y = 0; y < H; y += 1)
      for (let i = 0; i < 4; i += 1)
        if ((y + i) % 2 === 0 && i < 3 - (y % 3 === 0 ? 0 : 1))
          ctx.fillRect(spine + dir * i - (dir < 0 ? 1 : 0), y, 1, 1);
    ctx.strokeStyle = tk.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
    for (const hy of [H * 0.3, H * 0.7]) {
      ctx.fillStyle = tk.ink;
      ctx.fillRect(Math.round(spine + dir * 7) - 2, Math.round(hy) - 2, 4, 4);
    }
    return;
  }
  const pattern = ctx.createPattern(grainTile(tk), 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W, H);
  }
  if (tk.freehand) {
    // Faint washes near the edges.
    for (let i = 0; i < 5; i += 1) {
      const x = rand() * W;
      const y = rand() > 0.5 ? rand() * H * 0.12 : H - rand() * H * 0.12;
      const r = 120 + rand() * 220;
      const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
      wash.addColorStop(
        0,
        ['rgba(127,214,208,0.10)', 'rgba(244,166,192,0.10)', 'rgba(157,140,240,0.09)'][i % 3] as string,
      );
      wash.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    // A seeded decoration in the outer margin, never over the text column.
    const pick = rand();
    if (pick < 0.34) {
      const cx = W - 40 + rand() * 60;
      const cy = H - 60 + rand() * 60;
      ctx.strokeStyle = 'rgba(110,70,30,0.13)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, 96, Math.PI * 0.9, Math.PI * 1.75);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(110,70,30,0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, 102, Math.PI * 0.95, Math.PI * 1.7);
      ctx.stroke();
    } else if (pick < 0.6) {
      // Paper clip at the top edge.
      const x = W - 150 + rand() * 60;
      ctx.strokeStyle = 'rgba(70,74,82,0.75)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, -6);
      ctx.lineTo(x, 58);
      ctx.arc(x + 10, 58, 10, Math.PI, 0, true);
      ctx.lineTo(x + 20, 4);
      ctx.arc(x + 13, 4, 7, 0, Math.PI, true);
      ctx.lineTo(x + 6, 46);
      ctx.stroke();
    }
  }
  // Shadow towards the spine and the punch holes.
  const fold = ctx.createLinearGradient(spine, 0, spine + dir * W * 0.09, 0);
  fold.addColorStop(0, 'rgba(40,30,15,0.26)');
  fold.addColorStop(0.35, 'rgba(40,30,15,0.07)');
  fold.addColorStop(1, 'rgba(40,30,15,0)');
  ctx.fillStyle = fold;
  ctx.fillRect(0, 0, W, H);
  for (const hy of [H * 0.3, H * 0.7]) {
    const hx = spine + dir * 34;
    ctx.fillStyle = 'rgba(30,24,14,0.34)';
    ctx.beginPath();
    ctx.arc(hx + 2, hy + 2, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tk.freehand ? '#cfc4ae' : '#2c2a26';
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Snaps every pixel to the nearest palette colour (pixel pages, PLAN 10.6). */
export function snapToPalette(ctx: Ctx, width: number, height: number, palette: readonly string[]): void {
  const colors = palette.map((hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]);
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    let best = 0;
    let bestDistance = Infinity;
    for (let c = 0; c < colors.length; c += 1) {
      const color = colors[c] as number[];
      const d =
        ((data[i] as number) - (color[0] as number)) ** 2 +
        ((data[i + 1] as number) - (color[1] as number)) ** 2 +
        ((data[i + 2] as number) - (color[2] as number)) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = c;
      }
    }
    const color = colors[best] as number[];
    data[i] = color[0] as number;
    data[i + 1] = color[1] as number;
    data[i + 2] = color[2] as number;
    data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}
