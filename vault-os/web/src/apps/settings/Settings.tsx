'use client';

import { useState } from 'react';
import { PIN_PAGES, SETTINGS_PAGES, type SettingsPage } from '@/data/settings/schema';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { ask, secure } from '@/os/dialogs';
import { logAudit } from '@/state/audit';
import { pendingChanges, useSettingsStore } from '@/state/settings';
import { Button, Icon, Tooltip } from '@/ui';
import type { AppWindowProps } from '../registry';
import { SideTabs } from '../shared/SideTabs';
import { RolesPage } from './RolesPage';
import { ConfigPage, ConfigSettings, DisplayPage } from './pages';
import s from './settings.module.css';

const t = de.settings;
const TAB_IDS = [...SETTINGS_PAGES, 'display', 'roles', 'config'] as const;
type TabId = (typeof TAB_IDS)[number];
const isTab = (value: string | undefined): value is TabId =>
  (TAB_IDS as readonly string[]).includes(value ?? '');
const isSettingsPage = (tab: TabId): tab is SettingsPage =>
  (SETTINGS_PAGES as readonly string[]).includes(tab);

/** EINSTELLUNGEN.exe (PLAN 9.20). */
export default function Settings({ params }: AppWindowProps) {
  const [picked, setPicked] = useState<{ from: string; tab: TabId } | null>(null);
  const asked = params.page ?? '';
  const tab: TabId =
    picked && picked.from === asked ? picked.tab : isTab(params.page) ? params.page : 'radar';
  const state = useSettingsStore();
  const pending = pendingChanges(state);
  const [saving, setSaving] = useState(false);

  const save = async (): Promise<void> => {
    if (!pending.count || pending.invalid.length) return;
    setSaving(true);
    try {
      if (pending.highRights.length) {
        const names = pending.highRights.map((key) => t.roles.rights[key] ?? key).join(', ');
        const answer = await ask(t.bar.highConfirm(names), { title: t.bar.highTitle, danger: true });
        if (answer !== 'yes') return;
      }
      const needsPin = [...pending.pages].some(
        (page) => page === 'roles' || (PIN_PAGES as readonly string[]).includes(page),
      );
      if (needsPin && !(await secure({ action: t.bar.pinAction }))) return;
      state.commit();
      logAudit(de.audit.settingsSaved, de.audit.settingsTarget(pending.count));
    } finally {
      setSaving(false);
    }
  };

  const canDefault = isSettingsPage(tab) || tab === 'roles';
  return (
    <AppFrame scroll={false}>
      <div className={s.window}>
        <div className={s.main}>
          <SideTabs
            label={t.tabsAria}
            width={176}
            value={tab}
            onChange={(id) => {
              if (isTab(id)) setPicked({ from: asked, tab: id });
            }}
            testId="settings"
            tabs={TAB_IDS.map((id) => ({
              id,
              label: t.tabs[id],
              flush: id === 'config',
              content: isSettingsPage(id) ? (
                <ConfigSettings page={id} />
              ) : id === 'display' ? (
                <DisplayPage />
              ) : id === 'roles' ? (
                <RolesPage />
              ) : (
                <ConfigPage />
              ),
            }))}
          />
        </div>
        <div className={s.bar} data-settings-bar="true">
          <span
            className={s.barText}
            role="status"
            data-settings-pending={pending.count}
            data-settings-saved={state.justSaved ? 'true' : undefined}
          >
            {pending.count ? (
              <>
                <Icon name="warning" size={16} /> {t.bar.count(pending.count)}
              </>
            ) : state.justSaved ? (
              <>
                <Icon name="check" size={16} /> {t.bar.saved}
              </>
            ) : (
              t.bar.none
            )}
            {pending.invalid.length ? <span className={s.barError}> {t.bar.fixFirst}</span> : null}
          </span>
          <Button
            onClick={() => state.discard()}
            disabled={!pending.count || saving}
            data-settings-discard="true"
          >
            {t.bar.discard}
          </Button>
          <Tooltip text={t.bar.defaultsHelp} alignRight>
            <Button
              onClick={() => {
                if (isSettingsPage(tab) || tab === 'roles') state.defaults(tab);
              }}
              disabled={!canDefault || saving}
              data-settings-defaults="true"
            >
              {t.bar.defaults}
            </Button>
          </Tooltip>
          <Button
            onClick={() => void save()}
            disabled={!pending.count || pending.invalid.length > 0 || saving}
            data-settings-save="true"
          >
            {t.bar.save}
          </Button>
        </div>
      </div>
    </AppFrame>
  );
}
