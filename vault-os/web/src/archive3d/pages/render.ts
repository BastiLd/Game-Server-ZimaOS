// Draws the pages of the archive on a canvas (PLAN 10.5 and 10.6): one function per page
// type. The 3D scene uses the canvases as textures, /styleguide/pages shows them as a grid.
import { RADAR_RADIUS, VOICE_RANGE, type ThemeName } from '@/config/brand';
import { fmtCoordsAuto, fmtDecimal } from '@/data/format';
import { fmtClock, fmtDate, fmtDateTime } from '@/data/time';
import type { ArchiveFile, PageSpec, TimelineNode } from '@/data/types';
import { de } from '@/i18n/de';
import { faceGrid } from '@/lib/skin';
import { PAGE_TOKENS, pageSize } from '@/theme/pageTokens';
import { drawPaper, hashText, type Rect, Sheet, snapToPalette } from './layout';
import { chatWords, pageTitle } from './words';

const t = de.archive.pages;

type Data<T extends PageSpec['type']> = Extract<PageSpec, { type: T }>['data'];

export interface PageJob {
  theme: ThemeName;
  /** Texture factor of the quality level: 2, 1 or 0.5. */
  factor: number;
  file: Pick<ArchiveFile, 'id' | 'title' | 'pages'>;
  /** Index of the page in the file. */
  index: number;
  /** The cover stamp is drawn into the page; false while the 3D stamp still flies in. */
  stamp?: boolean;
}

/**
 * (Opus 5.5) Rows each drawn page left to the reading mode, by `theme:file:page number`.
 * The checks read it through the archive controller; it never grows past the pages drawn.
 */
export const pageOmissions = new Map<string, number>();

/** (Opus 5.5) The hint for rows that found no room; it also counts them for the checks. */
function more(sheet: Sheet, count: number): void {
  if (count <= 0) return;
  sheet.omitted += count;
  sheet.text(t.more(count), { font: 'small', color: sheet.tk.dim });
}

function footer(sheet: Sheet, job: PageJob): void {
  const { tk } = sheet;
  const text = t.footer(job.file.id, job.index + 1, job.file.pages.length);
  const y = tk.height - tk.margin * (sheet.pixel ? 0.45 : 0.42);
  if (!sheet.pixel)
    sheet.stroke(sheet.left, y - tk.size.small * 1.1, sheet.right, y - tk.size.small * 1.1, tk.dim, 1.5);
  sheet.line(text, sheet.right - sheet.measure(text, 'mono'), y, 'mono', tk.dim);
}

function runningHead(sheet: Sheet, job: PageJob, kind: string): void {
  const { tk } = sheet;
  if (sheet.pixel) return;
  sheet.line(job.file.id, sheet.left, sheet.y + tk.size.small, 'mono', tk.dim);
  const label = kind.toUpperCase();
  sheet.line(label, sheet.right - sheet.measure(label, 'label'), sheet.y + tk.size.small, 'label', tk.dim);
  sheet.y += Math.round(tk.size.small * 1.9);
}

// ---- 1 cover and memo -----------------------------------------------------------------------

