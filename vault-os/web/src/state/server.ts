// The state of the mock server (PLAN 9.14). It is global: the panel changes it, and the
// live lists of other windows and the tray follow it.
import { create } from 'zustand';
import { getProvider } from '@/data/current';
import { METRIC_POINTS, METRIC_STEP_MS, nextMetric } from '@/data/mock/server';
import type {
  ConsoleLevel,
  ConsoleTemplate,
  MetricPoint,
  Schedule,
  ServerInfo,
  ServerStatus,
} from '@/data/types';
import { de } from '@/i18n/de';
import { liveNow } from '@/os/clock';
import { logAudit } from './audit';
import { runCommand } from './commands';
import { dueSchedules, scheduleRows, useJobsStore } from './jobs';
import { rejoin, useModerationStore } from './moderation';
import { useSystemStore } from './system';

export interface ConsoleLine {
  id: number;
  at: number;
  level: ConsoleLevel;
  text: string;
}

export const MAX_CONSOLE_LINES = 500;

interface ServerState {
  status: ServerStatus;
  info: ServerInfo | null;
  /** Mock time at which the current run of the server started. */
  bootAt: number;
  lines: ConsoleLine[];
  metrics: MetricPoint[];
  paused: boolean;
  hydrate: () => Promise<void>;
  stop: () => void;
  start: () => void;
  restart: () => void;
  kill: () => void;
  command: (text: string) => void;
  /** (Opus 5.6) A player is no longer online (kick, ban). */
  leave: (name: string) => void;
  /** Stops the server, waits, and starts it again when it was running (backup restored). */
  cycle: () => void;
  clear: () => void;
  setPaused: (paused: boolean) => void;
  push: (level: ConsoleLevel, text: string) => void;
}

let lineId = 0;
let hydrating: Promise<void> | null = null;
let sequence = 0;
/** Everybody who was online when the preview started; they come back after a restart. */
let regulars: readonly string[] = [];
let seed = 0x1f2e3d4c;
/** Small generator for the live pool; the mock clock decides when, this decides what. */
const random = (): number => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function fill(template: ConsoleTemplate, online: readonly string[]): string {
  return template.text
    .replace(/\{p\}/g, () => online[Math.floor(random() * online.length)] ?? '')
    .replace(/\{n\}/g, () => String(1 + Math.floor(random() * 9)));
}

function pickTemplate(templates: readonly ConsoleTemplate[]): ConsoleTemplate | undefined {
  const total = templates.reduce((sum, template) => sum + template.weight, 0);
  let roll = random() * total;
  for (const template of templates) {
    roll -= template.weight;
    if (roll <= 0) return template;
  }
  return templates[0];
}

const isLive = (status: ServerStatus): boolean => status === 'online';

/** True while players can be online. */
export const serverIsUp = (status: ServerStatus): boolean => status === 'online' || status === 'stopping';

