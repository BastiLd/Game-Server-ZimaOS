'use client';

import { Fragment } from 'react';
import { OS_VERSION, PLUGIN_VERSION } from '@/config/brand';
import { LIVE } from '@/config/live';
import { fmtBytes } from '@/data/format';
import { CASE_DAY_START, DAY_MS, fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { useLiveServer } from '@/live/server';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { Button, Icon, Tabs, type IconName } from '@/ui';
import { APPS, getApp, isAppId, type AppGroup, type AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.properties;
const GROUP: Record<AppGroup, string> = {
  investigation: de.os.startMenu.groupInvestigation,
  server: de.os.startMenu.groupServer,
  system: de.os.startMenu.groupSystem,
};

interface Facts {
  icon: IconName;
  name: string;
  general: Array<[string, string]>;
  details: Array<[string, string]>;
}

/** Stable mock size per name, so the dialog shows the same numbers every time. */
const sizeOf = (name: string): number =>
  [...name].reduce((sum, ch, i) => (sum * 31 + ch.charCodeAt(0) * (i + 7)) % 2_400_000, 17) + 180_000;

function factsOf(target: string): Facts {
  const created = CASE_DAY_START - 84 * DAY_MS + 10 * 3_600_000;
  const modified = CASE_DAY_START - 2 * DAY_MS + 15.5 * 3_600_000;
  if (isAppId(target)) {
    const app = getApp(target);
    return {
      icon: app.icon,
      name: app.title,
      general: [
        [t.type, app.desktop ? `${t.program}, ${t.shortcut}` : t.program],
        [t.location, 'C:\\VAULT\\PROGRAMME'],
        [t.size, fmtBytes(sizeOf(app.id))],
        [t.version, app.group === 'system' ? OS_VERSION : PLUGIN_VERSION],
        [t.created, fmtDateTime(created)],
        [t.modified, fmtDateTime(modified)],
      ],
      details: [
        [t.security, app.securityText],
        [t.priority, app.priority],
        [t.group, GROUP[app.group]],
        [t.startSize, t.sizeValue(app.defaultSize.w, app.defaultSize.h)],
        [t.section, t.sectionValue(app.section)],
      ],
    };
  }
  const items = APPS.filter((app) => app.desktop);
  return {
    icon: 'computer',
    name: t.desktopName,
    general: [
      [t.type, t.desktopType],
      [t.location, 'C:\\VAULT'],
      [t.size, fmtBytes(items.reduce((sum, app) => sum + sizeOf(app.id), 0))],
      [t.version, OS_VERSION],
      [t.created, fmtDateTime(created)],
      [t.modified, fmtDateTime(modified)],
    ],
    details: [[t.group, t.items(items.length)]],
  };
}

/** (Opus 5.6) On a real server only what is true: no invented sizes and dates. */
function liveFactsOf(target: string, plugin: string): Facts {
  const app = isAppId(target) ? getApp(target) : null;
  const count = APPS.filter((one) => one.desktop).length;
  return app
    ? {
        icon: app.icon,
        name: app.title,
        general: [
          [t.type, app.desktop ? `${t.program}, ${t.shortcut}` : t.program],
          [t.version, plugin],
        ],
        details: [
          [t.group, GROUP[app.group]],
          [t.startSize, t.sizeValue(app.defaultSize.w, app.defaultSize.h)],
        ],
      }
    : {
        icon: 'computer',
        name: t.desktopName,
        general: [
          [t.type, t.desktopType],
          [t.version, plugin],
        ],
        details: [[t.group, t.items(count)]],
      };
}

function FactList({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className={s.facts}>
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** EIGENSCHAFTEN (PLAN 9.23): tabs Allgemein and Details for a desktop icon or the desktop. (Opus 5.5) */
export default function Properties({ params }: AppWindowProps) {
  const frame = useFrame();
  const plugin = useLiveServer((state) => state.server?.plugin ?? '');
  const target = params.target ?? 'desktop';
  const facts = LIVE ? liveFactsOf(target, `VaultLog ${plugin}`) : factsOf(target);
  const head = (
    <div className={s.propHead}>
      <Icon name={facts.icon} size={32} />
      <span className={s.propName} data-properties-name={facts.name}>
        {facts.name}
      </span>
    </div>
  );
  return (
    <AppFrame title={t.titleOf(facts.name)} scroll={false}>
      <div className={s.fill}>
        <Tabs
          className={s.grow}
          tabs={[
            {
              id: 'general',
              label: t.general,
              content: (
                <>
                  {head}
                  <FactList rows={facts.general} />
                </>
              ),
            },
            {
              id: 'details',
              label: t.details,
              content: (
                <>
                  {head}
                  <FactList rows={facts.details} />
                </>
              ),
            },
          ]}
        />
        <div className={s.row}>
          <span className={s.spacer} />
          <Button isDefault onClick={frame.onClose} data-properties-ok="true">
            {de.common.ok}
          </Button>
        </div>
      </div>
    </AppFrame>
  );
}