function drawCover(sheet: Sheet, data: Data<'cover'>, job: PageJob): void {
  const { tk } = sheet;
  if (data.variant === 'memo') {
    runningHead(sheet, job, t.typeNames.memo);
    sheet.heading(data.title === job.file.title ? t.memo : data.title);
    sheet.space(0.4);
    for (const paragraph of data.paragraphs) {
      if (!sheet.text(paragraph)) break;
      sheet.space(0.7);
    }
    sheet.space(0.6);
    if (sheet.room > tk.size.body * 4) {
      sheet.text(t.sideFiles, { font: 'label', color: tk.dim });
      if (data.links.length === 0) sheet.text(t.noSideFiles, { font: 'small' });
      for (const link of data.links) {
        if (sheet.room < tk.size.body * 3.6) break;
        sheet.text(link.caseId, { font: 'mono', color: tk.blue });
        sheet.text(link.title, { font: 'small', x: sheet.left + (sheet.pixel ? 6 : 34), maxLines: 2 });
      }
    }
    // Signature line at the bottom.
    const y = sheet.bottom - tk.size.body * (sheet.pixel ? 1.6 : 2.4);
    if (sheet.y < y - tk.size.body) {
      const caption = `${t.signature}, ${data.officer}`;
      const w = Math.max(sheet.width * 0.46, sheet.measure(caption, 'small') + 2);
      sheet.stroke(sheet.right - w, y, sheet.right, y, tk.ink);
      sheet.line(caption, sheet.right - w, y + tk.size.small * 1.2, 'small', tk.dim);
      if (!sheet.pixel) {
        sheet.ctx.save();
        sheet.ctx.font = `${tk.size.heading * 1.25}px 'Reenie Beanie', cursive`;
        sheet.ctx.fillStyle = tk.blue;
        sheet.ctx.fillText(data.officer.replace('_', ' '), sheet.right - w + 18, y - 10);
        sheet.ctx.restore();
      }
    }
    return;
  }
  // Cover sheet.
  sheet.text(t.agency.toUpperCase(), {
    font: 'label',
    color: tk.dim,
    align: 'center',
    x: sheet.left,
    width: sheet.width,
  });
  sheet.rule(tk.ink);
  sheet.space(sheet.pixel ? 1 : 2.6);
  sheet.text(t.fileNo, { font: 'label', color: tk.dim });
  sheet.space(0.2);
  if (sheet.pixel) {
    sheet.text(data.caseId, { font: 'title' });
  } else {
    const size = tk.size.title * 1.18;
    sheet.ctx.font = `${size}px ${tk.font.mono}`;
    sheet.ctx.fillStyle = tk.ink;
    sheet.ctx.fillText(data.caseId, sheet.left, sheet.y + size);
    sheet.y += Math.round(size * 1.25);
  }
  sheet.space(sheet.pixel ? 1 : 1.6);
  sheet.text(t.subject, { font: 'label', color: tk.dim });
  sheet.space(0.2);
  sheet.text(data.title, { font: sheet.pixel ? 'body' : 'heading', maxLines: 4 });
  sheet.space(sheet.pixel ? 1 : 2);
  sheet.rule(tk.dim);
  sheet.space(0.6);
  sheet.facts([
    [t.statusLabel, t.status[data.status]],
    [t.opened, fmtDateTime(data.openedAt)],
    [t.officer, data.officer],
  ]);
  // Barcode strip bottom left and the stamp across the middle right.
  const barcode: Rect = sheet.pixel
    ? { x: sheet.left, y: sheet.bottom - 22, w: 90, h: 14 }
    : { x: sheet.left, y: sheet.bottom - 150, w: 340, h: 84 };
  sheet.barcode(barcode, hashText(data.caseId));
  if (!sheet.pixel)
    sheet.line(
      data.caseId.replace(/-/g, ' '),
      barcode.x,
      barcode.y + barcode.h + tk.size.small * 1.1,
      'mono',
      tk.dim,
    );
  if (job.stamp !== false) drawStampAt(sheet);
}

/** Where the stamp VERTRAULICH sits on a cover, as a fraction of the page. */
export const STAMP_SPOT = { u: 0.66, v: 0.62, angle: -8 } as const;

function drawStampAt(sheet: Sheet): void {
  sheet.stamp(
    t.confidential,
    sheet.tk.width * STAMP_SPOT.u,
    sheet.tk.height * STAMP_SPOT.v,
    STAMP_SPOT.angle,
  );
}

// ---- 2 and 6 timelines ----------------------------------------------------------------------

function timeline(sheet: Sheet, nodes: TimelineNode[], reserve = 0): void {
  const { tk } = sheet;
  const limit = sheet.bottom - reserve;
  const small = tk.size.small;
  const step = Math.round(small * tk.leading);
  const timeWidth = sheet.pixel
    ? 0
    : Math.max(...nodes.map((node) => sheet.measure(node.time, 'mono'))) + small * 0.9;
  const axis = sheet.left + (sheet.pixel ? 4 : timeWidth + small * 0.5);
  const textX = axis + (sheet.pixel ? 8 : small * 1.1);
  const startY = sheet.y;
  let lastY = startY;
  for (const node of nodes) {
    const color = tk.tones[node.tone];
    const detail = sheet.wrap(node.text, sheet.right - textX, 'small').slice(0, sheet.pixel ? 2 : 3);
    const titleLines = sheet.wrap(node.title, sheet.right - textX, 'label').slice(0, 2);
    const lines =
      (sheet.pixel ? 1 : 0) + titleLines.length + detail.length + (node.actor && !sheet.pixel ? 1 : 0);
    const height = lines * step + Math.round(small * 0.7);
    if (sheet.y + height > limit) break;
    const cy = sheet.y + small * 0.72;
    lastY = cy;
    let y = sheet.y;
    if (sheet.pixel) {
      sheet.line(node.time, textX, y + small, 'label', color);
      y += step;
    } else sheet.line(node.time, sheet.left, y + small, 'mono');
    for (const line of titleLines) {
      sheet.line(line, textX, y + small, 'label');
      y += step;
    }
    for (const line of detail) {
      sheet.line(line, textX, y + small, 'small');
      y += step;
    }
    if (node.actor && !sheet.pixel) sheet.line(`${t.actor}: ${node.actor}`, textX, y + small, 'small', color);
    sheet.dot(axis, cy, sheet.pixel ? 2 : small * 0.34, color);
    if (!sheet.pixel) sheet.ring(axis, cy, small * 0.34, tk.ink, 1.5);
    sheet.y += height;
  }
  // The axis behind the nodes.
  sheet.ctx.globalCompositeOperation = 'destination-over';
  sheet.stroke(axis, startY + small * 0.4, axis, lastY, tk.dim, sheet.pixel ? 1 : tk.line);
  sheet.ctx.globalCompositeOperation = 'source-over';
}

