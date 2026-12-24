'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
} from 'react';
import { play, type SoundId } from '@/audio/engine';
import { cx } from './cx';
import { GlyphDot, GlyphDown, GlyphUp, GlyphX } from './glyphs';
import { Popup } from './popup';
import s from './ui.module.css';

// ---- Button ---------------------------------------------------------------------
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** The default button of a dialog gets an extra frame. */
  isDefault?: boolean;
  /** Stays visually pressed (toggle buttons, active task). */
  pressed?: boolean;
  size?: 'normal' | 'small' | 'icon';
  danger?: boolean;
  /** Sound on click; null for silent buttons. */
  sound?: SoundId | null;
}

export function Button({
  isDefault,
  pressed,
  size = 'normal',
  danger,
  sound = 'click',
  className,
  children,
  onClick,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        s.skin,
        s.button,
        isDefault && s.btnDefault,
        pressed && s.pressed,
        size === 'small' && s.btnSmall,
        size === 'icon' && s.btnIcon,
        danger && s.btnDanger,
        className,
      )}
      // (Opus 5.5) aria-pressed belongs to plain buttons only; a tab says aria-selected instead.
      aria-pressed={pressed === undefined || (rest.role && rest.role !== 'button') ? undefined : pressed}
      onClick={(e) => {
        if (sound) play(sound);
        onClick?.(e);
      }}
      {...rest}
    >
      <span className={s.btnLabel}>{children}</span>
    </button>
  );
}

// ---- Checkbox and Radio ------------------------------------------------------------
interface CheckProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label: ReactNode;
  onChange?: (checked: boolean) => void;
}

export function Checkbox({ label, onChange, disabled, className, ...rest }: CheckProps) {
  return (
    <label className={cx(s.check, disabled && s.checkDisabled, className)}>
      <input
        type="checkbox"
        disabled={disabled}
        onChange={(e) => {
          play('click');
          onChange?.(e.target.checked);
        }}
        {...rest}
      />
      <span className={cx(s.skin, s.box)}>
        <GlyphX />
      </span>
      <span>{label}</span>
    </label>
  );
}

export function Radio({ label, onChange, disabled, className, ...rest }: CheckProps) {
  return (
    <label className={cx(s.check, disabled && s.checkDisabled, className)}>
      <input
        type="radio"
        disabled={disabled}
        onChange={(e) => {
          play('click');
          onChange?.(e.target.checked);
        }}
        {...rest}
      />
      <span className={cx(s.skin, s.box, s.radioBox)}>
        <GlyphDot />
      </span>
      <span>{label}</span>
    </label>
  );
}

// ---- Text fields ---------------------------------------------------------------------
export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'size'> {
  label?: ReactNode;
  /** Label left of the field instead of above it. */
  inline?: boolean;
  block?: boolean;
  invalid?: boolean;
  mono?: boolean;
  width?: number | string;
  onChange?: (value: string) => void;
  /** Plays the typing sound on input (default true). */
  typeSound?: boolean;
}

export function TextField({
  label,
  inline,
  block,
  invalid,
  mono,
  width,
  onChange,
  typeSound = true,
  disabled,
  className,
  type = 'text',
  ...rest
}: TextFieldProps) {
  const field = (
    <span
      className={cx(
        s.skin,
        s.fieldWrap,
        block && s.fieldWrapBlock,
        disabled && s.fieldDisabled,
        invalid && s.fieldInvalid,
        mono && s.fieldMono,
        !label && className,
      )}
      style={width ? { width } : undefined}
    >
      <input
        className={s.field}
        type={type}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          if (typeSound) play('type');
          onChange?.(e.target.value);
        }}
        {...rest}
      />
    </span>
  );
  if (!label) return field;
  return (
    <label className={cx(s.label, inline && s.labelRow, className)}>
      <span className={s.labelText}>{label}</span>
      {field}
    </label>
  );
}

export function PasswordField(props: TextFieldProps) {
  return <TextField {...props} type="password" autoComplete="off" />;
}

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  label?: ReactNode;
  mono?: boolean;
  onChange?: (value: string) => void;
  /** Gives access to the element (selection, focus). */
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextArea({
  label,
  mono,
  onChange,
  disabled,
  className,
  rows = 3,
  ref,
  ...rest
}: TextAreaProps) {
  const field = (
    <span
      className={cx(
        s.skin,
        s.fieldWrap,
        s.fieldWrapBlock,
        s.textArea,
        disabled && s.fieldDisabled,
        mono && s.fieldMono,
        !label && className,
      )}
    >
      <textarea
        ref={ref}
        className={s.field}
        rows={rows}
        disabled={disabled}
        onChange={(e) => {
          play('type');
          onChange?.(e.target.value);
        }}
        {...rest}
      />
    </span>
  );
  if (!label) return field;
  return (
    <label className={cx(s.label, className)} style={{ display: 'flex' }}>
      <span className={s.labelText}>{label}</span>
      {field}
    </label>
  );
}

