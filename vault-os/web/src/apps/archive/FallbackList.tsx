'use client';

// The archive without 3D (PLAN 10.7): drawers as tabs, folders as rows, pages as text.
import { useState } from 'react';
import { LOCKED_DRAWERS } from '@/archive3d/controller';
import { DRAWER_ORDER } from '@/archive3d/dims';
import type { ArchiveFile, DrawerId } from '@/data';
import { fmtDate } from '@/data/time';
import { de } from '@/i18n/de';
import { requestPin } from '@/os/dialogs';
import { cx, Tabs } from '@/ui';
import s from './archive.module.css';
import { PageText } from './PageText';

const t = de.archive;

function DrawerTable({
  drawer,
  files,
  selected,
  onSelect,
}: {
  drawer: DrawerId;
  files: ArchiveFile[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const columns = t.fallback.columns;
  return (
    <div className={s.listSplit}>
      <div className={s.listTable}>
        <table aria-label={t.fallback.listAria(t.drawers[drawer])}>
          <thead>
            <tr>
              <th scope="col">{columns.id}</th>
              <th scope="col">{columns.title}</th>
              <th scope="col">{columns.date}</th>
              <th scope="col">{columns.status}</th>
              <th scope="col">{columns.pages}</th>
            </tr>
          </thead>
          <tbody>
            {files.map((file) => (
              // (Opus 5.5) The whole row is the target, like the visible folder in 3D; the
              // button stays the stop for the keyboard.
              <tr
                key={file.id}
                className={cx(s.listRow, selected === file.id && s.listSelected)}
                onClick={() => onSelect(file.id)}
              >
                <th scope="row">
                  <button
                    type="button"
                    data-list-file={file.id}
                    aria-pressed={selected === file.id}
                    onClick={() => onSelect(file.id)}
                  >
                    {file.id}
                  </button>
                </th>
                <td>{file.title}</td>
                <td>{fmtDate(file.openedAt)}</td>
                <td>{t.tooltip.status[file.status]}</td>
                <td>{file.pages.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.listPages} tabIndex={0}>
        {(() => {
          const file = files.find((entry) => entry.id === selected);
          if (!file) return <p className={s.listHint}>{t.fallback.choose}</p>;
          return file.pages.map((_, index) => <PageText key={index} file={file} index={index} />);
        })()}
      </div>
    </div>
  );
}

export function FallbackList({ files }: { files: ArchiveFile[] }) {
  const [drawer, setDrawer] = useState<DrawerId>('2026');
  const [selected, setSelected] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<DrawerId[]>([]);

  const change = (id: string): void => {
    const next = DRAWER_ORDER.find((entry) => entry === id);
    if (!next || next === drawer) return;
    const open = (): void => {
      setDrawer(next);
      setSelected(null);
    };
    if (!LOCKED_DRAWERS.includes(next) || unlocked.includes(next)) {
      open();
      return;
    }
    void requestPin(next === 'lockdown' ? t.pin.lockdown : t.pin.personen).then((ok) => {
      if (!ok) return;
      setUnlocked((list) => [...list, next]);
      open();
    });
  };

  return (
    <div className={s.list} data-archive-list>
      <p className={s.listNotice} role="status">
        {t.fallback.notice}
      </p>
      <Tabs
        className={s.listTabs}
        value={drawer}
        onChange={change}
        flush
        tabs={DRAWER_ORDER.map((id) => ({
          id,
          label: t.drawers[id],
          content:
            id === drawer ? (
              <DrawerTable
                drawer={id}
                files={files.filter((file) => file.drawer === id)}
                selected={selected}
                onSelect={setSelected}
              />
            ) : null,
        }))}
      />
    </div>
  );
}
