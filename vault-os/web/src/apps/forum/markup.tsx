import { Fragment, type ReactNode } from 'react';
import s from './forum.module.css';

/** Wraps every occurrence of `needle` in a mark element. */
export function Marked({ text, needle }: { text: string; needle?: string }) {
  const query = needle?.trim();
  if (!query) return <>{text}</>;
  const lower = text.toLowerCase();
  const find = query.toLowerCase();
  const parts: ReactNode[] = [];
  let from = 0;
  for (let at = lower.indexOf(find); at !== -1; at = lower.indexOf(find, from)) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <mark key={at} className={s.mark}>
        {text.slice(at, at + find.length)}
      </mark>,
    );
    from = at + find.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}

const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;

function inline(text: string, needle?: string): ReactNode {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      return (
        <strong key={i}>
          <Marked text={part.slice(2, -2)} needle={needle} />
        </strong>
      );
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2)
      return (
        <em key={i}>
          <Marked text={part.slice(1, -1)} needle={needle} />
        </em>
      );
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2)
      return (
        <code key={i} className={s.code}>
          {part.slice(1, -1)}
        </code>
      );
    return <Marked key={i} text={part} needle={needle} />;
  });
}

/** A post with the small markup of the editor: paragraphs, quotes, lists, bold, italic, code. */
export function PostText({ text, needle }: { text: string; needle?: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (line.trim() === '') {
      i += 1;
      continue;
    }
    const kind = line.startsWith('> ') ? 'quote' : line.startsWith('- ') ? 'list' : 'text';
    const group: string[] = [];
    while (i < lines.length) {
      const next = lines[i] ?? '';
      const nextKind = next.startsWith('> ') ? 'quote' : next.startsWith('- ') ? 'list' : 'text';
      if (next.trim() === '' || nextKind !== kind) break;
      group.push(kind === 'text' ? next : next.slice(2));
      i += 1;
    }
    const key = blocks.length;
    if (kind === 'quote')
      blocks.push(
        <blockquote key={key} className={s.quote}>
          {group.map((entry, n) => (
            <Fragment key={n}>
              {n ? <br /> : null}
              {inline(entry, needle)}
            </Fragment>
          ))}
        </blockquote>,
      );
    else if (kind === 'list')
      blocks.push(
        <ul key={key} className={s.list}>
          {group.map((entry, n) => (
            <li key={n}>{inline(entry, needle)}</li>
          ))}
        </ul>,
      );
    else
      blocks.push(
        <p key={key}>
          {group.map((entry, n) => (
            <Fragment key={n}>
              {n ? <br /> : null}
              {inline(entry, needle)}
            </Fragment>
          ))}
        </p>,
      );
  }
  return <div className={s.postText}>{blocks}</div>;
}

/** The plain words of a post, without markup (for search results). */
export const plainText = (text: string): string =>
  text
    .replace(/^(> |- )/gm, '')
    .replace(/\*\*|\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** The parts of a placeholder picture. The same seed always gives the same picture. */
function scene(seed: number) {
  let state = (seed * 2654435761) >>> 0;
  const int = (min: number, max: number): number => {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    return min + (state % (max - min + 1));
  };
  const horizon = int(38, 52);
  return {
    horizon,
    pier: int(30, 90),
    pierLength: int(22, 40),
    boats: Array.from({ length: int(1, 3) }, () => ({ x: int(14, 140), y: int(horizon + 14, 88) })),
    huts: Array.from({ length: int(2, 4) }, () => ({ x: int(6, 138), w: int(12, 20), h: int(9, 16) })),
    sun: { x: int(20, 140), y: int(10, 22) },
  };
}

/** An own drawing in place of a screenshot: water, a pier, boats and huts from a seed. */
export function Picture({ seed, label }: { seed: number; label: string }) {
  const { horizon, pier, pierLength, boats, huts, sun } = scene(seed);
  return (
    <svg
      className={s.picture}
      viewBox="0 0 160 100"
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width="160" height={horizon} fill="var(--chart-bg)" />
      <rect x={sun.x - 5} y={sun.y - 5} width="10" height="10" fill="var(--gold)" />
      <rect y={horizon - 8} width="160" height="8" fill="var(--chart-2)" opacity="0.55" />
      {huts.map((hut, i) => (
        <g key={i}>
          <rect x={hut.x} y={horizon - hut.h} width={hut.w} height={hut.h} fill="var(--map-build)" />
          <rect
            x={hut.x - 1}
            y={horizon - hut.h - 3}
            width={hut.w + 2}
            height="3"
            fill="var(--chart-limit)"
          />
        </g>
      ))}
      <rect y={horizon} width="160" height={100 - horizon} fill="var(--chart-1)" opacity="0.5" />
      <rect x={pier} y={horizon} width="8" height={pierLength} fill="var(--chart-4)" />
      {boats.map((boat, i) => (
        <g key={i}>
          <rect x={boat.x} y={boat.y} width="16" height="4" fill="var(--c-text)" />
          <rect x={boat.x + 7} y={boat.y - 10} width="2" height="10" fill="var(--c-text)" />
          <rect
            x={boat.x + 9}
            y={boat.y - 9}
            width="6"
            height="6"
            fill="var(--chart-bg)"
            stroke="var(--c-text)"
            strokeWidth="1"
          />
        </g>
      ))}
      <rect x="0.5" y="0.5" width="159" height="99" fill="none" stroke="var(--c-text)" strokeWidth="1" />
    </svg>
  );
}
