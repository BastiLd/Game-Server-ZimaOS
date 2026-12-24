// (Opus 5.6) "Akte exportieren (PDF)": the pages of the reading mode as a text PDF. The words come
// from PageText itself, so the file always says what the window says.
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { ArchiveFile } from '@/data/types';
import { de } from '@/i18n/de';
import { downloadBlob } from '@/lib/download';
import { makePdf, type PdfBlock } from '@/lib/pdf';
import { logAudit } from '@/state/audit';
import { PageText } from './PageText';

const words = (el: Element): string => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const pad = (text: string, width: number): string => text + ' '.repeat(Math.max(0, width - text.length));

/** The visible structure of one page as lines of text. */
function blocksOf(root: Element): PdfBlock[] {
  const out: PdfBlock[] = [];
  const text = (value: string): void => {
    if (value) out.push({ kind: 'text', text: value });
  };
  const visit = (el: Element): void => {
    switch (el.tagName) {
      case 'H3':
        out.push({ kind: 'title', text: words(el) }, { kind: 'rule' });
        return;
      case 'H4':
        out.push({ kind: 'heading', text: words(el) });
        return;
      case 'DL':
        for (const row of el.children) {
          const [label, value] = [...row.children].map(words);
          text(`${pad(`${label ?? ''}:`, 22)}${value ?? ''}`);
        }
        text(' ');
        return;
      case 'TABLE': {
        const rows = [...el.querySelectorAll('tr')].map((row) => [...row.children].map(words));
        const widths = rows.reduce<number[]>(
          (max, row) => row.map((cell, i) => Math.max(max[i] ?? 0, cell.length)),
          [],
        );
        rows.forEach((row, i) => {
          text(
            row
              .map((cell, n) => pad(cell, (widths[n] ?? 0) + 2))
              .join('')
              .trimEnd(),
          );
          if (i === 0)
            text(
              widths
                .map((width) => pad('-'.repeat(width), width + 2))
                .join('')
                .trimEnd(),
            );
        });
        text(' ');
        return;
      }
      case 'UL':
      case 'OL':
        for (const item of el.children)
          text(
            `- ${[...item.childNodes]
              .map((n) => (n.textContent ?? '').trim())
              .filter(Boolean)
              .join('  ')}`,
          );
        text(' ');
        return;
      case 'P':
        text(words(el));
        text(' ');
        return;
      case 'SPAN':
        return;
      default:
        for (const child of el.children) visit(child);
    }
  };
  visit(root);
  return out;
}

export function exportFile(file: ArchiveFile): void {
  const host = document.createElement('div');
  const root = createRoot(host);
  const blocks: PdfBlock[] = [];
  file.pages.forEach((_, index) => {
    flushSync(() => root.render(<PageText file={file} index={index} />));
    if (index > 0) blocks.push({ kind: 'newPage' });
    blocks.push(...blocksOf(host));
  });
  root.unmount();
  const pdf = makePdf(`${file.id} ${file.title}`, blocks, (page) =>
    de.archive.menu.exportFooter(file.id, page),
  );
  downloadBlob(`${file.id}.pdf`, pdf);
  logAudit(de.audit.archiveExported, file.id);
}
