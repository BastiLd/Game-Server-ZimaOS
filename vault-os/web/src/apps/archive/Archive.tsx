'use client';

// ARCHIV_2026.exe (PLAN 9.8 and 10): the window around the 3D office. Menu, toolbar with the
// search, the overlay over the scene and the status bar live here; without WebGL the same
// window shows the 2D list.
import dynamic from 'next/dynamic';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { ArchiveController, type ArchiveUi } from '@/archive3d/controller';
import { DRAWER_ORDER } from '@/archive3d/dims';
import { ensurePageFonts } from '@/archive3d/pages/fonts';
import { pageTitle } from '@/archive3d/pages/words';
import { play } from '@/audio/engine';
import { getProvider, useQuery, type ArchiveFile, type DrawerId } from '@/data';
import { matchArchive } from '@/data/archiveSearch';
import { fmtDate } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { requestPin, showInfo, showPanel, showProgress } from '@/os/dialogs';
import { openReplay } from '@/os/entries';
import { useOsStore } from '@/os/store';
import { QUALITY_LEVELS, type Quality, usePrefsStore } from '@/state/prefs';
import { detectCapabilities } from '@/theme/gfx/capabilities';
import { capLevel, type MeterMode, useSessionCap } from '@/theme/gfx/autoQuality';
import { levelFromQuery, resolveQuality } from '@/theme/gfx/quality';
import { useThemeStore } from '@/theme/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, cx, MenuBar, Select, TextField } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './archive.module.css';
import { exportFile } from './exportPdf';
import { FallbackList } from './FallbackList';
import { PageText } from './PageText';

const t = de.archive;

const ArchiveCanvas = dynamic(() => import('@/archive3d/ArchiveCanvas'), { ssr: false });

const EMPTY_UI: ArchiveUi = {
  phase: 'overview',
  busy: false,
  drawer: null,
  peek: null,
  hover: null,
  highlight: null,
  file: null,
  page: 0,
  reading: false,
  tooltip: null,
  pinGate: null,
  orbit: true,
  cursor: 'default',
};

const isTyping = (target: EventTarget): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

/**
 * Replay window of a file: the times of the case it belongs to. (Opus 5.5) Part C: first the
 * crime-scene snapshot as text (in the prototype from the diorama generator, kept in memory);
 * the progress shows its size and chunk columns, the replay opens with that file.
 */
async function replayFor(file: ArchiveFile): Promise<void> {
  let scene: string | undefined;
  let steps: readonly string[] = t.replay.steps;
  try {
    const [data, snap, load] = await Promise.all([
      getProvider().getReplay(file.id),
      import('@/replay3d/world/demoScene'),
      import('@/replay3d/world/loadScene'),
    ]);
    const shot = snap.snapshotText(data, new Date().toISOString());
    scene = load.keepScene(shot.text, t.replay.fileName(file.id));
    const size = `${(shot.bytes / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} KB`;
    steps = [...t.replay.steps, t.replay.snapshot(size, shot.chunks)];
  } catch {
    // Without replay data the replay window shows its own state.
  }
  await showProgress(steps[0], 3000, t.replay.title, steps);
  await openReplay({ caseId: file.id, scene });
}

interface SceneProps {
  controller: ArchiveController;
  files: ArchiveFile[];
  windowId: string;
  level: 'high' | 'medium' | 'low';
  meter: MeterMode;
  search: string;
  tips: boolean;
  onHideTips: () => void;
  reader: boolean;
  onReader: (on: boolean) => void;
}

