'use client';

import { useEffect, useRef, useState } from 'react';
import { play } from '@/audio/engine';
import { fmtClockShort, fmtDate } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { mockNow } from '@/os/clock';
import { notAvailable } from '@/os/dialogs';
import { useSystemStore } from '@/state/system';
import { MenuBar } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.notepad;

/** NOTIZBLOCK (PLAN 9.23): plain text that lasts for the session; saving is not available. (Opus 5.5) */
export default function Notepad(_props: AppWindowProps) {
  const frame = useFrame();
  const text = useSystemStore((state) => state.notepad);
  const [wrap, setWrap] = useState(true);
  const area = useRef<HTMLTextAreaElement>(null);

  const save = () => void notAvailable(t.saveFeature);
  const insert = (value: string) => {
    const el = area.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    useSystemStore.getState().setNotepad(text.slice(0, start) + value + text.slice(end));
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + value.length, start + value.length);
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!frame.active || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      void notAvailable(t.saveFeature);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frame.active]);

  return (
    <AppFrame
      title={t.title(frame.app.title)}
      scroll={false}
      menuBar={
        <MenuBar
          menus={[
            {
              id: 'file',
              label: t.file,
              items: [
                { id: 'new', label: t.newDoc, onSelect: () => useSystemStore.getState().setNotepad('') },
                { id: 'save', label: t.save, shortcut: 'Strg+S', onSelect: save },
                { id: 'sep', separator: true },
                { id: 'close', label: t.close, onSelect: frame.onClose },
              ],
            },
            {
              id: 'edit',
              label: t.edit,
              items: [
                { id: 'all', label: t.selectAll, shortcut: 'Strg+A', onSelect: () => area.current?.select() },
                {
                  id: 'time',
                  label: t.insertTime,
                  onSelect: () => {
                    const now = mockNow().getTime();
                    insert(`${fmtClockShort(now)} ${fmtDate(now)}`);
                  },
                },
              ],
            },
            {
              id: 'format',
              label: t.format,
              items: [
                { id: 'wrap', label: t.wrap, checked: wrap, onSelect: () => setWrap((on) => !on) },
                { id: 'font', label: t.font, onSelect: () => void notAvailable(t.fontFeature) },
              ],
            },
          ]}
        />
      }
      status={[t.chars(text.length)]}
    >
      <div className={s.notepadWrap}>
        <textarea
          ref={area}
          className={s.notepad}
          value={text}
          wrap={wrap ? 'soft' : 'off'}
          spellCheck={false}
          aria-label={t.textAria}
          onChange={(event) => {
            play('type');
            useSystemStore.getState().setNotepad(event.target.value);
          }}
          data-notepad="true"
        />
      </div>
    </AppFrame>
  );
}