function drawDnaTrail(sheet: Sheet, data: Data<'dnaTrail'>, job: PageJob): void {
  const { tk } = sheet;
  runningHead(sheet, job, t.typeNames.dnaTrail);
  sheet.heading(data.dnaId);
  const facts: Array<[string, string]> = [
    [t.item, data.item],
    [t.enchantments, data.enchantments.length ? data.enchantments.join(', ') : t.noEnchantments],
  ];
  if (data.durability) facts.push([t.durability, `${data.durability.current}/${data.durability.max}`]);
  sheet.facts(facts);
  if (data.durability && !sheet.pixel) {
    const bar = sheet.block(18, 0.3);
    sheet.frame({ ...bar, w: bar.w * 0.5 }, tk.ink, 2);
    sheet.ctx.fillStyle = tk.green;
    sheet.ctx.fillRect(
      bar.x + 3,
      bar.y + 3,
      (bar.w * 0.5 - 6) * (data.durability.current / data.durability.max),
      bar.h - 6,
    );
  }
  sheet.space(1);
  timeline(sheet, data.nodes);
}

function drawProtocol(sheet: Sheet, data: Data<'protocol'>, job: PageJob): void {
  const { tk } = sheet;
  runningHead(sheet, job, t.typeNames.protocol);
  sheet.heading(data.heading);
  if (data.duration) sheet.facts([[t.duration, data.duration]]);
  sheet.space(0.6);
  const sketchHeight = data.sketch ? (sheet.pixel ? 86 : 360) : 0;
  const notesHeight = data.notes.length * tk.size.small * tk.leading * (sheet.pixel ? 3 : 2);
  timeline(sheet, data.nodes, sketchHeight + notesHeight);
  if (data.sketch) drawShaft(sheet, sheet.block(sketchHeight));
  sheet.space(0.6);
  for (const note of data.notes) sheet.text(note, { font: 'small', color: tk.dim, maxLines: 3 });
}

/** The shaft of the trap: wire at Y 12, lamp and lever far below, the piston door. */
function drawShaft(sheet: Sheet, rect: Rect): void {
  const { tk } = sheet;
  const p = t.sketchParts;
  sheet.line(t.sketch, rect.x, rect.y + tk.size.small, 'label', tk.dim);
  const top = rect.y + tk.size.small * 1.8;
  const bottom = rect.y + rect.h - tk.size.small * 0.4;
  const tunnelY = top + (bottom - top) * 0.14;
  const nicheY = top + (bottom - top) * 0.86;
  const shaftX = rect.x + rect.w * 0.42;
  const doorX = rect.x + rect.w * 0.16;
  const unit = sheet.pixel ? 5 : 22;
  // Tunnel floor and the niche below.
  sheet.stroke(rect.x, tunnelY + unit, rect.x + rect.w * 0.8, tunnelY + unit, tk.ink);
  sheet.stroke(shaftX - unit * 2.4, nicheY + unit, shaftX + unit * 3, nicheY + unit, tk.ink);
  // The redstone line down the shaft.
  sheet.stroke(shaftX, tunnelY + unit, shaftX, nicheY - unit * 0.4, tk.red, sheet.pixel ? 1 : tk.line * 1.4);
  sheet.dot(shaftX, tunnelY, sheet.pixel ? 2 : unit * 0.3, tk.red);
  sheet.line(p.wire, shaftX + unit * 0.7, tunnelY + (sheet.pixel ? 2 : 6), 'small');
  // Piston door in the tunnel.
  sheet.frame(
    { x: doorX - unit * 0.5, y: tunnelY - unit, w: unit, h: unit * 2 },
    tk.ink,
    sheet.pixel ? 1 : 3,
  );
  sheet.line(p.door, doorX - unit * 0.5, tunnelY - unit * 1.35, 'small');
  // Lamp and lever in the niche.
  sheet.frame(
    { x: shaftX - unit * 0.5, y: nicheY - unit * 0.4, w: unit, h: unit },
    tk.ink,
    sheet.pixel ? 1 : 3,
  );
  sheet.dot(shaftX, nicheY + unit * 0.1, sheet.pixel ? 1 : unit * 0.22, tk.red);
  sheet.line(p.lamp, shaftX + unit * 0.9, nicheY + (sheet.pixel ? 0 : 2), 'small');
  sheet.stroke(shaftX - unit * 1.6, nicheY + unit, shaftX - unit * 1.2, nicheY + unit * 0.2, tk.ink);
  sheet.line(p.lever, rect.x, nicheY + unit * (sheet.pixel ? 2.8 : 2.2), 'small');
}

// ---- 3 coordinates ---------------------------------------------------------------------------

