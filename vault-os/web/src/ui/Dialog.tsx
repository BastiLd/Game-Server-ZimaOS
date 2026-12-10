'use client';

import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { de } from '@/i18n/de';
import { Button } from './controls';
import { Icon, type IconName } from './icons/Icon';
import s from './ui.module.css';
import { Window, type WindowProps } from './Window';

export type DialogKind = 'info' | 'warning' | 'error' | 'question';
export interface DialogButton {
  id: string;
  label: string;
  isDefault?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

const KIND_ICON: Record<DialogKind, IconName> = {
  info: 'info',
  warning: 'warning',
  error: 'error',
  question: 'question',
};

export interface DialogProps extends Pick<WindowProps, 'onTitlePointerDown' | 'active' | 'className'> {
  kind: DialogKind;
  title: string;
  message: ReactNode;
  detail?: ReactNode;
  /** Defaults to one OK button; question dialogs usually pass Ja, Nein, Abbrechen. */
  buttons?: DialogButton[];
  onClose?: () => void;
  style?: CSSProperties;
  children?: ReactNode;
  /** Inline dialogs (error state inside a window) do not take the focus. */
  autoFocus?: boolean;
}

/** System dialog (info, warning, error, question). Enter triggers the default button, Escape closes. */
export function Dialog({
  kind,
  title,
  message,
  detail,
  buttons,
  onClose,
  style,
  children,
  active = true,
  className,
  onTitlePointerDown,
  autoFocus = true,
}: DialogProps) {
  const textId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const list: DialogButton[] = buttons ?? [
    { id: 'ok', label: de.common.ok, isDefault: true, onClick: onClose },
  ];

  useEffect(() => {
    if (!autoFocus) return;
    const target =
      ref.current?.querySelector<HTMLButtonElement>('button[data-default="true"]') ??
      ref.current?.querySelector<HTMLButtonElement>('button');
    target?.focus({ preventScroll: true });
  }, [autoFocus]);

  return (
    <div
      ref={ref}
      style={style}
      className={className}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && onClose) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <Window
        title={title}
        dialog
        active={active}
        onClose={onClose}
        role="alertdialog"
        modal
        onTitlePointerDown={onTitlePointerDown}
        scroll={false}
        style={{ minWidth: 300, maxWidth: 460 }}
      >
        <div className={s.dialogBody}>
          <Icon name={KIND_ICON[kind]} size={32} />
          <div className={s.dialogText} id={textId}>
            {message}
            {detail ? <div className={s.dialogDetail}>{detail}</div> : null}
            {children}
          </div>
        </div>
        <div className={s.dialogBtns}>
          {list.map((b) => (
            <Button
              key={b.id}
              isDefault={b.isDefault}
              danger={b.danger}
              data-default={b.isDefault ? 'true' : undefined}
              onClick={b.onClick}
            >
              {b.label}
            </Button>
          ))}
        </div>
      </Window>
    </div>
  );
}