// ---- NumberStepper -------------------------------------------------------------------
export interface NumberStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: ReactNode;
  disabled?: boolean;
  width?: number | string;
  suffix?: string;
  /** Marks the field as wrong (red frame). */
  invalid?: boolean;
  /** When false, typed numbers outside min and max are passed on unchanged (the caller shows the error). */
  clampInput?: boolean;
  'aria-label'?: string;
}

export function NumberStepper({
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  label,
  disabled,
  width = 84,
  suffix,
  invalid,
  clampInput = true,
  ...rest
}: NumberStepperProps) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const bump = (dir: 1 | -1) => {
    play('click');
    onChange(clamp(Math.round((value + dir * step) * 1000) / 1000));
  };
  const field = (
    <span
      className={cx(s.skin, s.fieldWrap, disabled && s.fieldDisabled, invalid && s.fieldInvalid)}
      style={{ width }}
    >
      <input
        className={s.field}
        inputMode="numeric"
        value={suffix ? `${value}${suffix}` : String(value)}
        disabled={disabled}
        aria-label={rest['aria-label']}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          const parsed = Number(e.target.value.replace(/[^\d.-]/g, ''));
          if (Number.isFinite(parsed)) onChange(clampInput ? clamp(parsed) : parsed);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') bump(1);
          if (e.key === 'ArrowDown') bump(-1);
        }}
      />
      <span className={s.stepBtns}>
        <button
          type="button"
          className={cx(s.skin, s.stepBtn)}
          tabIndex={-1}
          disabled={disabled}
          aria-label="+"
          onClick={() => bump(1)}
        >
          <GlyphUp />
        </button>
        <button
          type="button"
          className={cx(s.skin, s.stepBtn)}
          tabIndex={-1}
          disabled={disabled}
          aria-label="−"
          onClick={() => bump(-1)}
        >
          <GlyphDown />
        </button>
      </span>
    </span>
  );
  if (!label) return field;
  return (
    <label className={cx(s.label, s.labelRow)}>
      <span className={s.labelText}>{label}</span>
      {field}
    </label>
  );
}

// ---- TimeField hh:mm:ss ---------------------------------------------------------------
const pad2 = (n: number) => String(n).padStart(2, '0');

export interface TimeFieldProps {
  /** Seconds since midnight. */
  value: number;
  onChange: (seconds: number) => void;
  label?: ReactNode;
  disabled?: boolean;
  'aria-label'?: string;
}

export function TimeField({ value, onChange, label, disabled, ...rest }: TimeFieldProps) {
  const parts = [Math.floor(value / 3600) % 24, Math.floor(value / 60) % 60, value % 60];
  const limits = [23, 59, 59];
  const names = ['hh', 'mm', 'ss'];
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const setPart = (index: number, next: number) => {
    const copy = [...parts];
    const limit = limits[index] ?? 59;
    copy[index] = ((next % (limit + 1)) + limit + 1) % (limit + 1);
    onChange((copy[0] ?? 0) * 3600 + (copy[1] ?? 0) * 60 + (copy[2] ?? 0));
  };
  const field = (
    <span
      className={cx(s.skin, s.fieldWrap, s.timeWrap, disabled && s.fieldDisabled)}
      role="group"
      aria-label={rest['aria-label']}
    >
      {parts.map((part, i) => (
        <span key={names[i]}>
          {i > 0 ? ':' : null}
          <input
            ref={(el) => {
              refs.current[i] = el;
            }}
            className={s.timeSeg}
            inputMode="numeric"
            maxLength={2}
            value={pad2(part)}
            disabled={disabled}
            aria-label={names[i]}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(-2);
              const n = Math.min(limits[i] ?? 59, Number(digits || 0));
              play('type');
              setPart(i, n);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setPart(i, part + 1);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setPart(i, part - 1);
              } else if (e.key === 'ArrowRight' || e.key === ':') {
                e.preventDefault();
                refs.current[i + 1]?.focus();
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                refs.current[i - 1]?.focus();
              }
            }}
          />
        </span>
      ))}
    </span>
  );
  if (!label) return field;
  return (
    <span className={cx(s.label, s.labelRow)}>
      <span className={s.labelText}>{label}</span>
      {field}
    </span>
  );
}

