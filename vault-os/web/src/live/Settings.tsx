'use client';

import { useState } from 'react';
import type { AppWindowProps } from '@/apps/registry';
import { DisplayPage } from '@/apps/settings/pages';
import { useQuery } from '@/data';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { Tabs } from '@/ui';
import { call } from './api';
import s from './live.module.css';
import { useRight } from './session';

const t = live.settings;

function Config() {
  const config = useQuery('live-config', () => call<string>('/config'));
  return (
    <div className={s.page} data-settings-page="config">
      <p className={s.dim}>{t.configNote}</p>
      <pre className={s.config} tabIndex={0} aria-label={t.configAria}>
        {config.state === 'error' ? live.errors.failed : (config.data ?? '')}
      </pre>
    </div>
  );
}

/** EINSTELLUNGEN.exe on a real server: the look of this device, and how VaultLog is set up. (Opus 5.6) */
export default function Settings({ params }: AppWindowProps) {
  const admin = useRight('admin');
  const [tab, setTab] = useState(params.page === 'config' ? 'config' : 'display');
  return (
    <AppFrame scroll={false}>
      <div className={s.fill}>
        <Tabs
          className={s.grow}
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'display', label: t.tabs.display, content: <DisplayPage /> },
            {
              id: 'config',
              label: t.tabs.config,
              content: admin ? <Config /> : <p className={s.plain}>{t.noRight}</p>,
            },
          ]}
        />
      </div>
    </AppFrame>
  );
}
