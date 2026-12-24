'use client';

import { useState } from 'react';
import { useQuery } from '@/data';
import { de } from '@/i18n/de';
import { showPanel } from '@/os/dialogs';
import {
  SCHEDULE_DAYS,
  SCHEDULE_TASKS,
  scheduleRows,
  useJobsStore,
  type ScheduleDays,
  type ScheduleTask,
} from '@/state/jobs';
import { Button, Checkbox, Select, Table, TextField } from '@/ui';
import s from './panel.module.css';

const t = de.panel.schedules;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The form behind "Neu". */
function NewSchedule({ close }: { close: () => void }) {
  const fixed = useQuery('schedules', (p) => p.listSchedules());
  const [task, setTask] = useState<ScheduleTask>('backup');
  const [time, setTime] = useState('06:00');
  const [days, setDays] = useState<ScheduleDays>('daily');
  const [command, setCommand] = useState('');
  const text = command.trim().replace(/^\//, '');
  const taken = scheduleRows(fixed.data ?? [], useJobsStore.getState()).some(
    (row) =>
      row.task === task &&
      row.time === time &&
      row.days === days &&
      (row.command ?? '') === (task === 'command' ? text : ''),
  );
  const problem = !TIME.test(time) ? t.timeInvalid : taken ? t.taken : '';
  return (
    <form
      className={s.scheduleForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (problem || (task === 'command' && !text)) return;
        useJobsStore
          .getState()
          .addSchedule({ task, time, days, ...(task === 'command' ? { command: text } : {}) });
        close();
      }}
    >
      <Select
        label={t.task}
        value={task}
        options={SCHEDULE_TASKS.map((id) => ({ value: id, label: t[id] }))}
        onChange={setTask}
        width={200}
      />
      {task === 'command' ? (
        <TextField
          label={t.commandLabel}
          block
          mono
          autoFocus
          maxLength={120}
          value={command}
          onChange={setCommand}
          placeholder={t.commandPlaceholder}
          data-schedule-command="true"
        />
      ) : null}
      <div className={s.scheduleWhen}>
        <TextField
          label={t.time}
          mono
          width={90}
          maxLength={5}
          value={time}
          onChange={setTime}
          invalid={!TIME.test(time)}
          placeholder="03:00"
          data-schedule-time="true"
        />
        <Select
          label={t.day}
          value={days}
          options={SCHEDULE_DAYS.map((id) => ({ value: id, label: t.days[id] }))}
          onChange={setDays}
          width={150}
        />
      </div>
      <p className={s.scheduleProblem} role="alert">
        {problem}
      </p>
      <div className={s.scheduleButtons}>
        <Button
          type="submit"
          disabled={problem !== '' || (task === 'command' && !text)}
          data-schedule-save="true"
        >
          {t.save}
        </Button>
        <Button onClick={close}>{de.common.cancel}</Button>
      </div>
    </form>
  );
}

/** Zeitpläne: the three of the server and the own ones. (Opus 5.6) They run when their time comes. */
export function SchedulesPage() {
  const list = useQuery('schedules', (p) => p.listSchedules());
  const { switched, added, toggle, removeSchedule } = useJobsStore();
  if (list.state === 'loading') return <p className={s.hint}>{de.common.loading}</p>;
  return (
    <div className={s.schedules}>
      <Table
        head={[t.active, t.task, t.time, t.note, '']}
        rows={scheduleRows(list.data ?? [], { switched, added }).map((row) => [
          <Checkbox
            key="on"
            label={<span className={s.srOnly}>{t.switchAria(t[row.task])}</span>}
            checked={row.enabled}
            onChange={(on) => toggle(row.id, on)}
            data-schedule={row.id}
          />,
          t[row.task],
          <span key="t">
            <code>{row.time}</code> {t.days[row.days]}
          </span>,
          row.task === 'command' ? (
            <code key="c">{row.command}</code>
          ) : row.own ? (
            t.notes.own
          ) : (
            t.notes[row.task]
          ),
          row.own ? (
            <Button
              key="r"
              size="small"
              aria-label={t.removeAria(t[row.task], row.time)}
              onClick={() => removeSchedule(row.id)}
              data-schedule-remove={row.id}
            >
              {t.remove}
            </Button>
          ) : null,
        ])}
      />
      <div className={s.consoleBar}>
        <Button
          onClick={() =>
            void showPanel({
              title: t.addTitle,
              icon: 'panel',
              width: 340,
              testId: 'schedule',
              render: (close) => <NewSchedule close={() => close()} />,
            })
          }
          data-schedule-add="true"
        >
          {t.add}
        </Button>
      </div>
    </div>
  );
}
