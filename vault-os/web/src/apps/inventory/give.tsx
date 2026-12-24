'use client';

// (Opus 5.6) The dialog behind "Item geben": which item, and how many.
import { useState } from 'react';
import { ITEM_NAMES, stackSize } from '@/data/items';
import { de } from '@/i18n/de';
import { showPanel } from '@/os/dialogs';
import { Button, NumberStepper, Select } from '@/ui';
import { ItemIcon } from '../shared/ItemIcon';
import s from './inventory.module.css';

const t = de.inventory;
const ITEMS = Object.entries(ITEM_NAMES)
  .map(([value, label]) => ({ value, label }))
  .sort((a, b) => a.label.localeCompare(b.label, 'de'));

function GiveForm({ close }: { close: (result?: string) => void }) {
  const [type, setType] = useState('bread');
  const [count, setCount] = useState(1);
  // Four full stacks at most; a tool comes one by one.
  const max = stackSize(type) * 4;
  return (
    <form
      className={s.giveForm}
      onSubmit={(event) => {
        event.preventDefault();
        close(`${type}:${Math.min(count, max)}`);
      }}
    >
      <div className={s.giveRow}>
        <ItemIcon id={type} size={48} />
        <Select label={t.giveItem} value={type} options={ITEMS} onChange={setType} width={210} />
      </div>
      <NumberStepper
        label={t.giveCount}
        value={Math.min(count, max)}
        min={1}
        max={max}
        width={80}
        onChange={setCount}
      />
      <div className={s.giveButtons}>
        <Button type="submit" data-give="ok">
          {t.giveOk}
        </Button>
        <Button onClick={() => close()}>{de.common.cancel}</Button>
      </div>
    </form>
  );
}

export async function askGive(player: string): Promise<{ type: string; name: string; count: number } | null> {
  const answer = await showPanel({
    title: t.giveTitle(player),
    icon: 'inventory',
    width: 340,
    testId: 'give',
    render: (close) => <GiveForm close={close} />,
  });
  if (!answer) return null;
  const [type = '', count = '1'] = answer.split(':');
  return { type, name: ITEM_NAMES[type] ?? type, count: Number(count) };
}
