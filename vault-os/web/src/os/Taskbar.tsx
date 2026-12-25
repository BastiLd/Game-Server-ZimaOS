'use client';

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { APPS, appsOfGroup, getApp, GROUPS, type AppGroup } from '@/apps/registry';
import { useAudioStore } from '@/audio/engine';
import { ALPHA_LABEL, CASE_IDS, OS_NAME, THEMES } from '@/config/brand';
import { LIVE } from '@/config/live';
import { de } from '@/i18n/de';
import { signOut } from '@/live/session';
import { LiveLamp } from '@/live/Status';
import { useThemeStore } from '@/theme/store';
import {
  Button,
  Checkbox,
  ContextMenu,
  cx,
  Icon,
  Led,
  Menu,
  Panel,
  Slider,
  Tooltip,
  type IconName,
  type MenuEntry,
} from '@/ui';
import { formatLongDate, formatTime, useMockNow } from './clock';
import { ask, showProgress } from './dialogs';
import { launch } from './launch';
import { openExternal, PREVIEW_LINKS } from './links';
import s from './os.module.css';
import { AppIcon } from './AppIcon';
import { unreadCount, useAlarmStore } from '@/state/alarms';
import { useOsStore } from './store';
import { useServerStore } from '@/state/server';

const THEME_ICON: Record<(typeof THEMES)[number], IconName> = {
  realistic: 'themeRealistic',
  watercolor: 'themeWatercolor',
  pixel: 'themePixel',
};
const GROUP_LABEL: Record<AppGroup, string> = {
  investigation: de.os.startMenu.groupInvestigation,
  server: de.os.startMenu.groupServer,
  system: de.os.startMenu.groupSystem,
};
const icon16 = (name: IconName) => <Icon name={name} size={16} />;

async function logout(): Promise<void> {
  const t = de.os.dialogs;
  if ((await ask(t.logoutQuestion, { title: t.logoutTitle })) !== 'yes') return;
  if (LIVE) signOut();
  useOsStore.getState().endSession('login');
}

async function shutdown(): Promise<void> {
  const t = de.os.dialogs;
  if ((await ask(t.shutdownQuestion, { title: t.shutdownTitle })) !== 'yes') return;
  if (LIVE) signOut();
  await showProgress(t.shutdownRunning, 1400, t.shutdownTitle);
  useOsStore.getState().endSession('off');
}

/** Start menu with the vertical name bar and submenus that open to the right (PLAN 9.6). */
function StartMenu({ onClose }: { onClose: () => void }) {
  const t = de.os.startMenu;
  const doc = (id: string, label: string, caseId: string): MenuEntry => ({
    id,
    label,
    icon: icon16('file'),
    onSelect: () => void launch('archive', { case: caseId }),
  });
  const items: MenuEntry[] = [
    {
      id: 'programs',
      label: t.programs,
      icon: icon16('folder'),
      children: GROUPS.map((group) => ({
        id: group,
        label: GROUP_LABEL[group],
        icon: icon16('folder'),
        children: appsOfGroup(group).map((app) => ({
          id: app.id,
          label: app.title,
          icon: icon16(app.icon),
          onSelect: () => void launch(app.id),
        })),
      })),
    },
    // (Opus 5.6) The files of the example case do not exist on a real server.
    ...(LIVE
      ? []
      : [
          {
            id: 'documents',
            label: t.documents,
            icon: icon16('file'),
            children: [
              doc('doc-item', t.docItem, CASE_IDS.item),
              doc('doc-incident', t.docIncident, CASE_IDS.incident),
              doc('doc-lockdown', t.docLockdown, CASE_IDS.lockdown),
              doc('doc-person', t.docPerson, CASE_IDS.person),
            ],
          },
        ]),
    { id: 'settings', label: t.settings, icon: icon16('settings'), onSelect: () => void launch('settings') },
    {
      id: 'search',
      label: t.search,
      icon: icon16('search'),
      onSelect: () => void launch(LIVE ? 'admin' : 'dna'),
    },
    // (Opus 5.5) Stage 10, B4: "Feedback geben" above Hilfe, only when FEEDBACK_URL is set.
    ...(PREVIEW_LINKS.feedback
      ? [
          {
            id: 'feedback',
            label: de.alpha.feedback,
            icon: icon16('notepad'),
            onSelect: () => openExternal(PREVIEW_LINKS.feedback ?? ''),
          },
        ]
      : []),
    { id: 'help', label: t.help, icon: icon16('help'), shortcut: 'F1', onSelect: () => void launch('help') },
    { id: 'sep', separator: true },
    { id: 'logout', label: t.logout, icon: icon16('key'), onSelect: () => void logout() },
    { id: 'shutdown', label: t.shutdown, icon: icon16('computer'), onSelect: () => void shutdown() },
  ];
  return (
    <div className={s.startMenu} data-start-menu="true">
      <Menu items={items} onClose={onClose} label={t.label} className={s.startList} />
      <div className={s.startSide} aria-hidden="true">
        <span>{OS_NAME}</span>
      </div>
    </div>
  );
}

function VolumeControl() {
  const t = de.os.taskbar;
  const volume = useAudioStore((a) => a.volume);
  const muted = useAudioStore((a) => a.muted);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const percent = Math.round(volume * 100);
  return (
    <span className={s.trayItem} ref={ref}>
      <Tooltip text={muted ? t.mute : t.volumeValue(percent)}>
        <Button
          size="icon"
          className={s.trayBtn}
          pressed={open}
          aria-label={t.volume}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          data-tray="volume"
        >
          <Icon name={muted ? 'speakerMuted' : 'speaker'} size={16} />
        </Button>
      </Tooltip>
      {open ? (
        <Panel variant="raised" className={s.volPop} data-volume-pop="true">
          <span>{t.volumeValue(percent)}</span>
          <Slider
            vertical
            value={percent}
            onChange={(value) => useAudioStore.getState().setVolume(value / 100)}
            aria-label={t.volume}
          />
          <Checkbox
            label={t.mute}
            checked={muted}
            onChange={(checked) => useAudioStore.getState().setMuted(checked)}
          />
        </Panel>
      ) : null}
    </span>
  );
}

