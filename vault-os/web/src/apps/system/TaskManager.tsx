'use client';

import { useEffect, useState } from 'react';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { useOsStore, type WindowState } from '@/os/store';
import { frameStats } from '@/theme/gfx/registry';
import { Button, Icon, ListView, Panel, Tabs, Toolbar } from '@/ui';
import { LineChart, type ChartPoint } from '../shared/LineChart';
import { getApp, type AppId, type AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.taskmgr;
const HISTORY = 60;
/** Draw-call budgets of PLAN 3 at quality Hoch; the 3D load is the share of the budget in use. */
const BUDGET = { archive: 120, replay: 250 } as const;
const HEAVY: ReadonlySet<AppId> = new Set(['archive', 'replay']);

/** Stable mock memory per program: 3D windows are heavy, the rest light. */
function memoryOf(appId: AppId): number {
  const seed = [...appId].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return HEAVY.has(appId) ? 220 + (seed % 140) : 14 + (seed % 46);
}

interface Sample {
  cpu: number;
  ram: number;
  fps: number;
  gpu: number;
}

/** Collects one sample per second: CPU and memory from the open windows (mock), frames measured. */
function useSamples(windows: readonly WindowState[]): ChartPoint[][] {
  const [history, setHistory] = useState<Array<Sample & { at: number }>>([]);
  useEffect(() => {
    let frames = 0;
    let raf = 0;
    const count = () => {
      frames += 1;
      raf = window.requestAnimationFrame(count);
    };
    raf = window.requestAnimationFrame(count);
    let tick = 0;
    const timer = window.setInterval(() => {
      tick += 1;
      const open = useOsStore.getState().windows;
      const heavy = open.filter((win) => HEAVY.has(win.appId) && !win.minimized).length;
      const wobble = Math.sin(tick * 0.9) * 3 + Math.sin(tick * 0.37) * 2;
      const stats = frameStats();
      const gpu = Math.max(
        0,
        ...(['archive', 'replay'] as const).map((kind) =>
          stats[kind] ? Math.min(100, (stats[kind].calls / BUDGET[kind]) * 100) : 0,
        ),
      );
      const sample: Sample & { at: number } = {
        at: Date.now(),
        cpu: Math.min(100, Math.max(2, 6 + open.length * 3 + heavy * 22 + wobble)),
        ram: 320 + open.reduce((sum, win) => sum + memoryOf(win.appId), 0),
        fps: frames,
        gpu,
      };
      frames = 0;
      setHistory((list) => [...list.slice(-(HISTORY - 1)), sample]);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [windows.length]);
  return (['cpu', 'ram', 'fps', 'gpu'] as const).map((key) =>
    history.map((row) => ({ at: row.at, value: row[key] })),
  );
}

/** TASK-MANAGER (PLAN 9.23): open windows with status and memory, plus four short performance charts. (Opus 5.5) */
export default function TaskManager(_props: AppWindowProps) {
  const windows = useOsStore((os) => os.windows);
  const [selected, setSelected] = useState<string | null>(null);
  const [cpu = [], ram = [], fps = [], gpu = []] = useSamples(windows);
  const current = windows.find((win) => win.id === selected) ?? null;

  const end = () => {
    if (!current) return;
    useOsStore.getState().closeWindow(current.id);
    setSelected(null);
  };

  return (
    <AppFrame status={[t.count(windows.length)]} scroll={false}>
      <div className={s.fill}>
        <Tabs
          className={s.grow}
          tabs={[
            {
              id: 'apps',
              label: t.apps,
              content: (
                <div className={s.fill} style={{ padding: 0 }}>
                  <ListView<WindowState>
                    className={s.grow}
                    aria-label={t.listAria}
                    emptyText={t.none}
                    rows={[...windows]}
                    rowKey={(row) => row.id}
                    selectedKey={selected}
                    onSelect={(row) => setSelected(row.id)}
                    onActivate={(row) => useOsStore.getState().restoreWindow(row.id)}
                    columns={[
                      {
                        key: 'task',
                        title: t.columns.task,
                        render: (row) => (
                          <span className={s.nameCell} data-task-row={row.appId}>
                            <Icon name={getApp(row.appId).icon} size={16} />
                            {getApp(row.appId).title}
                          </span>
                        ),
                      },
                      {
                        key: 'status',
                        title: t.columns.status,
                        render: (row) => (row.minimized ? t.minimized : t.running),
                      },
                      {
                        key: 'memory',
                        title: t.columns.memory,
                        align: 'right',
                        render: (row) => t.memory(memoryOf(row.appId)),
                      },
                    ]}
                  />
                  <Toolbar>
                    <span className={s.spacer} />
                    <Button
                      disabled={!current}
                      onClick={() => current && useOsStore.getState().restoreWindow(current.id)}
                    >
                      {t.switchTo}
                    </Button>
                    <Button disabled={!current} onClick={end} data-task-end="true">
                      {t.end}
                    </Button>
                  </Toolbar>
                </div>
              ),
            },
            {
              id: 'perf',
              label: t.performance,
              content: (
                <div className={s.perf} data-task-perf="true">
                  <LineChart
                    title={t.cpu}
                    points={cpu}
                    min={0}
                    max={100}
                    color="var(--chart-1)"
                    format={t.percent}
                    testId="task-cpu"
                  />
                  <LineChart
                    title={t.ram}
                    points={ram}
                    min={0}
                    max={2048}
                    color="var(--chart-2)"
                    format={t.mb}
                    testId="task-ram"
                  />
                  <LineChart
                    title={t.fps}
                    points={fps}
                    min={0}
                    max={70}
                    color="var(--chart-3)"
                    format={t.fpsValue}
                    testId="task-fps"
                  />
                  <LineChart
                    title={t.gpu}
                    points={gpu}
                    min={0}
                    max={100}
                    color="var(--chart-4)"
                    format={t.percent}
                    testId="task-gpu"
                  />
                  <Panel variant="sunken" style={{ gridColumn: '1 / -1', padding: 6 }}>
                    <span className={s.dim}>{t.mock}</span>
                  </Panel>
                </div>
              ),
            },
          ]}
        />
      </div>
    </AppFrame>
  );
}
