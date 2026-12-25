'use client';

import { getApp, type AppWindowProps } from '@/apps/registry';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { Button, Icon } from '@/ui';
import s from './live.module.css';

const t = live.missing;

/** What a program will need and what already works, in place of made-up numbers. (Opus 5.6) */
export default function Missing({ appId }: AppWindowProps) {
  const text = t.apps[appId];
  const other = text?.open ? getApp(text.open) : null;
  return (
    <AppFrame>
      <div className={s.missing} data-live-missing={appId}>
        <Icon name={getApp(appId).icon} size={64} />
        <h2>{t.title}</h2>
        <p>{text?.text ?? t.intro}</p>
        {text?.instead ? (
          <p>
            <strong>{t.now}:</strong> {text.instead}
          </p>
        ) : null}
        {other ? (
          <Button onClick={() => void launch(other.id)} data-missing-open={other.id}>
            {de.help.open(other.label)}
          </Button>
        ) : null}
        <p className={s.dim}>{t.intro}</p>
      </div>
    </AppFrame>
  );
}
