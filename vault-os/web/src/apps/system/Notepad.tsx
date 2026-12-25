'use client';

import { useEffect, useRef } from 'react';
import { play } from '@/audio/engine';
import { LIVE } from '@/config/live';
import { fmtClockShort, fmtDate } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { mockNow } from '@/os/clock';
import { downloadText } from '@/lib/download';
import { ask } from '@/os/dialogs';
import { useSystemStore, type NotepadFormat } from '@/state/system';
import { MenuBar } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.notepad;

const FONTS: Record<NotepadFormat['font'], string> = {
  system: 'var(--font-ui)',
  mono: 'var(--font-mono)',
  serif: 'Georgia, "Times New Roman", serif',
};
const SIZES = [12, 14, 18, 24] as const;

/** Saves in this browser; where that is blocked the text is handed over as a file. */
function save(): void {
  const store = useSystemStore.getState();
  if (!store.saveNotepad()) downloadText(t.fileName, store.notepad);
}

/** NOTIZBLOCK (PLAN 9.23, Opus 5.5). (Opus 5.6) Saving, opening, downloading and the font work. */
export default function Notepad(_props: AppWindowProps) {
  const frame = useFrame();
  const text = useSystemStore((state) => state.notepad);
  const saved = useSystemStore((state) => state.notepadSaved);
  const format = useSystemStore((state) => state.notepadFormat);
  const setFormat = useSystemStore((state) => state.setNotepadFormat);
  const area = useRef<HTMLTextAreaElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dirty = text !== (saved ?? (LIVE ? '' : t.start));

  /** Replaces the text; asks first when it was not saved. */
  const replace = async (next: string) => {
    if (dirty && text.trim() && (await ask(t.discardAsk, { title: t.discardTitle })) !== 'yes') return;
    useSystemStore.getState().setNotepad(next);
  };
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
      save();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frame.active]);

  return (
    <AppFrame
      title={t.title(saved === null ? t.untitled : t.fileName, frame.app.title)}
      scroll={false}
      menuBar={
        <MenuBar
          menus={[
            {
              id: 'file',
              label: t.file,
              items: [
                { id: 'new', label: t.newDoc, onSelect: () => void replace('') },
                { id: 'open', label: t.openFile, onSelect: () => input.current?.click() },
                { id: 'save', label: t.save, shortcut: 'Strg+S', onSelect: save },
                { id: 'download', label: t.saveFile, onSelect: () => downloadText(t.fileName, text) },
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
                {
                  id: 'wrap',
                  label: t.wrap,
                  checked: format.wrap,
                  onSelect: () => setFormat({ wrap: !format.wrap }),
                },
                {
                  id: 'font',
                  label: t.font,
                  children: (['system', 'mono', 'serif'] as const).map((font) => ({
                    id: font,
                    label: t.fonts[font],
                    checked: format.font === font,
                    onSelect: () => setFormat({ font }),
                  })),
                },
                {
                  id: 'size',
                  label: t.size,
                  children: SIZES.map((size) => ({
                    id: String(size),
                    label: t.sizes[size],
                    checked: format.size === size,
                    onSelect: () => setFormat({ size }),
                  })),
                },
              ],
            },
          ]}
        />
      }
      status={[t.chars(text.length), dirty ? t.unsaved : t.saved]}
    >
      <div className={s.notepadWrap}>
        <textarea
          ref={area}
          className={s.notepad}
          value={text}
          wrap={format.wrap ? 'soft' : 'off'}
          style={{
            fontFamily: FONTS[format.font],
            fontSize: `calc(var(--fs-mono) * ${format.size / 14})`,
          }}
          spellCheck={false}
          aria-label={t.textAria}
          onChange={(event) => {
            play('type');
            useSystemStore.getState().setNotepad(event.target.value);
          }}
          data-notepad="true"
        />
        <input
          ref={input}
          type="file"
          accept=".txt,.md,.log,.json,.yml,.yaml,.properties,text/*"
          hidden
          aria-label={t.openAria}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void file.text().then(replace);
          }}
          data-notepad-open="true"
        />
      </div>
    </AppFrame>
  );
}
