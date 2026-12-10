'use client';

import { de } from '@/i18n/de';
import { Button } from '@/ui';
import s from './shared.module.css';

/** A switch that names its state: "An" or "Aus" (PLAN 9.21). */
export function Toggle({
  on,
  onChange,
  label,
  disabled,
  testId,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  /** Accessible name, e.g. "Vanish". */
  label: string;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <Button
      className={s.toggle}
      role="switch"
      aria-checked={on}
      aria-label={label}
      pressed={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      data-toggle={testId}
    >
      {on ? de.common.on.toUpperCase() : de.common.off.toUpperCase()}
    </Button>
  );
}
