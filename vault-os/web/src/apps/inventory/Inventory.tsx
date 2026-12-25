'use client';

import { useState } from 'react';
import { PLAYERS } from '@/config/brand';
import { LIVE } from '@/config/live';
import { useQuery } from '@/data';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { useRight } from '@/live/session';
import { AppFrame } from '@/os/AppFrame';
import { Select } from '@/ui';
import type { AppWindowProps } from '../registry';
import { InventoryView } from './InventoryView';
import s from './inventory.module.css';

const t = de.inventory;

/** INVENTAR.exe (PLAN 9.17). */
export default function Inventory({ params }: AppWindowProps) {
  const players = useQuery(
    'players',
    (p) => p.listPlayers(),
    (rows) => rows.length === 0,
  );
  // (Opus 5.6) On a real server the rights of the game decide.
  const mayLook = useRight('inventory') || !LIVE;
  const [picked, setPicked] = useState<{ from: string; uuid: string } | null>(null);
  const list = players.data ?? [];
  const wanted = picked && picked.from === (params.player ?? '') ? picked.uuid : params.player;
  const player =
    list.find((p) => p.uuid === wanted || p.name === wanted) ??
    list.find((p) => p.name === PLAYERS.suspect) ??
    list[0];

  return (
    <AppFrame
      state={mayLook ? players.state : 'empty'}
      onRetry={players.reload}
      emptyText={LIVE ? (mayLook ? live.inventory.noOne : live.players.noRightInventory) : undefined}
      status={player ? [player.name] : undefined}
      emptyIcon="inventory"
    >
      {player ? (
        <div className={s.window}>
          <div className={s.bar}>
            <Select
              label={t.player}
              value={player.uuid}
              options={list.map((p) => ({ value: p.uuid, label: p.name }))}
              onChange={(uuid) => setPicked({ from: params.player ?? '', uuid })}
              width={170}
            />
          </div>
          <InventoryView
            key={`${player.uuid}:${params.moment ?? ''}`}
            player={player}
            initialMoment={params.moment}
          />
        </div>
      ) : null}
    </AppFrame>
  );
}