/** The canvas with everything that floats above it. */
function Scene({
  controller,
  files,
  windowId,
  level,
  meter,
  tips,
  onHideTips,
  reader,
  onReader,
}: SceneProps) {
  const theme = useTheme();
  const ui = useStore(controller.store);
  const still = usePrefsStore((prefs) => prefs.motionReduced);
  const minimized = useOsStore((os) => os.windows.find((win) => win.id === windowId)?.minimized ?? false);
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);
  const [fade, setFade] = useState<{ url: string; id: number } | null>(null);
  const file = ui.file;
  const drawerFiles = useMemo(
    () => (ui.drawer ? files.filter((entry) => entry.drawer === ui.drawer) : []),
    [files, ui.drawer],
  );
  const hovered = ui.tooltip ? files.find((entry) => entry.id === ui.tooltip?.id) : undefined;
  const total = file?.pages.length ?? 0;
  const inFolder = ui.phase === 'folder' && Boolean(file);

  return (
    <div
      className={cx(s.scene, ui.pinGate && s.gated)}
      data-phase={ui.phase}
      data-busy={ui.busy || undefined}
      data-drawer={ui.drawer ?? undefined}
      data-file={file?.id}
      data-page={file ? ui.page + 1 : undefined}
      data-hover={ui.hover ?? undefined}
      data-highlight={ui.highlight ?? undefined}
      data-reading={ui.reading || undefined}
      data-level={level}
      data-scene-ready={ready || undefined}
      style={{ cursor: ui.cursor }}
    >
      <div className={s.canvas}>
        <ArchiveCanvas
          controller={controller}
          files={files}
          theme={theme}
          level={level}
          meter={meter}
          still={still}
          visible={!minimized}
          reading={ui.reading}
          onReady={() => setReady(true)}
          onSnapshot={(url) => setFade((before) => ({ url, id: (before?.id ?? 0) + 1 }))}
          onContext={setLost}
        />
        {fade && (
          // eslint-disable-next-line @next/next/no-img-element -- a frame of the canvas, not a file
          <img
            key={fade.id}
            className={s.fade}
            src={fade.url}
            alt=""
            aria-hidden="true"
            onAnimationEnd={() => setFade(null)}
          />
        )}
      </div>

      <nav className={s.crumbs} aria-label={t.crumbs.aria}>
        <button
          type="button"
          disabled={ui.phase === 'overview' || ui.busy}
          onClick={() => void leaveTo(controller, 'overview')}
        >
          {t.crumbs.root}
        </button>
        {ui.drawer && (
          <>
            <span aria-hidden="true">›</span>
            <button
              type="button"
              disabled={!inFolder || ui.busy}
              onClick={() => void leaveTo(controller, 'drawer')}
            >
              {t.drawers[ui.drawer]}
            </button>
          </>
        )}
        {file?.group && (
          <>
            <span aria-hidden="true">›</span>
            <span>{file.group}</span>
          </>
        )}
        {file && (
          <>
            <span aria-hidden="true">›</span>
            <span>{file.id}</span>
            <span aria-hidden="true">›</span>
            <span>{t.crumbs.page(ui.page + 1, total)}</span>
          </>
        )}
      </nav>

      <div className={s.actions}>
        <Button size="small" disabled={ui.phase === 'overview' || ui.busy} onClick={() => controller.back()}>
          {t.overlay.back}
        </Button>
        <Button
          size="small"
          sound={null}
          aria-label={t.overlay.prevAria}
          disabled={!inFolder || ui.busy || ui.page <= 0}
          onClick={() => controller.flip(-1)}
        >
          {t.overlay.prev}
        </Button>
        <Button
          size="small"
          sound={null}
          aria-label={t.overlay.nextAria}
          disabled={!inFolder || ui.busy || ui.page >= total - 1}
          onClick={() => controller.flip(1)}
        >
          {t.overlay.next}
        </Button>
        <Button
          size="small"
          pressed={ui.reading}
          disabled={!inFolder || ui.busy}
          onClick={() => controller.toggleReading()}
        >
          {t.overlay.magnifier}
        </Button>
        <Button size="small" pressed={reader} disabled={!inFolder} onClick={() => onReader(!reader)}>
          {t.overlay.reader}
        </Button>
      </div>

      {/* Drawers and folders for the keyboard and for screen readers: Tab walks through
          them, focus acts like the pointer, Enter opens. */}
      <ul className={s.keyList} aria-label={t.overlay.listAria} data-clip-ok="true">
        {DRAWER_ORDER.map((id) => (
          <li key={id}>
            <button
              type="button"
              data-key-drawer={id}
              aria-expanded={ui.drawer === id}
              onFocus={() => controller.peek(id)}
              onBlur={() => controller.peek(null)}
              onClick={() => void controller.openDrawer(id)}
            >
              {t.drawerCount(t.drawers[id], files.filter((entry) => entry.drawer === id).length)}
            </button>
          </li>
        ))}
        {ui.phase === 'drawer' &&
          drawerFiles.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                data-key-folder={entry.id}
                onFocus={() => controller.hoverFolder(entry.id)}
                onClick={() => void controller.openFolder(entry.id)}
              >
                {t.overlay.folderAria(entry.id, entry.title)}
              </button>
            </li>
          ))}
      </ul>

      {ui.tooltip && hovered && ui.phase === 'drawer' && (
        <div
          className={cx(s.tooltip, ui.tooltip.side === 'left' && s.tooltipLeft)}
          role="tooltip"
          data-side={ui.tooltip.side}
          style={{
            left: ui.tooltip.x,
            top: ui.tooltip.y,
            maxWidth: Math.max(140, Math.min(280, ui.tooltip.room)),
          }}
        >
          <strong>{hovered.id}</strong>
          <span>{hovered.title}</span>
          <span>
            {t.tooltip.opened(fmtDate(hovered.openedAt))} · {t.tooltip.status[hovered.status]}
          </span>
        </div>
      )}

      <div className={s.footer}>
        {tips && (
          <p className={s.tips}>
            {ui.phase === 'overview' ? t.overlay.openDrawerFirst : t.overlay.tips}
            <button type="button" aria-label={t.overlay.tipsHide} onClick={onHideTips}>
              ×
            </button>
          </p>
        )}
        {inFolder && file?.hasReplay && (
          <Button size="small" className={s.replay} data-replay-button onClick={() => void replayFor(file)}>
            {t.overlay.replay}
          </Button>
        )}
        {inFolder && (
          <Button size="small" disabled={ui.busy} onClick={() => void controller.closeFolder()}>
            {t.overlay.putBack}
          </Button>
        )}
      </div>

      {reader && file && (
        <section className={s.reader} aria-label={t.overlay.reader}>
          <header>
            <Button
              size="small"
              sound={null}
              disabled={ui.page <= 0}
              onClick={() => controller.goToPage(ui.page - 1)}
            >
              {t.overlay.prev}
            </Button>
            <span>{t.crumbs.page(ui.page + 1, total)}</span>
            <Button
              size="small"
              sound={null}
              disabled={ui.page >= total - 1}
              onClick={() => controller.goToPage(ui.page + 1)}
            >
              {t.overlay.next}
            </Button>
            <Button size="small" onClick={() => onReader(false)}>
              {t.overlay.readerClose}
            </Button>
          </header>
          <div className={s.readerBody} tabIndex={0}>
            <PageText file={file} index={ui.page} />
          </div>
        </section>
      )}

      {lost && <p className={s.notice}>{t.fallback.restoring}</p>}
    </div>
  );
}

