'use client';

import { useState } from 'react';
import { getApp, type AppId, type AppWindowProps } from '@/apps/registry';
import y from '@/apps/system/system.module.css';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { Button, Icon, Panel, TreeView } from '@/ui';

const t = live.help;
const TOPICS = Object.keys(t.topics);
/** The program a topic is about; F1 in that program opens the topic, the page offers the program. */
const APP_OF: Readonly<Record<string, AppId>> = {
  search: 'admin',
  map: 'map',
  rollback: 'rollback',
  keys: 'taskmgr',
};
const MISSING: readonly string[] = ['archive', 'dna', 'alarms', 'lockdown', 'replay', 'forum'];

function topicOf(param: string | undefined): string {
  if (!param) return 'start';
  if (TOPICS.includes(param)) return param;
  if (MISSING.includes(param)) return 'missing';
  return TOPICS.find((topic) => APP_OF[topic] === param) ?? 'start';
}

/** HILFE.hlp on a real server: how VaultLog works, not how the example case does. (Opus 5.6) */
export default function Help({ params }: AppWindowProps) {
  const [picked, setPicked] = useState<{ from: string | undefined; topic: string } | null>(null);
  const topic = picked && picked.from === params.topic ? picked.topic : topicOf(params.topic);
  const appId = APP_OF[topic];
  const app = appId ? getApp(appId) : null;
  return (
    <AppFrame scroll={false} status={[t.topics[topic] ?? '']}>
      <div className={y.help}>
        <Panel variant="sunken" className={y.helpTree}>
          <TreeView
            aria-label={de.help.treeAria}
            selectedId={topic}
            onSelect={(node) => setPicked({ from: params.topic, topic: node.id })}
            nodes={TOPICS.map((id) => ({ id, label: t.topics[id] ?? id, icon: 'help' }))}
          />
        </Panel>
        <Panel variant="sunken" className={y.helpText} data-help-topic={topic}>
          <h2>{t.topics[topic]}</h2>
          {(t.bodies[topic] ?? []).map((text) => (
            <p key={text}>{text}</p>
          ))}
          {app ? (
            <div className={y.helpApp} data-help-app={app.id}>
              <Icon name={app.icon} size={48} />
              <Button onClick={() => void launch(app.id)}>{de.help.open(app.label)}</Button>
            </div>
          ) : null}
        </Panel>
      </div>
    </AppFrame>
  );
}
