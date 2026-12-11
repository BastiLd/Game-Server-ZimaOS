// The dialog service (PLAN 9.3, 9.4 and 9.7): system dialogs, the progress dialog,
// the security PIN (level 2) and the in-game confirmation (level 3). Programs call
// these functions and await the answer; DialogHost renders the stack.
import type { ReactNode } from 'react';
import { create } from 'zustand';
import { play } from '@/audio/engine';
import { de } from '@/i18n/de';
import type { DialogKind } from '@/ui/Dialog';
import type { IconName } from '@/ui/icons/Icon';
import { useOsStore } from './store';

export interface MessageButton {
  id: string;
  label: string;
  isDefault?: boolean;
  danger?: boolean;
}

interface Base {
  id: number;
}
export interface MessageSpec extends Base {
  type: 'message';
  kind: DialogKind;
  title: string;
  message: ReactNode;
  detail?: ReactNode;
  buttons: MessageButton[];
  /** Button id reported when the dialog is closed with Escape or the close button. */
  cancelId: string;
  /** The dialog shakes once when it opens (failed login). */
  shake?: boolean;
  resolve: (buttonId: string) => void;
}
export interface ProgressSpec extends Base {
  type: 'progress';
  title: string;
  label: string;
  /** Stations shown one after the other in equal parts of the time, instead of `label`. */
  steps?: readonly string[];
  durationMs: number;
  resolve: () => void;
}
export interface PinSpec extends Base {
  type: 'pin';
  action: string;
  resolve: (ok: boolean) => void;
}
export interface AuthSpec extends Base {
  type: 'auth';
  action: string;
  resolve: (ok: boolean) => void;
}
/** A dialog window with free content (for example the event file of DNA_SUCHE). */
export interface PanelSpec extends Base {
  type: 'panel';
  title: string;
  icon?: IconName;
  width: number;
  /** Marks the dialog for tests. */
  testId?: string;
  render: (close: (result?: string) => void) => ReactNode;
  resolve: (result: string | null) => void;
}
export type DialogSpec = MessageSpec | ProgressSpec | PinSpec | AuthSpec | PanelSpec;
type NewSpec =
  | Omit<MessageSpec, 'id'>
  | Omit<ProgressSpec, 'id'>
  | Omit<PinSpec, 'id'>
  | Omit<AuthSpec, 'id'>
  | Omit<PanelSpec, 'id'>;

interface DialogState {
  stack: DialogSpec[];
  /** Test hook: the in-game confirmation never arrives, so the code expires. */
  authNeverConfirms: boolean;
  push: (spec: NewSpec) => number;
  remove: (id: number) => void;
  setAuthNeverConfirms: (value: boolean) => void;
}

let nextId = 1;

export const useDialogStore = create<DialogState>((set) => ({
  stack: [],
  authNeverConfirms: false,
  push: (spec) => {
    const id = nextId;
    nextId += 1;
    set((s) => ({ stack: [...s.stack, { ...spec, id } as DialogSpec] }));
    return id;
  },
  remove: (id) => set((s) => ({ stack: s.stack.filter((item) => item.id !== id) })),
  setAuthNeverConfirms: (authNeverConfirms) => set({ authNeverConfirms }),
}));

/** Escape on the top dialog: answers it like its cancel button. A progress dialog cannot be cancelled. */
export function cancelDialog(id: number): void {
  const store = useDialogStore.getState();
  const spec = store.stack.find((item) => item.id === id);
  if (!spec || spec.type === 'progress') return;
  store.remove(id);
  if (spec.type === 'message') spec.resolve(spec.cancelId);
  else if (spec.type === 'panel') spec.resolve(null);
  else spec.resolve(false);
}

const SOUND: Record<DialogKind, 'info' | 'error'> = {
  info: 'info',
  question: 'info',
  warning: 'error',
  error: 'error',
};

export interface MessageOptions {
  kind?: DialogKind;
  title?: string;
  message: ReactNode;
  detail?: ReactNode;
  buttons?: MessageButton[];
  cancelId?: string;
  shake?: boolean;
  silent?: boolean;
}