function drawCoords(sheet: Sheet, data: Data<'coords'>, job: PageJob): void {
  const { tk } = sheet;
  runningHead(sheet, job, t.typeNames.coords);
  sheet.heading(data.heading);
  const extras = data.look || data.heights.length > 0;
  const extrasHeight = extras ? (sheet.pixel ? 84 : 330) : 0;
  const noteHeight = data.note ? tk.size.small * tk.leading * 3 : 0;
  const left = sheet.table(data.columns, data.rows, [1.25, 1.35, 1.9, 1.5], extrasHeight + noteHeight);
  more(sheet, left);
  if (data.note) {
    sheet.space(0.4);
    sheet.text(data.note, { font: 'small', maxLines: 2 });
  }
  if (!extras) return;
  const rect = sheet.block(Math.min(extrasHeight, sheet.room - tk.size.small));
  if (rect.h < (sheet.pixel ? 50 : 200)) return;
  if (data.look) {
    // Compass rose with the view direction.
    const r = Math.min(rect.h * 0.36, rect.w * 0.17);
    const cx = rect.x + r + (sheet.pixel ? 6 : 26);
    const cy = rect.y + rect.h * 0.56;
    const besideRose = rect.x + r * 2 + (sheet.pixel ? 12 : 48);
    const lookRoom = rect.x + rect.w * (sheet.pixel ? 0.6 : 0.62) - besideRose - (sheet.pixel ? 8 : 30);
    // The caption moves into the row above the rose when it does not fit beside it.
    const lookFits = sheet.measure(t.look, 'label') <= lookRoom;
    sheet.line(t.look, lookFits ? besideRose : rect.x, rect.y + tk.size.small, 'label', tk.dim);
    sheet.ring(cx, cy, r, tk.ink);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      const inner = i % 2 === 0 ? r * 0.82 : r * 0.9;
      sheet.stroke(
        cx + Math.sin(a) * inner,
        cy - Math.cos(a) * inner,
        cx + Math.sin(a) * r,
        cy - Math.cos(a) * r,
        tk.ink,
        sheet.pixel ? 1 : 2,
      );
    }
    if (lookFits)
      sheet.line(t.north, cx - sheet.measure(t.north, 'label') / 2, cy - r - (sheet.pixel ? 2 : 8), 'label');
    // Yaw 0 looks south, 90 west (the convention of the game); the rose has north on top.
    const angle = ((data.look.yaw + 180) * Math.PI) / 180;
    const ax = cx + Math.sin(angle) * r * 0.78;
    const ay = cy - Math.cos(angle) * r * 0.78;
    sheet.stroke(cx, cy, ax, ay, tk.red, sheet.pixel ? 1 : tk.line * 1.6);
    sheet.dot(ax, ay, sheet.pixel ? 2 : 7, tk.red);
    sheet.dot(cx, cy, sheet.pixel ? 1 : 5, tk.ink);
    const label = t.yawPitch(data.look.yaw, data.look.pitch);
    const labelX = rect.x + r * 2 + (sheet.pixel ? 12 : 48);
    sheet
      .wrap(label, rect.w * (sheet.pixel ? 0.6 : 0.62) - (labelX - rect.x) - (sheet.pixel ? 8 : 30), 'small')
      .slice(0, 3)
      .forEach((line, i) =>
        sheet.line(line, labelX, rect.y + tk.size.small * (2.4 + i * tk.leading), 'small'),
      );
  }
  if (data.heights.length > 0) {
    // Height bar from the lowest to the highest named level.
    const x = rect.x + rect.w * (sheet.pixel ? 0.6 : 0.62);
    const top = rect.y + tk.size.small * 1.9;
    const bottom = rect.y + rect.h - tk.size.small * 0.9;
    sheet.line(t.heights, x - (sheet.pixel ? 4 : 20), rect.y + tk.size.small, 'label', tk.dim);
    const ys = data.heights.map((level) => level.y);
    const min = Math.min(...ys, 0) - 4;
    const max = Math.max(...ys) + 4;
    sheet.stroke(x, top, x, bottom, tk.ink, sheet.pixel ? 1 : 3);
    const used: number[] = [];
    for (const level of [...data.heights].sort((a, b) => b.y - a.y)) {
      let y = bottom - ((level.y - min) / (max - min)) * (bottom - top);
      const gap = tk.size.small * 1.05;
      while (used.some((other) => Math.abs(other - y) < gap)) y += gap * 0.5;
      used.push(y);
      sheet.stroke(
        x - (sheet.pixel ? 2 : 9),
        y,
        x + (sheet.pixel ? 3 : 14),
        y,
        tk.ink,
        sheet.pixel ? 1 : 2.5,
      );
      sheet.line(`${level.label} ${level.y}`, x + (sheet.pixel ? 6 : 24), y + tk.size.small * 0.34, 'small');
    }
  }
}

// ---- 4 scene ---------------------------------------------------------------------------------

