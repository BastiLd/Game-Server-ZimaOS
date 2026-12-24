// (Opus 5.6) Small forms in a dialog: one text field with its own check, or a reason with an
// optional choice. They answer null when the user cancels.
import { useId, useState, type ReactNode } from 'react';
import { de } from '@/i18n/de';
import { Button, Select, TextArea, TextField, type SelectOption } from '@/ui';
import type { IconName } from '@/ui/icons/Icon';
import { showPanel } from './dialogs';
import s from './os.module.css';

function Form({
  ready,
  confirm,
  danger,
  onSubmit,
  onCancel,
  children,
}: {
  ready: boolean;
  confirm: string;
  danger?: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <form
      className={s.prompt}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSubmit();
      }}
    >
      {children}
      <div className={s.promptButtons}>
        <Button type="submit" danger={danger} disabled={!ready} data-prompt="ok">
          {confirm}
        </Button>
        <Button onClick={onCancel} data-prompt="cancel">
          {de.common.cancel}
        </Button>
      </div>
    </form>
  );
}

export interface TextPromptOptions {
  title: string;
  icon?: IconName;
  label: string;
  value?: string;
  confirm?: string;
  placeholder?: string;
  maxLength?: number;
  mono?: boolean;
  /** Says what is wrong with the text, or null. */
  check?: (value: string) => string | null;
}

function TextPrompt({ label, value, confirm, check, close, ...field }: TextPromptOptions & { close: Close }) {
  const [text, setText] = useState(value ?? '');
  const id = useId();
  const problem = check?.(text) ?? null;
  return (
    <Form
      ready={problem === null}
      confirm={confirm ?? de.common.ok}
      onSubmit={() => close(text.trim())}
      onCancel={() => close()}
    >
      <TextField
        label={label}
        block
        autoFocus
        mono={field.mono}
        placeholder={field.placeholder}
        maxLength={field.maxLength ?? 120}
        value={text}
        onChange={setText}
        invalid={problem !== null && text !== (value ?? '')}
        onFocus={(event) => event.currentTarget.select()}
        aria-describedby={id}
        data-prompt="text"
      />
      <p id={id} className={s.promptProblem} role="alert">
        {problem !== null && text !== (value ?? '') ? problem : ''}
      </p>
    </Form>
  );
}
type Close = (result?: string) => void;

export const askText = (options: TextPromptOptions): Promise<string | null> =>
  showPanel({
    title: options.title,
    icon: options.icon,
    width: 380,
    testId: 'prompt',
    render: (close) => <TextPrompt {...options} close={close} />,
  });

export interface ReasonOptions<T extends string> {
  title: string;
  icon?: IconName;
  confirm: string;
  /** A choice above the reason, for example how long a mute lasts. */
  choice?: { label: string; options: Array<SelectOption<T>>; value: T };
}

function ReasonPrompt<T extends string>({ confirm, choice, close }: ReasonOptions<T> & { close: Close }) {
  const [reason, setReason] = useState('');
  const [picked, setPicked] = useState<T | undefined>(choice?.value);
  return (
    <Form
      danger
      ready={reason.trim() !== ''}
      confirm={confirm}
      onSubmit={() => close(JSON.stringify([reason.trim(), picked ?? null]))}
      onCancel={() => close()}
    >
      {choice && picked !== undefined ? (
        <Select
          label={choice.label}
          value={picked}
          options={choice.options}
          onChange={setPicked}
          width={200}
        />
      ) : null}
      <TextArea
        label={de.prompts.reason}
        rows={3}
        value={reason}
        onChange={setReason}
        placeholder={de.prompts.reasonPlaceholder}
        data-prompt="reason"
      />
    </Form>
  );
}

/** Asks for a reason (and a choice). */
export async function askReason<T extends string = never>(
  options: ReasonOptions<T>,
): Promise<{ reason: string; choice: T | null } | null> {
  const answer = await showPanel({
    title: options.title,
    icon: options.icon ?? 'warning',
    width: 380,
    testId: 'reason',
    render: (close) => <ReasonPrompt {...options} close={close} />,
  });
  if (answer === null) return null;
  const [reason, choice] = JSON.parse(answer) as [string, T | null];
  return { reason, choice };
}
