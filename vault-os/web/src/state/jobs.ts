// (Opus 5.6) Backups made by hand and the schedules of SERVER_PANEL. They hold until the page
// is reloaded; a schedule really runs when the clock of the preview reaches its time.
import { create } from 'zustand';
import { fmtDateTime } from '@/data/time';
import type { Backup, Schedule } from '@/data/types';
import { de } from '@/i18n/de';
import { liveNow } from '@/os/clock';
import { logAudit } from './audit';

export const SCHEDULE_TASKS = ['backup', 'cleanup', 'restart', 'command'] as const;
export type ScheduleTask = (typeof SCHEDULE_TASKS)[number];
export const SCHEDULE_DAYS = ['daily', 'weekdays', 'weekend', 'sunday'] as const;
export type ScheduleDays = (typeof SCHEDULE_DAYS)[number];

export interface ScheduleRow {
  id: string;
  task: ScheduleTask;
  time: string;
  days: ScheduleDays;
  enabled: boolean;
  /** For the task "command". */
  command?: string;
  /** Made by the user; only these can be removed. */
  own?: boolean;
}

interface JobsState {
  backups: Backup[];
  switched: Readonly<Record<string, boolean>>;
  added: ScheduleRow[];
  addBackup: (kind: Backup['kind']) => string;
  toggle: (id: string, on: boolean) => void;
  addSchedule: (row: Omit<ScheduleRow, 'id' | 'enabled' | 'own'>) => void;
  removeSchedule: (id: string) => void;
}

let counter = 0;

export const useJobsStore = create<JobsState>((set) => ({
  backups: [],
  switched: {},
  added: [],
  addBackup: (kind) => {
    const at = liveNow();
    const stamp = fmtDateTime(at);
    // "07.12.2026 19:20:05" becomes "2026-12-07-1920".
    const day = `${stamp.slice(6, 10)}-${stamp.slice(3, 5)}-${stamp.slice(0, 2)}-${stamp.slice(11, 13)}${stamp.slice(14, 16)}`;
    const name = `backup-${day}${kind === 'manual' ? `-${de.panel.backups.manualSuffix}` : ''}.zip`;
    set((s) => ({
      backups: [{ id: `${name}-${at}`, name, at, sizeGb: 1.84, kind, status: 'ok' }, ...s.backups],
    }));
    return name;
  },
  toggle: (id, on) => set((s) => ({ switched: { ...s.switched, [id]: on } })),
  addSchedule: (row) => {
    counter += 1;
    const own: ScheduleRow = { ...row, id: `own-${counter}`, enabled: true, own: true };
    set((s) => ({ added: [...s.added, own] }));
    logAudit(de.audit.scheduleAdded, `${de.panel.schedules[row.task]} ${row.time}`);
  },
  removeSchedule: (id) => {
    const row = useJobsStore.getState().added.find((entry) => entry.id === id);
    if (!row) return;
    set((s) => ({ added: s.added.filter((entry) => entry.id !== id) }));
    logAudit(de.audit.scheduleRemoved, `${de.panel.schedules[row.task]} ${row.time}`);
  },
}));

/** The fixed schedules of the server followed by the own ones, with their switches. */
export function scheduleRows(
  fixed: readonly Schedule[],
  { switched, added }: Pick<JobsState, 'switched' | 'added'>,
): ScheduleRow[] {
  return [
    ...fixed.map((row): ScheduleRow => ({ ...row, id: row.id, task: row.id, days: 'daily' })),
    ...added,
  ].map((row) => ({ ...row, enabled: switched[row.id] ?? row.enabled }));
}

const runsOn = (days: ScheduleDays, weekday: number): boolean =>
  days === 'daily' ||
  (days === 'sunday' && weekday === 0) ||
  (days === 'weekend' && (weekday === 0 || weekday === 6)) ||
  (days === 'weekdays' && weekday >= 1 && weekday <= 5);

/** Schedules whose time lies after `from` and not after `to` (epoch ms). */
export function dueSchedules(rows: readonly ScheduleRow[], from: number, to: number): ScheduleRow[] {
  return rows.filter((row) => {
    const [hours, minutes] = row.time.split(':').map(Number);
    const at = new Date(to);
    at.setHours(hours ?? 0, minutes ?? 0, 0, 0);
    return row.enabled && at.getTime() > from && at.getTime() <= to && runsOn(row.days, at.getDay());
  });
}
