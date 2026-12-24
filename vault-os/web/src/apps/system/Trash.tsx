'use client';

import { useState } from 'react';
import { fmtBytes } from '@/data/format';
import { fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { ask, notAvailable } from '@/os/dialogs';
import { useSystemStore, type TrashItem } from '@/state/system';
import { Button, Icon, ListView, Toolbar } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.trash;

/** PAPIERKORB (PLAN 9.23): three deleted mock files; only emptying works, and only here. (Opus 5.5) */
export default function Trash(_props: AppWindowProps) {
  const items = useSystemStore((state) => state.trash);
  const [selected, setSelected] = useState<string | null>(null);
  const current = items.find((item) => item.name === selected) ?? null;

  const empty = async () => {
    const answer = await ask(t.emptyAsk, { title: t.emptyTitle, danger: true });
    if (answer === 'yes') {
      useSystemStore.getState().emptyTrash();
      setSelected(null);
    }
  };

  return (
    <AppFrame
      state={items.length === 0 ? 'empty' : 'ready'}
      emptyText={t.emptyState}
      emptyIcon="trashEmpty"
      scroll={false}
      toolbar={
        <Toolbar>
          <Button
            disabled={!current}
            onClick={() => current && void notAvailable(t.restoreFeature(current.name))}
            data-trash="restore"
          >
            {t.restore}
          </Button>
          <Button
            disabled={!current}
            onClick={() => current && void notAvailable(t.purgeFeature(current.name))}
            data-trash="purge"
          >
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
          rowKey={(row) => row.name}
          selectedKey={selected}
          onSelect={(row) => setSelected(row.name)}
          onActivate={(row) => void notAvailable(t.restoreFeature(row.name))}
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
