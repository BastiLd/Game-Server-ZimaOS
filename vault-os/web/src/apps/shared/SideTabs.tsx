'use client';

import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Button, cx, Panel } from '@/ui';
import s from './shared.module.css';

export interface SideTab {
  id: string;
  label: string;
  content: ReactNode;
  /** When true the page manages its own scrolling (console, file lists). */
  flush?: boolean;
}

/** A vertical tab list with its page on the right (PLAN 9.14, 9.20: "Reiter links"). */
export function SideTabs({
  tabs,
  value,
  onChange,
  label,
  width = 150,
  testId,
}: {
  tabs: SideTab[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  width?: number;
  testId?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const current = tabs.find((tab) => tab.id === value) ?? tabs[0];
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((tab) => tab.id === current?.id);
    let next = index;
    if (event.key === 'ArrowDown') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    onChange(tab.id);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div className={s.sideLayout} data-side-tabs={testId}>
      <div
        ref={listRef}
        className={s.sideList}
        style={{ minWidth: width }}
        role="tablist"
        aria-orientation="vertical"
        aria-label={label}
        onKeyDown={onKeyDown}
      >
        {tabs.map((tab) => {
          const selected = tab.id === current?.id;
          return (
            <Button
              key={tab.id}
              role="tab"
              className={s.sideTab}
              aria-selected={selected}
              pressed={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              data-side-tab={tab.id}
            >
              {tab.label}
            </Button>
          );
        })}
      </div>
      <Panel variant="raised" flush className={s.sidePanel} role="tabpanel" aria-label={current?.label}>
        <div
          key={current?.id}
          className={cx(current?.flush ? s.sideFlush : s.sideScroll)}
          data-side-page={current?.id}
        >
          {current?.content}
        </div>
      </Panel>
    </div>
  );
}