// ---- Select ---------------------------------------------------------------------------
export interface SelectOption<T extends string> {
  value: T;
  label: string;
  /** Shown greyed out and cannot be chosen. */
  disabled?: boolean;
}

export interface SelectProps<T extends string> {
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (value: T) => void;
  label?: ReactNode;
  disabled?: boolean;
  width?: number | string;
  'aria-label'?: string;
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  width,
  ...rest
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLSpanElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target) && !listRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  // (Opus 5.6) The keyboard cursor stays visible in a long list.
  useEffect(() => {
    if (open) listRef.current?.querySelector('[data-cursor]')?.scrollIntoView({ block: 'nearest' });
  }, [open, cursor]);

  const openList = () => {
    setCursor(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
  };
  const choose = (index: number) => {
    const option = options[index];
    if (option?.disabled) return;
    if (option) onChange(option.value);
    play('click');
    setOpen(false);
  };
  /** (Opus 5.6) Next option that can be chosen, or the same one at the end of the list. */
  const nextEnabled = (from: number, step: 1 | -1): number => {
    for (let i = from + step; i >= 0 && i < options.length; i += step) if (!options[i]?.disabled) return i;
    return Math.max(0, Math.min(options.length - 1, from));
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => nextEnabled(c, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => nextEnabled(c, -1));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setCursor(e.key === 'Home' ? nextEnabled(-1, 1) : nextEnabled(options.length, -1));
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(cursor);
    }
  };

  const control = (
    <span className={s.select} ref={rootRef} style={width ? { width } : undefined}>
      <button
        type="button"
        className={cx(s.skin, s.selectBtn)}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={rest['aria-label'] ?? (typeof label === 'string' ? label : undefined)}
        disabled={disabled}
        onClick={() => {
          play('click');
          if (open) setOpen(false);
          else openList();
        }}
        onKeyDown={onKey}
      >
        <span className={s.selectValue}>{current?.label ?? ''}</span>
        <span className={cx(s.skin, s.selectArrow)}>
          <GlyphDown />
        </span>
      </button>
      {open ? (
        <Popup
          kind="list"
          anchor={rootRef}
          ref={listRef}
          onDetach={() => setOpen(false)}
          className={s.selectList}
          role="listbox"
          id={listId}
          aria-label={rest['aria-label'] ?? (typeof label === 'string' ? label : undefined)}
        >
          {options.map((o, i) => (
            <div
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              data-cursor={i === cursor ? 'true' : undefined}
              className={cx(
                s.selectOpt,
                i === cursor && s.selectOptActive,
                o.disabled && s.selectOptDisabled,
              )}
              onPointerEnter={() => {
                if (!o.disabled) setCursor(i);
              }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={() => choose(i)}
            >
              {o.label}
            </div>
          ))}
        </Popup>
      ) : null}
    </span>
  );
  if (!label) return control;
  return (
    <span className={cx(s.label, s.labelRow)}>
      <span className={s.labelText}>{label}</span>
      {control}
    </span>
  );
}

// ---- Slider ------------------------------------------------------------------------------
export interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  vertical?: boolean;
  disabled?: boolean;
  width?: number | string;
  'aria-label': string;
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  vertical,
  disabled,
  width,
  ...rest
}: SliderProps) {
  return (
    <input
      type="range"
      className={cx(s.slider, vertical && s.sliderVertical)}
      style={width ? (vertical ? { height: width } : { width }) : undefined}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      aria-label={rest['aria-label']}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

// ---- ProgressBar ---------------------------------------------------------------------------
export interface ProgressBarProps {
  /** 0..100; omit for the wandering blocks of an unknown duration. */
  value?: number;
  variant?: 'blocks' | 'smooth';
  label: string;
  width?: number | string;
}

export function ProgressBar({ value, variant = 'blocks', label, width }: ProgressBarProps) {
  const known = typeof value === 'number';
  return (
    <div
      className={cx(s.skin, s.progress)}
      style={width ? { width } : undefined}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(value) : undefined}
    >
      <div className={s.progressClip}>
        {known ? (
          <div
            className={cx(s.progressFill, variant === 'blocks' && s.progressBlocks)}
            style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
          />
        ) : (
          <div className={s.progressMarquee} />
        )}
      </div>
    </div>
  );
}