/** Opens a system dialog and resolves with the id of the chosen button. */
export function showMessage(options: MessageOptions): Promise<string> {
  const kind = options.kind ?? 'info';
  const buttons = options.buttons ?? [{ id: 'ok', label: de.common.ok, isDefault: true }];
  if (!options.silent) play(SOUND[kind]);
  return new Promise((resolve) => {
    useDialogStore.getState().push({
      type: 'message',
      kind,
      title: options.title ?? de.os.dialogs[kind],
      message: options.message,
      detail: options.detail,
      buttons,
      cancelId: options.cancelId ?? buttons[buttons.length - 1]?.id ?? 'ok',
      shake: options.shake,
      resolve,
    });
  });
}

export const showInfo = (message: ReactNode, title?: string): Promise<string> =>
  showMessage({ kind: 'info', message, title });
export const showWarning = (message: ReactNode, title?: string): Promise<string> =>
  showMessage({ kind: 'warning', message, title });
export const showError = (message: ReactNode, title?: string, detail?: ReactNode): Promise<string> =>
  showMessage({ kind: 'error', message, title, detail });

export type Answer = 'yes' | 'no' | 'cancel';
/** Question dialog with Ja, Nein and optionally Abbrechen. */
export async function ask(
  message: ReactNode,
  options: { title?: string; cancel?: boolean; danger?: boolean } = {},
): Promise<Answer> {
  const buttons: MessageButton[] = [
    { id: 'yes', label: de.common.yes, isDefault: true, danger: options.danger },
    { id: 'no', label: de.common.no },
  ];
  if (options.cancel) buttons.push({ id: 'cancel', label: de.common.cancel });
  const id = await showMessage({
    kind: 'question',
    message,
    title: options.title,
    buttons,
    cancelId: options.cancel ? 'cancel' : 'no',
  });
  return id === 'yes' ? 'yes' : id === 'cancel' ? 'cancel' : 'no';
}

/** The standard answer for every control that is not wired up in the preview (PLAN 2). */
export function notAvailable(featureName: string): Promise<string> {
  return showMessage({
    kind: 'info',
    title: de.common.notAvailableTitle,
    message: de.common.notAvailable,
    detail: de.common.notAvailableDetail(featureName),
  });
}

/** Progress dialog that closes itself after `durationMs`. */
export function showProgress(
  label: string = de.os.dialogs.loadingFiles,
  durationMs = 1400,
  title: string = de.os.dialogs.progressTitle,
  steps?: readonly string[],
): Promise<void> {
  return new Promise((resolve) => {
    useDialogStore.getState().push({ type: 'progress', title, label, steps, durationMs, resolve });
  });
}

export interface PanelOptions {
  title: string;
  icon?: IconName;
  width?: number;
  testId?: string;
  /** Content of the dialog; `close(result)` closes it and resolves the promise. */
  render: (close: (result?: string) => void) => ReactNode;
}

/** Opens a modal window with free content. Resolves with the result passed to `close`, or null. */
export function showPanel(options: PanelOptions): Promise<string | null> {
  play('windowOpen');
  return new Promise((resolve) => {
    useDialogStore.getState().push({
      type: 'panel',
      title: options.title,
      icon: options.icon,
      width: options.width ?? 520,
      testId: options.testId,
      render: options.render,
      resolve,
    });
  });
}

/** Level 2: the security PIN. Resolves true when a valid PIN was entered. */
export function requestPin(action: string): Promise<boolean> {
  play('error');
  return new Promise((resolve) => {
    useDialogStore.getState().push({ type: 'pin', action, resolve });
  });
}

/** Level 3: confirmation in the game chat. Resolves true once the mock server confirms. */
export function requestAuth(action: string): Promise<boolean> {
  play('info');
  return new Promise((resolve) => {
    useDialogStore.getState().push({ type: 'auth', action, resolve });
  });
}

export interface SecureOptions {
  action: string;
  /** Also ask for the in-game confirmation after the PIN. */
  auth?: boolean;
  /** When set, the PIN is only asked once per session for this scope. */
  scope?: string;
}

/** Runs the security levels a critical action needs. Resolves false when the user cancels. */
export async function secure({ action, auth = false, scope }: SecureOptions): Promise<boolean> {
  const os = useOsStore.getState();
  if (!scope || !os.pinScopes.includes(scope)) {
    if (!(await requestPin(action))) return false;
    if (scope) os.grantPinScope(scope);
  }
  if (auth && !(await requestAuth(action))) return false;
  return true;
}
