'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ensurePageFonts } from '@/archive3d/pages/fonts';
import { renderBack, renderContents, renderPage } from '@/archive3d/pages/render';
import { pageTitle } from '@/archive3d/pages/words';
import { CASE_IDS, THEMES, type ThemeName } from '@/config/brand';
import { archiveFile } from '@/data/mock/archive';
import type { ArchiveFile } from '@/data/types';
import { de } from '@/i18n/de';
import st from './pages.module.css';

const t = de.archive.guide;

interface Sample {
  key: string;
  file: ArchiveFile;
  /** Page index, or one of the two extra sheets. */
  index: number | 'contents' | 'back';
  stamp?: boolean;
}

function samples(): Sample[] {
  const item = archiveFile(CASE_IDS.item);
  const person = archiveFile(CASE_IDS.person);
  if (!item || !person) return [];
  const list: Sample[] = [0, 1, 2, 3, 4, 5, 6].map((index) => ({
    key: `item-${index}`,
    file: item,
    index,
    stamp: index === 0,
  }));
  list.push({ key: 'person', file: person, index: 1 });
  list.push({ key: 'memo', file: item, index: item.pages.length - 1 });
  list.push({ key: 'contents', file: item, index: 'contents' });
  list.push({ key: 'back', file: item, index: 'back' });
  return list;
}

function label(sample: Sample): string {
  if (sample.index === 'contents') return t.contents;
  if (sample.index === 'back') return t.back;
  const page = sample.file.pages[sample.index];
  return page ? pageTitle(page) : '';
}

function Sheet({ theme, sample, factor }: { theme: ThemeName; sample: Sample; factor: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let alive = true;
    void ensurePageFonts(theme).then(() => {
      const canvas = ref.current;
      if (!alive || !canvas) return;
      if (sample.index === 'contents') renderContents(canvas, { theme, factor, file: sample.file });
      else if (sample.index === 'back') renderBack(canvas, theme, factor, 7);
      else renderPage(canvas, { theme, factor, file: sample.file, index: sample.index, stamp: sample.stamp });
      setDone(true);
    });
    return () => {
      alive = false;
    };
  }, [theme, sample, factor]);
  return (
    <figure className={st.sheet} data-page-ready={done ? 'true' : undefined}>
      <canvas ref={ref} className={theme === 'pixel' ? st.pixel : st.canvas} />
      <figcaption>{label(sample)}</figcaption>
    </figure>
  );
}

export function PagesGuide() {
  const params = useSearchParams();
  const only = params.get('only');
  const factor = Number(params.get('factor') ?? '1') || 1;
  const themes = THEMES.filter((theme) => !only || theme === only);
  const [list] = useState(samples);
  return (
    <main className={st.root}>
      <h1>{t.title}</h1>
      <p>{t.intro}</p>
      {themes.map((theme) => (
        <section key={theme} data-theme-block={theme}>
          <h2>{de.themes[theme]}</h2>
          <div className={st.grid}>
            {list.map((sample) => (
              <Sheet key={sample.key} theme={theme} sample={sample} factor={factor} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