function Clock() {
  const now = useMockNow(1000);
  return (
    <Tooltip text={formatLongDate(now)}>
      <time
        className={s.clock}
        dateTime={formatTime(now, true)}
        aria-label={de.os.taskbar.clock}
        tabIndex={0}
        data-tray="clock"
      >
        {formatTime(now)}
      </time>
    </Tooltip>
  );
}

/** Taskbar: start button, one button per open window and the tray (PLAN 9.6). */
export function Taskbar() {
  const t = de.os.taskbar;
  const windows = useOsStore((os) => os.windows);
  const activeId = useOsStore((os) => os.activeId);
  const startOpen = useOsStore((os) => os.startOpen);
  const alarmCount = useAlarmStore(unreadCount);
  const dnd = useAlarmStore((alarms) => alarms.dnd);
  const serverDown = useServerStore((server) => server.status === 'offline' || server.status === 'crashed');
  const disconnected = useOsStore((os) => os.disconnected);
  const theme = useThemeStore((state) => state.theme);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const startRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!startOpen) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!startRef.current?.contains(e.target as Node)) useOsStore.getState().setStartOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [startOpen]);

  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    setMenu({ x: event.clientX, y: event.clientY });
  };

  return (
    <>
      <Panel
        variant="raised"
        flush
        className={s.taskbar}
        role="toolbar"
        aria-label={t.label}
        onContextMenu={onContextMenu}
        data-taskbar="true"
      >
        <div className={s.startWrap} ref={startRef}>
          <Button
            className={s.startBtn}
            pressed={startOpen}
            aria-haspopup="menu"
            aria-expanded={startOpen}
            onClick={() => useOsStore.getState().setStartOpen(!startOpen)}
            data-start="true"
          >
            <Icon name="start" size={16} />
            <strong>{t.start}</strong>
          </Button>
          {startOpen ? <StartMenu onClose={() => useOsStore.getState().setStartOpen(false)} /> : null}
        </div>

        <div className={s.taskBtns}>
          {windows.map((win) => {
            const app = getApp(win.appId);
            return (
              <Button
                key={win.id}
                className={s.taskBtn}
                pressed={activeId === win.id && !win.minimized}
                title={app.title}
                onClick={() => useOsStore.getState().taskClick(win.id)}
                data-task={win.id}
              >
                <AppIcon appId={app.id} icon={app.icon} size={16} />
                <span className={s.taskText}>{app.title}</span>
              </Button>
            );
          })}
        </div>

        <Panel variant="sunken" flush className={s.tray} role="group" aria-label={t.tray}>
          <span className={s.themeSwitch} role="group" aria-label={t.themeSwitch}>
            {THEMES.map((name) => (
              <Tooltip key={name} text={de.themes[name]}>
                <Button
                  size="icon"
                  className={s.trayBtn}
                  pressed={theme === name}
                  aria-label={de.themes[name]}
                  onClick={() => useThemeStore.getState().setTheme(name)}
                  data-theme-button={name}
                >
                  <Icon name={THEME_ICON[name]} size={16} />
                </Button>
              </Tooltip>
            ))}
          </span>
          <VolumeControl />
          {LIVE ? (
            <LiveLamp />
          ) : (
            <>
              <Tooltip
                text={dnd ? `${t.alarms(alarmCount)}\n${de.alarms.bell.tipDnd}` : t.alarms(alarmCount)}
              >
                <Button
                  size="icon"
                  className={cx(s.trayBtn, s.bellBtn, dnd && s.bellDnd)}
                  aria-label={
                    dnd ? `${t.alarms(alarmCount)}, ${de.alarms.bell.tipDnd}` : t.alarms(alarmCount)
                  }
                  onClick={() => void launch('alarms')}
                  onContextMenu={(event) => {
                    // Right click: "Nicht stören" (no toasts, no sounds).
                    event.preventDefault();
                    event.stopPropagation();
                    useAlarmStore.getState().setDnd(!dnd);
                  }}
                  data-tray="alarms"
                  data-bell-count={alarmCount}
                  data-bell-dnd={dnd ? 'on' : 'off'}
                >
                  <Icon name="alarms" size={16} />
                  {alarmCount ? <span className={s.bellCount}>{alarmCount}</span> : null}
                </Button>
              </Tooltip>
              <Tooltip text={t.dbTip}>
                <span
                  className={s.db}
                  tabIndex={0}
                  data-tray="db"
                  data-tray-server={serverDown ? 'down' : 'up'}
                >
                  <Led color={disconnected || serverDown ? 'var(--c-error)' : undefined} />
                  {disconnected ? t.dbOffline : serverDown ? t.serverOffline : t.dbOnline}
                </span>
              </Tooltip>
              <Tooltip text={de.alpha.trayTip}>
                <span className={s.alpha} tabIndex={0} data-alpha-label="tray">
                  {ALPHA_LABEL}
                </span>
              </Tooltip>
            </>
          )}
          <Clock />
        </Panel>
      </Panel>
      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label={t.label}
          onClose={() => setMenu(null)}
          items={[
            {
              id: 'taskmgr',
              label: de.os.desktop.taskManager,
              icon: icon16('taskmgr'),
              onSelect: () => void launch('taskmgr'),
            },
          ]}
        />
      ) : null}
    </>
  );
}

/** Number of programs in the registry, used by checks. */
export const REGISTRY_SIZE = APPS.length;
