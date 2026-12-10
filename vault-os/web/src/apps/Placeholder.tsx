'use client';

import { Fragment, useState } from 'react';
import { fmtClock, fmtDate } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { secure } from '@/os/dialogs';
import s from '@/os/os.module.css';
import { Button, Icon, Panel } from '@/ui';
import type { AppGroup, AppWindowProps } from './registry';

const GROUP_LABEL: Record<AppGroup, string> = {
  investigation: de.os.startMenu.groupInvestigation,
  server: de.os.startMenu.groupServer,
  system: de.os.startMenu.groupSystem,
};

/**
 * Stand-in content until a program is built in its own stage. It shows the
 * registry data and lets the security levels of the program be tried out.
 */
/** Times arrive as epoch milliseconds; everything else is shown as it was handed over. */
const showParam = (key: string, value: string): string =>
  ['from', 'to', 'at'].includes(key) && /^\d{12,}$/.test(value)
    ? `${fmtDate(Number(value))} ${fmtClock(Number(value), true)}`
    : key === 'autoDirector'
      ? value === '1'
        ? de.common.on
        : de.common.off
      : value;

export default function Placeholder({ params }: AppWindowProps) {
  const { app } = useFrame();
  const t = de.os.placeholder;
  const [result, setResult] = useState<string>(t.statusReady);

  const test = async () => {
    const ok = await secure({ action: app.securityAction ?? app.title, auth: app.security === 'pin+auth' });
    setResult(ok ? t.granted : t.denied);
  };

  return (
    <AppFrame status={[result, GROUP_LABEL[app.group]]}>
      <div className={s.placeholder}>
        <Icon name={app.icon} size={64} />
        <h2 className={s.placeholderTitle}>{app.title}</h2>
        <p>{t.text}</p>
        <Panel variant="sunken" className={s.placeholderFacts}>
          <dl>
            <dt>{t.group}</dt>
            <dd>{GROUP_LABEL[app.group]}</dd>
            <dt>{t.size}</dt>
            <dd>{t.sizeValue(app.defaultSize.w, app.defaultSize.h)}</dd>
            <dt>{t.security}</dt>
            <dd>{app.securityText}</dd>
          </dl>
        </Panel>
        {Object.keys(params).length > 0 ? (
          <Panel variant="sunken" className={s.placeholderFacts} data-params="true">
            <dl>
              <dt>{de.data.paramsTitle}</dt>
              <dd />
              {Object.entries(params).map(([key, value]) => (
                <Fragment key={key}>
                  <dt>{de.data.paramNames[key] ?? key}</dt>
                  <dd>{showParam(key, value)}</dd>
                </Fragment>
              ))}
            </dl>
          </Panel>
        ) : null}
        {app.security !== 'none' ? (
          <Button onClick={test} data-test-security="true">
            {t.test}
          </Button>
        ) : null}
      </div>
    </AppFrame>
  );
}