function drawScene(sheet: Sheet, data: Data<'scene'>, job: PageJob): void {
  const { tk, ctx } = sheet;
  runningHead(sheet, job, t.typeNames.scene);
  sheet.heading(data.heading);
  sheet.facts([
    [t.world, data.world],
    [t.region, data.region],
    [t.chunk, data.chunk],
    [t.position, fmtCoordsAuto(data.position)],
    [t.daytime, data.daytime],
    [t.weather, data.weather],
    [t.nearby, data.nearby.length ? data.nearby.join(', ') : t.nobody],
  ]);
  const buttonHeight = data.hasReplay ? (sheet.pixel ? 20 : 96) : 0;
  const planHeight = Math.min(sheet.pixel ? 110 : 420, sheet.room - buttonHeight - tk.size.small * 2.4);
  if (planHeight > (sheet.pixel ? 40 : 160)) {
    sheet.space(0.6);
    sheet.line(t.plan, sheet.left, sheet.y + tk.size.small, 'label', tk.dim);
    sheet.y += Math.round(tk.size.small * 1.4);
    const rect: Rect = { x: sheet.left, y: sheet.y, w: sheet.width, h: planHeight - tk.size.small * 1.4 };
    sheet.y += rect.h;
    const { min, max } = data.plan;
    const scale = Math.min(rect.w / (max[0] - min[0]), rect.h / (max[1] - min[1]));
    const ox = rect.x + (rect.w - (max[0] - min[0]) * scale) / 2;
    const oy = rect.y + (rect.h - (max[1] - min[1]) * scale) / 2;
    const px = (x: number): number => ox + (x - min[0]) * scale;
    const pz = (z: number): number => oy + (z - min[1]) * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();
    // Grid every 4 blocks.
    if (!sheet.pixel) {
      for (let x = Math.ceil(min[0] / 4) * 4; x <= max[0]; x += 4)
        sheet.stroke(px(x), rect.y, px(x), rect.y + rect.h, `${tk.dim}33`, 1);
      for (let z = Math.ceil(min[1] / 4) * 4; z <= max[1]; z += 4)
        sheet.stroke(rect.x, pz(z), rect.x + rect.w, pz(z), `${tk.dim}33`, 1);
    }
    for (const box of data.plan.boxes) {
      const r: Rect = {
        x: px(box.min[0]),
        y: pz(box.min[1]),
        w: (box.max[0] - box.min[0]) * scale,
        h: (box.max[1] - box.min[1]) * scale,
      };
      if (!sheet.pixel) {
        ctx.fillStyle = `${tk.blue}1c`;
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }
      sheet.frame(r, tk.ink, sheet.pixel ? 1 : 3);
      // A box too small for its name carries the name above its top edge.
      const inside =
        r.w > sheet.measure(box.label, 'small') + (sheet.pixel ? 4 : 16) && r.h > tk.size.small * 2.6;
      sheet.line(
        box.label,
        r.x + (inside ? (sheet.pixel ? 2 : 8) : 0),
        inside ? r.y + tk.size.small * (sheet.pixel ? 1.1 : 1.15) : r.y - (sheet.pixel ? 2 : 8),
        'small',
        tk.blue,
      );
    }
    data.plan.marks.forEach((mark, i) => {
      const x = px(mark.x + 0.5);
      const y = pz(mark.z + 0.5);
      const color = mark.kind === 'event' ? tk.red : mark.kind === 'player' ? tk.green : tk.ink;
      if (mark.kind === 'event' && !sheet.pixel) {
        sheet.stroke(x - 12, y - 12, x + 12, y + 12, color, 4);
        sheet.stroke(x + 12, y - 12, x - 12, y + 12, color, 4);
      } else sheet.dot(x, y, sheet.pixel ? 2 : 8, color);
      const width = sheet.measure(mark.label, 'small');
      const lx = Math.min(Math.max(rect.x + 2, x + (sheet.pixel ? 4 : 14)), rect.x + rect.w - width - 2);
      const ly =
        y + (i % 2 === 0 ? -1 : 1) * tk.size.small * (sheet.pixel ? 0.9 : 0.7) + tk.size.small * 0.35;
      sheet.line(
        mark.label,
        lx,
        Math.min(Math.max(rect.y + tk.size.small, ly), rect.y + rect.h - 3),
        'small',
        color,
      );
    });
    ctx.restore();
    sheet.frame(rect, tk.ink, sheet.pixel ? 1 : 2.5);
    // North arrow and scale bar.
    const blocks = sheet.pixel ? 4 : 8;
    const barY = rect.y + rect.h + tk.size.small * 0.55;
    sheet.stroke(rect.x, barY, rect.x + blocks * scale, barY, tk.ink, sheet.pixel ? 1 : 4);
    sheet.line(
      t.planScale(blocks),
      rect.x + blocks * scale + (sheet.pixel ? 3 : 12),
      barY + tk.size.small * 0.34,
      'small',
      tk.dim,
    );
    sheet.line(
      `${t.north} ↑`,
      rect.x + rect.w - sheet.measure(`${t.north} ↑`, 'label'),
      barY + tk.size.small * 0.34,
      'label',
    );
    sheet.y = barY + tk.size.small * 0.9;
  }
  if (data.hasReplay) {
    // The printed button; the live button sits in the overlay of the window.
    const label = de.archive.overlay.replay;
    const h = sheet.pixel ? 14 : 62;
    const w = Math.min(sheet.width, sheet.measure(label, 'label') + (sheet.pixel ? 8 : 60));
    const rect: Rect = {
      x: sheet.left + (sheet.width - w) / 2,
      y: sheet.bottom - h - (sheet.pixel ? 2 : 6),
      w,
      h,
    };
    if (rect.y > sheet.y) {
      ctx.fillStyle = sheet.pixel ? tk.ink : `${tk.red}14`;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      sheet.frame(rect, sheet.pixel ? tk.ink : tk.red, sheet.pixel ? 1 : 4);
      sheet.line(
        label,
        rect.x + (rect.w - sheet.measure(label, 'label')) / 2,
        rect.y + h / 2 + tk.size.small * 0.36,
        'label',
        sheet.pixel ? tk.paper : tk.red,
      );
    }
  }
}

