'use client';

import { useState } from 'react';
import { fmtBytes } from '@/data/format';
import { fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { ask, showInfo } from '@/os/dialogs';
import { logAudit } from '@/state/audit';
import { useSystemStore, type TrashItem } from '@/state/system';
import { Button, Icon, ListView, Toolbar } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.trash;

/**
 * PAPIERKORB (PLAN 9.23, Opus 5.5): three deleted mock files. (Opus 5.6) Files deleted in
 * SERVER_PANEL land here too; restoring puts them back, purging is final.
 */
export default function Trash(_props: AppWindowProps) {
  const items = useSystemStore((state) => state.trash);
  const [selected, setSelected] = useState<string | null>(null);
  const current = items.find((item) => item.id === selected) ?? null;

  const empty = async () => {
    const answer = await ask(t.emptyAsk, { title: t.emptyTitle, danger: true });
    if (answer === 'yes') {
      useSystemStore.getState().emptyTrash();
      setSelected(null);
    }
  };

  const restore = (item: TrashItem) => {
    useSystemStore.getState().takeTrash(item.id, true);
    logAudit(de.audit.fileRestored, item.name);
    setSelected(null);
    void showInfo(t.restored(item.name, item.from), t.restoredTitle);
  };
  const purge = async (item: TrashItem) => {
    if ((await ask(t.purgeAsk(item.name), { title: t.purgeTitle, danger: true })) !== 'yes') return;
    useSystemStore.getState().takeTrash(item.id, false);
    logAudit(de.audit.filePurged, item.name);
    setSelected(null);
  };

  return (
    <AppFrame
      state={items.length === 0 ? 'empty' : 'ready'}
      emptyText={t.emptyState}
      emptyIcon="trashEmpty"
      scroll={false}
      toolbar={
        <Toolbar>
          <Button disabled={!current} onClick={() => current && restore(current)} data-trash="restore">
            {t.restore}
          </Button>
          <Button disabled={!current} onClick={() => current && void purge(current)} data-trash="purge">
            {t.purge}
          </Button>
          <Button disabled={items.length === 0} onClick={() => void empty()} data-trash="empty">
            {t.empty}
          </Button>
        </Toolbar>
      }
      status={[t.count(items.length), current ? current.name : t.select]}
    >
      <div className={s.fill}>
        <ListView<TrashItem>
          className={s.grow}
          aria-label={t.listAria}
          rows={[...items]}
          rowKey={(row) => row.id}
          selectedKey={selected}
          onSelect={(row) => setSelected(row.id)}
          onActivate={restore}
          columns={[
            {
              key: 'name',
              title: t.columns.name,
              wrap: true,
              sortValue: (row) => row.name,
              render: (row) => (
                <span className={s.nameCell}>
                  <Icon name="file" size={16} />
                  {row.name}
                </span>
              ),
            },
            { key: 'from', title: t.columns.from, wrap: true, render: (row) => row.from },
            {
              key: 'size',
              title: t.columns.size,
              align: 'right',
              sortValue: (row) => row.sizeBytes,
              render: (row) => fmtBytes(row.sizeBytes),
            },
            {
              key: 'deleted',
              title: t.columns.deleted,
              sortValue: (row) => row.deletedAt,
              render: (row) => fmtDateTime(row.deletedAt),
            },
          ]}
        />
      </div>
    </AppFrame>
  );
}
