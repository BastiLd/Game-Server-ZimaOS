'use client';

import { useState } from 'react';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { openExternal, PREVIEW_LINKS } from '@/os/links';
import { Button, Icon, Panel, TreeView } from '@/ui';
import { getApp, type AppId, type AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.help;
export const HELP_TOPICS = [
  'start',
  'files',
  'dna',
  'replay',
  'textures',
  'themes',
  'keys',
  'trouble',
] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

/** F1 opens the topic of the active window (PLAN 9.23); windows without their own topic start at the beginning. */
const TOPIC_OF: Partial<Record<AppId, HelpTopic>> = {
  archive: 'files',
  dna: 'dna',
  inventory: 'dna',
  replay: 'replay',
  settings: 'themes',
  taskmgr: 'keys',
  textures: 'textures',
};

/** (Opus 5.6) The program a topic is about; the page offers to open it. */
const APP_OF: Partial<Record<HelpTopic, AppId>> = {
  files: 'archive',
  dna: 'dna',
  replay: 'replay',
  textures: 'textures',
  themes: 'settings',
  keys: 'taskmgr',
  trouble: 'settings',
};

const topicOf = (param: string | undefined): HelpTopic => {
  if (!param) return 'start';
  if ((HELP_TOPICS as readonly string[]).includes(param)) return param as HelpTopic;
  return TOPIC_OF[param as AppId] ?? 'start';
};

/** HILFE.hlp (PLAN 9.23): topic tree on the left, one or two short paragraphs on the right. (Opus 5.5) */
export default function Help({ params }: AppWindowProps) {
  const wanted = topicOf(params.topic);
  // F1 on another window hands over a new topic; until then the reader's own choice stands.
  const [picked, setPicked] = useState<{ from: string | undefined; topic: HelpTopic } | null>(null);
  const topic = picked && picked.from === params.topic ? picked.topic : wanted;
  const body = t.bodies[topic] ?? [];
  const appId = APP_OF[topic];
  const app = appId ? getApp(appId) : null;

  return (
    <AppFrame scroll={false} status={[t.topics[topic]]}>
      <div className={s.help}>
        <Panel variant="sunken" className={s.helpTree}>
          <TreeView
            aria-label={t.treeAria}
            selectedId={topic}
            onSelect={(node) => setPicked({ from: params.topic, topic: node.id as HelpTopic })}
            nodes={HELP_TOPICS.map((id) => ({ id, label: t.topics[id], icon: 'help' }))}
          />
        </Panel>
        <Panel variant="sunken" className={s.helpText} data-help-topic={topic}>
          <h2>{t.topics[topic]}</h2>
          {body.slice(0, 1).map((text) => (
            <p key={text}>{text}</p>
          ))}
          {app ? (
            <div className={s.helpApp} data-help-app={app.id}>
              <Icon name={app.icon} size={48} />
              <Button onClick={() => void launch(app.id)}>{t.open(app.label)}</Button>
            </div>
          ) : null}
          {body.slice(1).map((text) => (
            <p key={text}>{text}</p>
          ))}
          {/* (Opus 5.5) Stage 10, B4: only shown once the constants in config/brand.ts are set. */}
          {PREVIEW_LINKS.feedback || PREVIEW_LINKS.community ? (
            <div className={s.helpLinks} data-help-links="true">
              <strong>{de.alpha.linksTitle}</strong>
              {PREVIEW_LINKS.feedback ? (
                <Button onClick={() => openExternal(PREVIEW_LINKS.feedback ?? '')} data-link="feedback">
                  {de.alpha.feedback}
                </Button>
              ) : null}
              {PREVIEW_LINKS.community ? (
                <Button onClick={() => openExternal(PREVIEW_LINKS.community ?? '')} data-link="community">
                  {de.alpha.community}
                </Button>
              ) : null}
            </div>
          ) : null}
        </Panel>
      </div>
    </AppFrame>
  );
}