// ---- 5 radar ---------------------------------------------------------------------------------

function drawRadar(sheet: Sheet, data: Data<'radar'>, job: PageJob): void {
  const { tk, ctx } = sheet;
  runningHead(sheet, job, t.typeNames.radar);
  sheet.heading(data.heading);
  sheet.text(t.radarAt(fmtClock(data.at, true), fmtCoordsAuto(data.center)), {
    font: 'small',
    color: tk.dim,
  });
  sheet.space(0.5);
  const scopeHeight = sheet.pixel ? 128 : 560;
  if (data.rows.length === 0) sheet.text(t.noWitness, { font: 'small' });
  else {
    const rows = data.rows.map((row) => [
      row.name,
      t.blocks(fmtDecimal(row.distance, 1)),
      row.lineOfSight,
      [row.status, ...row.tags.filter((tag) => !row.status.includes(tag))].join(' · '),
    ]);
    const left = sheet.table([...t.radarColumns], rows, [1.2, 0.9, 0.9, 2.4], scopeHeight, 1);
    more(sheet, left);
  }
  const rect = sheet.block(Math.min(scopeHeight, sheet.room - tk.size.small * 0.5));
  if (rect.h < (sheet.pixel ? 70 : 260)) return;
  const legendHeight = tk.size.small * (sheet.pixel ? 2.6 : 2.9);
  const r = Math.min(rect.w * (sheet.pixel ? 0.3 : 0.36), (rect.h - legendHeight) / 2 - tk.size.small * 0.7);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + r + tk.size.small * 0.9;
  if (!sheet.pixel) {
    ctx.fillStyle = `${tk.ink}0d`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const blocks of [32, 64, 96, RADAR_RADIUS]) {
    const radius = (blocks / RADAR_RADIUS) * r;
    sheet.ring(
      cx,
      cy,
      radius,
      blocks === RADAR_RADIUS ? tk.ink : tk.dim,
      sheet.pixel ? 1 : blocks === RADAR_RADIUS ? 3 : 1.5,
    );
    // Ring labels sit on the south-west diagonal, where the names of the players never go.
    if (!sheet.pixel) {
      const text = String(blocks);
      const d = radius - tk.size.small * 0.55;
      sheet.line(
        text,
        cx - d * Math.SQRT1_2 - sheet.measure(text, 'small') / 2,
        cy + d * Math.SQRT1_2 + tk.size.small * 0.3,
        'small',
        tk.dim,
      );
    }
  }
  sheet.ring(cx, cy, (VOICE_RANGE / RADAR_RADIUS) * r, tk.green, sheet.pixel ? 1 : 3.5, true);
  sheet.stroke(cx - r, cy, cx + r, cy, `${tk.dim}66`, 1);
  sheet.stroke(cx, cy - r, cx, cy + r, `${tk.dim}66`, 1);
  sheet.line(t.north, cx - sheet.measure(t.north, 'label') / 2, cy - r - (sheet.pixel ? 2 : 8), 'label');
  sheet.dot(cx, cy, sheet.pixel ? 2 : 8, tk.red);
  for (const row of data.rows) {
    const a = (row.bearing * Math.PI) / 180;
    const d = (Math.min(row.distance, RADAR_RADIUS) / RADAR_RADIUS) * r;
    const x = cx + Math.sin(a) * d;
    const y = cy - Math.cos(a) * d;
    const color = row.muted ? tk.dim : tk.blue;
    sheet.dot(x, y, sheet.pixel ? 2 : 9, color, row.muted);
    const width = sheet.measure(row.name, 'small');
    const lx =
      x + width + 16 > rect.x + rect.w ? x - width - (sheet.pixel ? 4 : 14) : x + (sheet.pixel ? 4 : 14);
    sheet.line(row.name, lx, y + tk.size.small * 0.34, 'small', color);
  }
  // Legend.
  let ly = cy + r + tk.size.small * 1.5;
  const lx = rect.x;
  sheet.stroke(
    lx,
    ly - tk.size.small * 0.32,
    lx + (sheet.pixel ? 10 : 44),
    ly - tk.size.small * 0.32,
    tk.green,
    sheet.pixel ? 1 : 3.5,
  );
  sheet.line(t.voiceRing(VOICE_RANGE), lx + (sheet.pixel ? 14 : 58), ly, 'small');
  if (data.rows.some((row) => row.muted)) {
    ly += Math.round(tk.size.small * tk.leading);
    sheet.dot(lx + (sheet.pixel ? 3 : 14), ly - tk.size.small * 0.32, sheet.pixel ? 2 : 9, tk.dim, true);
    const lines = sheet.wrap(t.mutedNote, rect.w - (sheet.pixel ? 14 : 58), 'small').slice(0, 2);
    lines.forEach((line, i) =>
      sheet.line(line, lx + (sheet.pixel ? 14 : 58), ly + i * tk.size.small * tk.leading, 'small', tk.dim),
    );
  }
}

