'use client';

import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { play } from '@/audio/engine';
import { useQuery } from '@/data';
import { de } from '@/i18n/de';
import { syntaxOf } from '@/lib/syntax';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { downloadText } from '@/lib/download';
import { ask, secure } from '@/os/dialogs';
import { logAudit } from '@/state/audit';
import { shownPath, useFilesStore } from '@/state/files';
import { MenuBar } from '@/ui';
import type { AppWindowProps } from '../registry';
import { CodeLine } from '../shared/Code';
import shared from '../shared/shared.module.css';
import s from './editor.module.css';

const t = de.panel.editor;

/** "EDITOR – config.yml" (PLAN 9.14): line numbers, syntax colours, position in the status bar. */
export default function Editor({ params }: AppWindowProps) {
  const path = params.path ?? '';
  const names = useFilesStore((state) => state.names);
  const stored = useFilesStore((state) => state.texts[path]);
  const deleted = useFilesStore((state) => state.deleted[path] === true);
  const name = shownPath(path, names).split('/').pop() ?? '';
  const frame = useFrame();
  const file = useQuery(
    `file:${path}`,
    (p) => p.readTextFile(path),
    (data) => data === null,
  );
  const [draft, setDraft] = useState<{ path: string; text: string } | null>(null);
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const backRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const original = stored ?? file.data ?? '';
  const text = draft && draft.path === path ? draft.text : original;
  const modified = text !== original;
  const kind = syntaxOf(name);
  const lines = text.split('\n');

  const save = async () => {
    if (!modified || !(await secure({ action: t.saveAction(name) }))) return;
    useFilesStore.getState().saveText(path, text);
    logAudit(de.audit.fileSaved, name);
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const revert = async () => {
    if ((await ask(t.revertAsk(name), { title: t.revert })) === 'yes') setDraft(null);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!frame.active || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      void saveRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frame.active]);

  const track = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    const el = event.currentTarget;
    const before = el.value.slice(0, el.selectionStart);
    const line = before.split('\n').length;
    setCaret({ line, column: before.length - before.lastIndexOf('\n') });
  };
  const syncScroll = () => {
    const el = areaRef.current;
    if (!el) return;
    if (backRef.current) {
      backRef.current.scrollTop = el.scrollTop;
      backRef.current.scrollLeft = el.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
  };

  return (
    <AppFrame
      title={name ? t.title(name) : undefined}
      scroll={false}
      state={path === '' || deleted ? 'empty' : file.state}
      emptyText={path === '' ? t.noFile : t.missing}
      emptyIcon="notepad"
      onRetry={file.reload}
      menuBar={
        <MenuBar
          menus={[
            {
              id: 'file',
              label: t.file,
              items: [
                {
                  id: 'save',
                  label: t.save,
                  shortcut: 'Strg+S',
                  disabled: !modified,
                  onSelect: () => void save(),
                },
                { id: 'revert', label: t.revert, disabled: !modified, onSelect: () => void revert() },
                {
                  id: 'download',
                  label: t.download,
                  disabled: !name,
                  onSelect: () => downloadText(name, text),
                },
                { id: 'sep', separator: true },
                { id: 'close', label: t.close, onSelect: frame.onClose },
              ],
            },
          ]}
        />
      }
      status={[
        t.position(caret.line, caret.column),
        t.kinds[kind],
        modified ? t.modified : stored === undefined ? t.unchanged : t.saved,
      ]}
    >
      <div className={s.editor} data-editor={name} data-editor-modified={modified}>
        <div ref={gutterRef} className={s.gutter} aria-hidden="true" data-clip-ok="true">
          {lines.map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <div className={s.pane}>
          <pre ref={backRef} className={`${shared.code} ${s.back}`} aria-hidden="true" data-clip-ok="true">
            {lines.map((line, i) => (
              <div key={i} className={s.codeLine}>
                <CodeLine text={line} kind={kind} />
                {line === '' ? ' ' : null}
              </div>
            ))}
          </pre>
          <textarea
            ref={areaRef}
            className={`${shared.code} ${s.area}`}
            value={text}
            spellCheck={false}
            aria-label={t.textAria(name)}
            onChange={(event) => {
              // (Opus 5.5) Typing sound like every other text field (PLAN 7).
              play('type');
              setDraft({ path, text: event.target.value });
            }}
            onSelect={track}
            onKeyUp={track}
            onClick={track}
            onScroll={syncScroll}
            data-editor-area="true"
          />
        </div>
      </div>
    </AppFrame>
  );
}