export const useServerStore = create<ServerState>((set, get) => {
  const push = (level: ConsoleLevel, text: string): void => {
    lineId += 1;
    const next: ConsoleLine = { id: lineId, at: liveNow(), level, text };
    set((state) => ({ lines: [...state.lines, next].slice(-MAX_CONSOLE_LINES) }));
  };

  /** Plays console lines one after the other and then sets the final status. */
  const run = (steps: Array<[level: ConsoleLevel, text: string]>, stepMs: number, done: () => void): void => {
    sequence += 1;
    const token = sequence;
    steps.forEach(([level, text], i) => {
      window.setTimeout(
        () => {
          if (token === sequence) push(level, text);
        },
        stepMs * (i + 1),
      );
    });
    window.setTimeout(
      () => {
        if (token === sequence) done();
      },
      stepMs * (steps.length + 1),
    );
  };

  const scheduleLine = (): void => {
    window.setTimeout(
      () => {
        const state = get();
        if (isLive(state.status) && !state.paused && state.info) {
          const template = pickTemplate(state.info.templates);
          if (template) push(template.level, fill(template, state.info.online));
        }
        scheduleLine();
      },
      1000 + random() * 3000,
    );
  };

  const scheduleMetric = (): void => {
    window.setInterval(() => {
      const state = get();
      const previous = state.metrics[state.metrics.length - 1] ?? null;
      const time = liveNow();
      const point: MetricPoint = isLive(state.status)
        ? { ...nextMetric(previous, time, random), players: state.info?.online.length ?? 0 }
        : { at: time, cpu: 0, ramMb: 0, tps: 0, players: 0, netInKb: 0, netOutKb: 0, chunks: 0, entities: 0 };
      set({ metrics: [...state.metrics, point].slice(-METRIC_POINTS) });
    }, METRIC_STEP_MS);
  };

  /** (Opus 5.6) Runs the schedules whose time has come since the last look. */
  let schedules: Schedule[] = [];
  const scheduleJobs = (): void => {
    let last = liveNow();
    window.setInterval(() => {
      const from = last;
      last = liveNow();
      for (const row of dueSchedules(scheduleRows(schedules, useJobsStore.getState()), from, last)) {
        const names = de.panel.schedules;
        push('plugin', names.runs(names[row.task]));
        if (row.task === 'backup') push('info', names.backupMade(useJobsStore.getState().addBackup('auto')));
        else if (row.task === 'cleanup') push('plugin', names.cleaned);
        else if (row.task === 'restart') get().restart();
        else get().command(row.command ?? '');
      }
    }, METRIC_STEP_MS);
  };

  const t = de.panel.lines;

  const startSteps = (): Array<[ConsoleLevel, string]> => [
    ['info', t.starting(get().info?.version ?? '')],
    ['info', t.loadingProperties],
    ['info', t.preparingLevel],
    ['info', t.preparingSpawn(42)],
    ['info', t.preparingSpawn(87)],
    ['plugin', t.pluginEnabled],
    ['info', t.done],
  ];
  const stopSteps: Array<[ConsoleLevel, string]> = [
    ['info', t.stopping],
    ['info', t.savingPlayers],
    ['info', t.savingWorlds],
    ['plugin', t.pluginDisabled],
    ['info', t.closing],
  ];

  const boot = (): void => {
    set({ status: 'starting' });
    run(startSteps(), 520, () => {
      const { banned } = useModerationStore.getState();
      const online = rejoin(regulars, banned);
      useModerationStore.setState((s) => ({
        gone: Object.fromEntries(Object.entries(s.gone).filter(([name]) => banned[name])),
      }));
      set((s) => ({ status: 'online', bootAt: liveNow(), info: s.info && { ...s.info, online } }));
    });
  };

  return {
    status: 'online',
    info: null,
    bootAt: 0,
    lines: [],
    metrics: [],
    paused: false,
    push,
    hydrate: () => {
      hydrating ??= (async () => {
        const provider = getProvider();
        const [info, metrics, fixed] = await Promise.all([
          provider.getServerInfo(),
          provider.getMetricHistory(),
          provider.listSchedules(),
        ]);
        regulars = info.online;
        schedules = fixed;
        const lines = info.history.map((row) => {
          lineId += 1;
          return { id: lineId, ...row };
        });
        set({ info, metrics, lines, bootAt: provider.now() - info.uptimeMs });
        scheduleLine();
        scheduleMetric();
        scheduleJobs();
      })();
      return hydrating;
    },
    stop: () => {
      if (get().status !== 'online') return;
      logAudit(de.audit.serverStop);
      set({ status: 'stopping' });
      run(stopSteps, 480, () => set({ status: 'offline' }));
    },
    start: () => {
      const { status } = get();
      if (status !== 'offline' && status !== 'crashed') return;
      logAudit(de.audit.serverStart);
      boot();
    },
    restart: () => {
      if (get().status !== 'online') return;
      logAudit(de.audit.serverRestart);
      set({ status: 'stopping' });
      run(stopSteps, 480, () => {
        set({ status: 'offline' });
        window.setTimeout(boot, 600);
      });
    },
    cycle: () => {
      if (get().status !== 'online') return;
      set({ status: 'stopping' });
      run(stopSteps, 260, () => {
        set({ status: 'offline' });
        window.setTimeout(boot, 1200);
      });
    },
    leave: (name) =>
      set((s) =>
        s.info ? { info: { ...s.info, online: s.info.online.filter((other) => other !== name) } } : s,
      ),
    kill: () => {
      const { status } = get();
      if (status === 'offline' || status === 'crashed') return;
      logAudit(de.audit.serverKill);
      sequence += 1;
      push('error', t.killed);
      set({ status: 'crashed' });
    },
    command: (text) => {
      const command = text.trim();
      if (!command) return;
      push('input', `> ${command}`);
      // (Opus 5.5) Easter egg of PLAN 9.23: `crash` shows the blue screen.
      if (command.toLowerCase() === 'crash') {
        push('error', de.bluescreen.consoleHint);
        window.setTimeout(() => useSystemStore.getState().crash(), 700);
        return;
      }
      window.setTimeout(
        () => {
          if (!isLive(get().status)) {
            push('warn', t.notRunning);
            return;
          }
          void runCommand(command);
        },
        200 + random() * 200,
      );
    },
    clear: () => set({ lines: [] }),
    setPaused: (paused) => set({ paused }),
  };
});