// ---- 7 chat ----------------------------------------------------------------------------------

function drawChat(sheet: Sheet, data: Data<'chat'>, job: PageJob): void {
  const { tk } = sheet;
  runningHead(sheet, job, t.typeNames.chat);
  sheet.heading(data.heading);
  sheet.text(t.chatRange(fmtClock(data.from), fmtClock(data.to)), { font: 'small', color: tk.dim });
  sheet.space(0.6);
  const size = tk.size.small;
  const step = Math.round(size * tk.leading);
  let shown = 0;
  for (const line of data.lines) {
    const words = chatWords(line);
    const head = `[${fmtClock(line.at)}] ${words.tag}`;
    const color =
      line.kind === 'voice'
        ? tk.green
        : line.kind === 'system'
          ? tk.dim
          : line.kind === 'staff'
            ? tk.red
            : tk.blue;
    const indent = sheet.pixel ? 6 : size * 1.2;
    const lines = sheet.wrap(words.text, sheet.width - indent, 'mono').slice(0, 4);
    const needed = (1 + lines.length) * step + Math.round(size * 0.25);
    if (sheet.room < needed + step) break;
    sheet.line(head, sheet.left, sheet.y + size, 'mono', color);
    sheet.y += step;
    for (const text of lines) {
      sheet.line(text, sheet.left + indent, sheet.y + size, 'mono');
      sheet.y += step;
    }
    sheet.y += Math.round(size * 0.25);
    shown += 1;
  }
  more(sheet, data.lines.length - shown);
}

// ---- 8 person --------------------------------------------------------------------------------

function drawPerson(sheet: Sheet, data: Data<'person'>, job: PageJob): void {
  const { tk, ctx } = sheet;
  runningHead(sheet, job, t.typeNames.person);
  sheet.heading(data.name);
  // Photo: the bust from the procedural skin.
  const photo: Rect = sheet.pixel
    ? { x: sheet.right - 58, y: sheet.y, w: 58, h: 68 }
    : { x: sheet.right - 250, y: sheet.y, w: 250, h: 300 };
  ctx.fillStyle = tk.paperShade;
  ctx.fillRect(photo.x, photo.y, photo.w, photo.h);
  const cell = Math.floor((photo.w * 0.62) / 8);
  const fx = photo.x + (photo.w - cell * 8) / 2;
  const fy = photo.y + photo.h * 0.1;
  const face = faceGrid(data.skin);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = data.skin.torso;
  ctx.fillRect(
    Math.round(photo.x + photo.w * 0.08),
    Math.round(fy + cell * 8),
    Math.round(photo.w * 0.84),
    Math.round(photo.y + photo.h - fy - cell * 8),
  );
  ctx.fillStyle = data.skin.torsoAccent;
  ctx.fillRect(
    Math.round(photo.x + photo.w * 0.42),
    Math.round(fy + cell * 8),
    Math.round(photo.w * 0.16),
    Math.round(photo.y + photo.h - fy - cell * 8),
  );
  face.forEach((colour, i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(fx + (i % 8) * cell), Math.round(fy + Math.floor(i / 8) * cell), cell, cell);
  });
  sheet.frame(photo, tk.ink, sheet.pixel ? 1 : 3);
  const top = sheet.y;
  const column = photo.x - sheet.left - (sheet.pixel ? 4 : 30);
  const hours = Math.floor(data.playtimeMinutes / 60);
  const pairs: Array<[string, string]> = [
    [t.name, data.name],
    [t.role, data.role],
    [t.firstJoin, fmtDate(data.firstJoinAt)],
    [t.playtime, t.playtimeValue(hours, data.playtimeMinutes % 60)],
    [t.sessions, String(data.sessionCount)],
  ];
  for (const [label, value] of pairs) {
    sheet.line(label, sheet.left, sheet.y + tk.size.small, 'label', sheet.pixel ? tk.blue : tk.dim);
    if (sheet.pixel) {
      sheet.y += Math.round(tk.size.small * tk.leading);
      sheet.text(value, { x: sheet.left + 6, width: column - 6, maxLines: 1 });
    } else sheet.text(value, { x: sheet.left + column * 0.42, width: column * 0.58, maxLines: 2 });
  }
  sheet.y = Math.max(sheet.y, top + photo.h) + Math.round(tk.size.small * 0.6);
  sheet.line(t.uuid, sheet.left, sheet.y + tk.size.small, 'label', sheet.pixel ? tk.blue : tk.dim);
  sheet.y += Math.round(tk.size.small * tk.leading);
  sheet.text(data.uuid, { font: 'mono' });
  const list = (title: string, items: string[], empty: string, mono = false): void => {
    if (sheet.room < tk.size.body * 3) return;
    sheet.space(0.6);
    sheet.text(title, { font: 'label', color: sheet.pixel ? tk.blue : tk.dim });
    if (items.length === 0) sheet.text(empty, { font: 'small' });
    for (const item of items)
      if (!sheet.text(`${sheet.pixel ? '-' : '–'} ${item}`, { font: mono ? 'mono' : 'small', maxLines: 3 }))
        break;
  };
  list(t.warnings, data.warnings, t.noWarnings);
  list(t.notes, data.notes.slice(0, 3), t.noNotes);
  list(
    t.linked,
    data.links.map((link) => `${link.caseId} ${link.title}`),
    t.noLinked,
  );
  const y = sheet.bottom - tk.size.body * (sheet.pixel ? 1.4 : 1.6);
  if (sheet.y < y - tk.size.body && !sheet.pixel) {
    const w = sheet.width * 0.46;
    sheet.stroke(sheet.right - w, y, sheet.right, y, tk.ink);
    sheet.line(t.signature, sheet.right - w, y + tk.size.small * 1.2, 'small', tk.dim);
  }
}

