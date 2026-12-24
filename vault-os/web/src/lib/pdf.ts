// (Opus 5.6) A small PDF writer for text: A4, Courier (one of the fonts every reader has),
// lines broken at the page width. Enough for files of the archive, without a library.

export interface PdfBlock {
  kind: 'title' | 'heading' | 'text' | 'rule' | 'newPage';
  text?: string;
}

const PAGE = { w: 595, h: 842, margin: 56 } as const;
const SIZE = { title: 16, heading: 12, text: 9.5 } as const;
const LEAD = 1.35;
/** Width of a Courier character, in parts of the font size. */
const ADVANCE = 0.6;

/** Signs of Windows-1252 above ASCII that differ from Latin-1. */
const CP1252: Readonly<Record<string, number>> = {
  '€': 0x80,
  '‚': 0x82,
  '„': 0x84,
  '…': 0x85,
  '‰': 0x89,
  '‹': 0x8b,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '™': 0x99,
  '›': 0x9b,
};
const PLAIN: Readonly<Record<string, string>> = {
  '→': '->',
  '←': '<-',
  '−': '-',
  '≥': '>=',
  '≤': '<=',
  '\u202f': ' ',
  '\u2009': ' ',
};

/** Text as a PDF string in Windows-1252; signs the font lacks become "?". */
function encode(text: string): string {
  let out = '';
  for (const char of text.replace(/[→←−≥≤\u202f\u2009]/g, (c) => PLAIN[c] ?? c)) {
    const code = CP1252[char] ?? char.codePointAt(0) ?? 63;
    if (code > 255 || (code > 126 && code < 160 && CP1252[char] === undefined)) out += '?';
    else if (code < 32 || code > 126) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += char === '(' || char === ')' || char === '\\' ? `\\${char}` : char;
  }
  return out;
}

/** Breaks a line at spaces; following lines keep the indent. */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const indent = /^ */.exec(line)?.[0] ?? '';
    let rest = line;
    while (rest.length > width) {
      const at = rest.lastIndexOf(' ', width);
      const cut = at > indent.length ? at : width;
      out.push(rest.slice(0, cut).trimEnd());
      rest = indent + rest.slice(cut).trimStart();
    }
    out.push(rest);
  }
  return out;
}

export function makePdf(title: string, blocks: readonly PdfBlock[], footer: (page: number) => string): Blob {
  const usable = PAGE.w - 2 * PAGE.margin;
  const pages: string[] = [];
  let content = '';
  let y = 0;
  const open = (): void => {
    content = '';
    y = PAGE.h - PAGE.margin;
  };
  const text = (font: string, size: number, x: number, at: number, value: string): string =>
    `BT /${font} ${size} Tf ${x} ${at.toFixed(1)} Td (${encode(value)}) Tj ET\n`;
  const close = (): void => {
    content += text('F1', 8, PAGE.margin, PAGE.margin - 26, footer(pages.length + 1));
    pages.push(content);
  };
  open();
  for (const block of blocks) {
    if (block.kind === 'newPage') {
      close();
      open();
      continue;
    }
    if (block.kind === 'rule') {
      y -= 4;
      content += `0.6 w ${PAGE.margin} ${y.toFixed(1)} m ${PAGE.w - PAGE.margin} ${y.toFixed(1)} l S\n`;
      y -= 6;
      continue;
    }
    const size = SIZE[block.kind];
    if (block.kind === 'heading') y -= 8;
    for (const line of wrap(block.text ?? '', Math.floor(usable / (size * ADVANCE)))) {
      if (y - size * LEAD < PAGE.margin) {
        close();
        open();
      }
      y -= size * LEAD;
      if (line) content += text(block.kind === 'text' ? 'F1' : 'F2', size, PAGE.margin, y, line);
    }
  }
  close();

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title (${encode(title)}) >>`,
  ];
  pages.forEach((stream, i) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Contents ${7 + i * 2} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    );
  });
  // Everything above is ASCII, so the length of the text is the number of bytes.
  let file = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('');
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([file], { type: 'application/pdf' });
}
