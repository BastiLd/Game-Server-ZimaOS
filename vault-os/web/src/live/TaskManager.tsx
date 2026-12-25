'use client';

import { useState } from 'react';
import { getApp, type AppWindowProps } from '@/apps/registry';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { useOsStore, type WindowState } from '@/os/store';
import { Button, Icon, ListView } from '@/ui';
import s from './live.module.css';

const t = de.taskmgr;

/** TASK-MANAGER.exe on a real server: the open windows. A page cannot measure more than that. (Opus 5.6) */
export default function TaskManager(_props: AppWindowProps) {
  const windows = useOsStore((os) => os.windows);
  const [selected, setSelected] = useState<string | null>(null);
  const current = windows.find((win) => win.id === selected) ?? null;
  return (
    <AppFrame status={[t.count(windows.length)]} scroll={false}>
      <div className={s.fill}>
        <ListView<WindowState>
          className={s.grow}
          aria-label={t.listAria}
          emptyText={t.none}
          rows={[...windows]}
          rowKey={(row) => row.id}
          selectedKey={selected}
          onSelect={(row) => setSelected(row.id)}
          onActivate={(row) => useOsStore.getState().restoreWindow(row.id)}
          columns={[
            {
              key: 'task',
              title: t.columns.task,
              render: (row) => (
                <span className={s.what} data-task-row={row.appId}>
                  <Icon name={getApp(row.appId).icon} size={16} />
                  <span>{getApp(row.appId).title}</span>
                </span>
              ),
            },
            {
              key: 'status',
              title: t.columns.status,
              render: (row) => (row.minimized ? t.minimized : t.running),
            },
          ]}
        />
        <div className={s.row}>
          <span className={s.grow} />
          <Button
            disabled={!current}
            onClick={() => current && useOsStore.getState().restoreWindow(current.id)}
          >
            {t.switchTo}
          </Button>
          <Button
            disabled={!current}
            onClick={() => {
              if (current) useOsStore.getState().closeWindow(current.id);
              setSelected(null);
            }}
            data-task-end="true"
          >
            {t.end}
          </Button>
        </div>
      </div>
    </AppFrame>
  );
}