// ---- entry points ----------------------------------------------------------------------------

function begin(
  canvas: HTMLCanvasElement,
  theme: ThemeName,
  factor: number,
): { ctx: CanvasRenderingContext2D; scale: number } | null {
  const { width, height, scale } = pageSize(theme, factor);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: theme === 'pixel' });
  if (!ctx) return null;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return { ctx, scale };
}

function finish(ctx: CanvasRenderingContext2D, theme: ThemeName): void {
  const tk = PAGE_TOKENS[theme];
  if (tk.palette) snapToPalette(ctx, tk.width, tk.height, tk.palette);
}

/** Draws one page of a file: the front of a sheet. */
export function renderPage(canvas: HTMLCanvasElement, job: PageJob): void {
  const spec = job.file.pages[job.index];
  const started = begin(canvas, job.theme, job.factor);
  if (!started || !spec) return;
  const { ctx } = started;
  const tk = PAGE_TOKENS[job.theme];
  const seed = hashText(`${job.file.id}:${job.index}`);
  drawPaper(ctx, tk, seed, 'right');
  const sheet = new Sheet(ctx, tk, seed);
  switch (spec.type) {
    case 'cover':
      drawCover(sheet, spec.data, job);
      break;
    case 'dnaTrail':
      drawDnaTrail(sheet, spec.data, job);
      break;
    case 'coords':
      drawCoords(sheet, spec.data, job);
      break;
    case 'scene':
      drawScene(sheet, spec.data, job);
      break;
    case 'radar':
      drawRadar(sheet, spec.data, job);
      break;
    case 'protocol':
      drawProtocol(sheet, spec.data, job);
      break;
    case 'chat':
      drawChat(sheet, spec.data, job);
      break;
    case 'person':
      drawPerson(sheet, spec.data, job);
      break;
  }
  footer(sheet, job);
  finish(ctx, job.theme);
  pageOmissions.set(`${job.theme}:${job.file.id}:${job.index + 1}`, sheet.omitted);
}

/** The back of a sheet: empty paper with the spine on the right. */
export function renderBack(canvas: HTMLCanvasElement, theme: ThemeName, factor: number, seed: number): void {
  const started = begin(canvas, theme, factor);
  if (!started) return;
  drawPaper(started.ctx, PAGE_TOKENS[theme], seed, 'left');
  finish(started.ctx, theme);
}

/** The inside of the cover with the table of contents (left of the first sheet). */
export function renderContents(canvas: HTMLCanvasElement, job: Omit<PageJob, 'index'>): void {
  const started = begin(canvas, job.theme, job.factor);
  if (!started) return;
  const { ctx } = started;
  const tk = PAGE_TOKENS[job.theme];
  const seed = hashText(`${job.file.id}:contents`);
  drawPaper(ctx, tk, seed, 'left');
  ctx.fillStyle = tk.palette ? tk.paper : `${tk.paperShade}aa`;
  if (!tk.palette) ctx.fillRect(0, 0, tk.width, tk.height);
  const sheet = new Sheet(ctx, tk, seed);
  sheet.text(job.file.id, { font: 'mono', color: tk.dim });
  sheet.heading(t.contents);
  job.file.pages.forEach((page, i) => {
    const label = `${String(i + 1).padStart(2, ' ')}  ${pageTitle(page)}`;
    sheet.text(label, { font: 'small', maxLines: 2 });
    sheet.space(0.2);
  });
  finish(ctx, job.theme);
}

/** The stamp alone on a transparent sheet, for the flying stamp of the 3D scene. */
export function renderStamp(canvas: HTMLCanvasElement, theme: ThemeName, factor: number): void {
  const started = begin(canvas, theme, factor);
  if (!started) return;
  const tk = PAGE_TOKENS[theme];
  started.ctx.clearRect(0, 0, tk.width, tk.height);
  drawStampAt(new Sheet(started.ctx, tk, 88492));
}
