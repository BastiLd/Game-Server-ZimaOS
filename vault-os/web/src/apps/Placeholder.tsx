'use client';

import { useState } from 'react';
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
export default function Placeholder(_props: AppWindowProps) {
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
        {app.security !== 'none' ? (
          <Button onClick={test} data-test-security="true">
            {t.test}
          </Button>
        ) : null}
      </div>
    </AppFrame>
  );
}