async function leaveTo(controller: ArchiveController, level: 'overview' | 'drawer'): Promise<void> {
  if (controller.ui.phase === 'folder') await controller.closeFolder();
  if (level === 'overview' && controller.ui.phase === 'drawer') await controller.closeDrawer();
}

export default function Archive({ windowId, params }: AppWindowProps) {
  const frame = useFrame();
  const theme = useTheme();
  const quality = usePrefsStore((prefs) => prefs.quality);
  const setQuality = usePrefsStore((prefs) => prefs.setQuality);
  const forcedLevel = useMemo(() => levelFromQuery(window.location.search), []);
  const resolved = useMemo(
    () => resolveQuality(quality, detectCapabilities(), forcedLevel),
    [quality, forcedLevel],
  );
  // (Opus 5.5) Auto quality (PLAN 12.8), the same rules as in REPLAY.exe.
  const cap = useSessionCap('archive');
  const level = forcedLevel
    ? resolved.level
    : capLevel(resolved.level, resolved.auto || cap === 'off' ? cap : null);
  const meter = useMemo<MeterMode>(
    () => ({ auto: resolved.auto && !forcedLevel, loadTest: !forcedLevel }),
    [resolved.auto, forcedLevel],
  );
  const archive = useQuery(
    'archive',
    (provider) => provider.listArchive(),
    (list) => list.length === 0,
  );
  const files = archive.data;
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [tips, setTips] = useState(true);
  const [reader, setReader] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const controller = useMemo(
    () =>
      files
        ? new ArchiveController({
            files,
            loadFile: (id) => getProvider().getArchiveFile(id),
            requestPin: (drawer: DrawerId) =>
              requestPin(drawer === 'lockdown' ? t.pin.lockdown : t.pin.personen),
            play,
            prepare: () => ensurePageFonts(useThemeStore.getState().theme),
          })
        : null,
    [files],
  );
  useEffect(() => () => controller?.dispose(), [controller]);
  // Handle for the checks (development only), like `window.__vault`.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || !controller) return;
    const host = window as unknown as { __archive?: ArchiveController };
    host.__archive = controller;
    return () => {
      if (host.__archive === controller) delete host.__archive;
    };
  }, [controller]);
  const ui = useStore(controller?.store ?? fallbackStore, (state) => state);
  const file = ui.file;

  /** Search of the toolbar: one hit opens its drawer and lets the folder glow. */
  const runSearch = (query: string, open = false): void => {
    if (!files || !controller) return;
    const hits = matchArchive(files, query);
    const hit = hits[0];
    if (!hit) {
      setMessage(t.toolbar.notFound);
      setShake((value) => value + 1);
      play('error');
      return;
    }
    if (hits.length > 1) {
      setMessage(t.toolbar.hits(hits.length));
      return;
    }
    setMessage(null);
    setReader(false);
    if (open) void controller.openFile(hit.id);
    else void controller.highlight(hit.id);
  };

  // Deep links from other windows: ?case opens a file, ?q runs a search.
  const handled = useRef('');
  useEffect(() => {
    if (!controller || !files) return;
    const key = `${params.case ?? ''}|${params.q ?? ''}`;
    if (key === '|' || handled.current === key) return;
    handled.current = key;
    if (params.case) void controller.openFile(params.case);
    else if (params.q) {
      const hits = matchArchive(files, params.q);
      const hit = hits[0];
      if (hits.length === 1 && hit) void controller.highlight(hit.id);
    }
  }, [controller, files, params.case, params.q]);

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    // Enter on a glowing hit opens it.
    if (ui.highlight && matchArchive(files ?? [], search).some((hit) => hit.id === ui.highlight)) {
      void controller?.openFolder(ui.highlight);
      return;
    }
    runSearch(search);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!controller || event.defaultPrevented || !event.target) return;
    const typing = isTyping(event.target);
    if (event.key === '/' && !typing) {
      event.preventDefault();
      rootRef.current
        ?.closest('[data-window]')
        ?.querySelector<HTMLInputElement>('[data-archive-search]')
        ?.focus();
      return;
    }
    if (event.key === 'Escape') {
      if (typing) {
        rootRef.current?.focus();
        return;
      }
      if (reader) setReader(false);
      else controller.back();
      event.preventDefault();
      return;
    }
    if (typing || reader) return;
    const state = controller.ui;
    if (state.phase === 'folder') {
      if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'PageDown') {
        event.preventDefault();
        controller.flip(1);
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        controller.flip(-1);
      }
      return;
    }
    if (event.target instanceof HTMLButtonElement && (event.key === 'Enter' || event.key === ' ')) return;
    if (state.phase === 'drawer' && files) {
      const list = files.filter((entry) => entry.drawer === state.drawer);
      const current = list.findIndex((entry) => entry.id === (state.hover ?? state.highlight));
      const step =
        event.key === 'ArrowRight' || event.key === 'ArrowDown'
          ? 1
          : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
            ? -1
            : 0;
      if (step !== 0) {
        event.preventDefault();
        const next =
          list[
            Math.min(
              list.length - 1,
              Math.max(0, current < 0 ? (step > 0 ? 0 : list.length - 1) : current + step),
            )
          ];
        if (next) controller.hoverFolder(next.id);
      } else if (event.key === 'Enter') {
        const target = state.hover ?? state.highlight;
        if (target) {
          event.preventDefault();
          void controller.openFolder(target);
        }
      }
      return;
    }
    if (state.phase === 'overview') {
      const current = state.peek ? DRAWER_ORDER.indexOf(state.peek) : -1;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const next = DRAWER_ORDER[Math.min(DRAWER_ORDER.length - 1, Math.max(0, current + step))];
        if (next) controller.peek(next);
      } else if (event.key === 'Enter' && state.peek) {
        event.preventDefault();
        void controller.openDrawer(state.peek);
      }
    }
  };

  // A list entry that had the focus disappears with its phase: the keys stay in the window.
  const phase = ui.phase;
  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body) rootRef.current?.focus({ preventScroll: true });
  }, [phase]);

  // Keys work in the whole window: toolbar and menu are siblings of the scene.
  const keyRef = useRef(onKeyDown);
  useEffect(() => {
    keyRef.current = onKeyDown;
  });
  const mounted = Boolean(files);
  useEffect(() => {
    const host = rootRef.current?.closest('[data-window]');
    if (!host) return;
    const listener = (event: Event): void => keyRef.current(event as KeyboardEvent);
    host.addEventListener('keydown', listener);
    return () => host.removeEventListener('keydown', listener);
    // The frame mounts the scene root only once the list of files is there.
  }, [mounted]);

  const drawerOptions = [
    { value: 'none' as const, label: t.toolbar.yearNone },
    ...DRAWER_ORDER.map((id) => ({ value: id, label: t.drawers[id] })),
  ];
  const qualityName = level === 'off' ? t.quality.off : t.quality[level];
  const inFolder = ui.phase === 'folder' && Boolean(file);

  const menus = [
    {
      id: 'file',
      label: t.menu.file,
      items: [
        {
          id: 'export',
          label: t.menu.exportPdf,
          disabled: !file,
          onSelect: () => file && exportFile(file),
        },
        {
          id: 'putBack',
          label: t.menu.closeFolder,
          disabled: !inFolder,
          onSelect: () => void controller?.closeFolder(),
        },
        { id: 'sep', separator: true },
        { id: 'close', label: t.menu.closeWindow, onSelect: frame.onClose },
      ],
    },
    {
      id: 'view',
      label: t.menu.view,
      items: [
        {
          id: 'overview',
          label: t.menu.overview,
          disabled: ui.phase === 'overview' || level === 'off',
          onSelect: () => controller && void leaveTo(controller, 'overview'),
        },
        {
          id: 'magnifier',
          label: t.menu.magnifier,
          checked: ui.reading,
          disabled: !inFolder,
          onSelect: () => controller?.toggleReading(),
        },
        {
          id: 'reader',
          label: t.menu.reader,
          checked: reader,
          disabled: !inFolder,
          onSelect: () => setReader((on) => !on),
        },
        { id: 'tips', label: t.menu.tips, checked: tips, onSelect: () => setTips((on) => !on) },
        { id: 'sep', separator: true },
        {
          id: 'quality',
          label: t.menu.quality,
          children: QUALITY_LEVELS.map((value: Quality) => ({
            id: value,
            label: t.quality[value],
            checked: quality === value,
            onSelect: () => setQuality(value),
          })),
        },
      ],
    },
    {
      id: 'help',
      label: t.menu.help,
      items: [
        {
          id: 'keys',
          label: t.menu.keys,
          onSelect: () =>
            void showPanel({
              title: t.keys.title,
              render: () => (
                <table className={s.keys}>
                  <tbody>
                    {t.keys.rows.map(([key, text]) => (
                      <tr key={key}>
                        <th scope="row">
                          <kbd>{key}</kbd>
                        </th>
                        <td>{text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ),
            }),
        },
        { id: 'about', label: t.menu.about, onSelect: () => void showInfo(t.about, t.menu.about) },
      ],
    },
  ];

  const toolbar = (
    <form className={s.toolbar} onSubmit={onSubmit} role="search">
      <Button
        type="button"
        size="small"
        disabled={ui.phase === 'overview' || ui.busy || level === 'off'}
        onClick={() => controller?.back()}
      >
        {t.toolbar.back}
      </Button>
      <Select
        label={t.toolbar.year}
        value={ui.drawer ?? 'none'}
        options={drawerOptions}
        width={150}
        disabled={level === 'off'}
        onChange={(value) => {
          if (!controller) return;
          if (value === 'none') void leaveTo(controller, 'overview');
          else void controller.openDrawer(value);
        }}
      />
      <span key={shake} className={cx(s.search, shake > 0 && message === t.toolbar.notFound && s.shake)}>
        <TextField
          data-archive-search
          label={t.toolbar.search}
          inline
          mono
          width={264}
          placeholder={t.toolbar.searchHint}
          value={search}
          invalid={message === t.toolbar.notFound}
          onChange={(value) => {
            setSearch(value);
            setMessage(null);
          }}
        />
      </span>
      <Button type="submit" size="small" disabled={level === 'off'}>
        {t.toolbar.searchGo}
      </Button>
      <span className={s.message} role="status" aria-live="polite">
        {message}
      </span>
    </form>
  );

  const status = [
    file ? file.id : t.status.none,
    file
      ? `${t.crumbs.page(ui.page + 1, file.pages.length)}: ${pageTitle(file.pages[ui.page] ?? file.pages[0]!)}`
      : ui.drawer
        ? t.status.drawer(t.drawers[ui.drawer])
        : '',
    t.status.theme(de.themes[theme]),
    t.status.quality(resolved.auto ? `${t.quality.auto} (${qualityName})` : qualityName),
  ];

  return (
    <AppFrame
      scroll={false}
      state={archive.state}
      onRetry={archive.reload}
      menuBar={<MenuBar menus={menus} />}
      toolbar={level === 'off' ? undefined : toolbar}
      status={status}
    >
      <div
        ref={rootRef}
        className={s.root}
        tabIndex={-1}
        data-archive-level={level}
        onPointerDown={(event) => {
          // A click into the scene takes the keyboard along.
          if (
            !(event.target instanceof HTMLElement) ||
            !event.target.closest('button, input, [tabindex="0"]')
          ) {
            rootRef.current?.focus({ preventScroll: true });
          }
        }}
      >
        {files && controller && level !== 'off' && (
          <Scene
            controller={controller}
            files={files}
            windowId={windowId}
            level={level}
            meter={meter}
            search={search}
            tips={tips}
            onHideTips={() => setTips(false)}
            reader={reader && inFolder}
            onReader={setReader}
          />
        )}
        {files && level === 'off' && <FallbackList files={files} />}
      </div>
    </AppFrame>
  );
}

/** Stands in for the controller store while the list of files is loading. */
const fallbackStore = {
  getState: () => EMPTY_UI,
  getInitialState: () => EMPTY_UI,
  subscribe: () => () => undefined,
  setState: () => undefined,
};
