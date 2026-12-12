'use client';

import type { ChatLine, ItemEvent, ItemFile, Player, SideEvent } from '@/data/types';
import { fmtCoordsAuto, fmtDecimal } from '@/data/format';
import { fmtClock, fmtDate } from '@/data/time';
import { de } from '@/i18n/de';
import { Badge, Checkbox, cx } from '@/ui';
import { CaseMap } from './CaseMap';
import s from './dna.module.css';
import { openEventFile } from './EventFile';
import { useItemPicture } from '@/textures';
import { TextureCanvas } from '../shared/TextureCanvas';
import { artFor } from './itemArt';

const t = de.dna;

export interface LifelineOptions {
  chat: boolean;
  witnesses: boolean;
  path: boolean;
}

/**
 * (Opus 5.5) Round after stage 10, part B: the item card takes the picture of an active resource
 * pack (item/<material>) when there is one; otherwise the own drawing below.
 */
function ItemPicture({ material, enchanted }: { material: string; enchanted: boolean }) {
  const id = material.toLowerCase();
  const picture = useItemPicture(id);
  return (
    <div className={s.picture} data-item-picture={id} data-texture={picture ? 'pack' : 'placeholder'}>
      {picture ? (
        <TextureCanvas picture={picture} size={96} />
      ) : (
        <DrawnPicture material={material} enchanted={enchanted} />
      )}
    </div>
  );
}

function DrawnPicture({ material, enchanted }: { material: string; enchanted: boolean }) {
  const art = artFor(material);
  const cells: Array<{ x: number; y: number; fill: string; glint: boolean }> = [];
  art.rows.forEach((row, y) => {
    [...row].forEach((key, x) => {
      const fill = art.palette[key];
      if (fill) cells.push({ x, y, fill, glint: enchanted && art.glint.includes(key) });
    });
  });
  return (
    <svg viewBox="0 0 16 16" width={96} height={96} shapeRendering="crispEdges" aria-hidden="true">
      {cells.map((cell) => (
        <rect key={`${cell.x}:${cell.y}`} x={cell.x} y={cell.y} width={1} height={1} fill={cell.fill} />
      ))}
      {cells
        .filter((cell) => cell.glint)
        .map((cell) => (
          <rect
            key={`g${cell.x}:${cell.y}`}
            x={cell.x}
            y={cell.y}
            width={1}
            height={1}
            className={s.glint}
            style={{ animationDelay: `${(cell.x + cell.y) * 90}ms` }}
          />
        ))}
    </svg>
  );
}

function ItemCard({ file }: { file: ItemFile }) {
  const { item, hit } = file;
  const batch = hit.kind === 'batch';
  const share = Math.round((item.durability.current / item.durability.max) * 100);
  return (
    <section className={s.card} aria-label={t.card} data-item-card={item.dnaId}>
      <ItemPicture material={item.material} enchanted={item.enchantments.length > 0} />
      <h3 className={s.cardName}>{item.displayName}</h3>
      <p className={cx(s.enchant, item.enchantments.length === 0 && s.dim)}>
        {item.enchantments.length ? item.enchantments.join(', ') : t.noEnchant}
      </p>
      <div className={s.durability}>
        <span>{batch ? t.quantity : t.durability}</span>
        <span className={s.mono} data-item-durability="true">
          {batch
            ? t.quantityValue(item.durability.current, item.durability.max)
            : t.durabilityValue(item.durability.current, item.durability.max)}
        </span>
        <span className={s.durBar} role="img" aria-label={`${share} %`}>
          <span className={s.durFill} style={{ width: `${share}%` }} />
        </span>
      </div>
      <dl className={s.cardFacts}>
        <dt>{batch ? t.batchId : t.dna}</dt>
        <dd className={s.mono}>{item.dnaId}</dd>
        <dt>{t.firstSeen}</dt>
        <dd className={s.mono}>
          <span>{fmtDate(item.createdAt)}</span>
          <span>{fmtClock(item.createdAt, true)}</span>
        </dd>
        <dt>{t.lastOwner}</dt>
        <dd>{hit.lastOwner}</dd>
        <dt>{t.state}</dt>
        <dd>
          <Badge tone={hit.active ? 'ok' : 'danger'}>{hit.active ? t.active : t.destroyed}</Badge>
        </dd>
      </dl>
    </section>
  );
}

type Entry =
  | { type: 'station'; at: number; event: ItemEvent; number: number }
  | { type: 'side'; at: number; side: SideEvent }
  | { type: 'chat'; at: number; line: ChatLine };

const KIND_CLASS: Record<ItemEvent['kind'], string | undefined> = {
  crafted: s.nodeCrafted,
  split: s.nodeTaken,
  stored: s.nodeStored,
  taken: s.nodeTaken,
  dropped: s.nodeDropped,
  picked_up: s.nodePicked,
  destroyed: s.nodeDestroyed,
};

function chatText(line: ChatLine): string {
  const time = fmtClock(line.at);
  if (line.channel === 'voice' && line.voice) {
    const listeners = line.voice.listeners.length ? line.voice.listeners.join(', ') : de.chat.voiceNobody;
    return t.voiceEntry(
      time,
      de.chat.voice(line.playerName ?? '', Math.round(line.voice.durationMs / 1000), listeners),
    );
  }
  return t.chatEntry(time, line.playerName ?? de.data.server, line.text);
}

export function Lifeline({
  file,
  players,
  options,
  onOptions,
}: {
  file: ItemFile;
  players: ReadonlyMap<string, Player>;
  options: LifelineOptions;
  onOptions: (next: LifelineOptions) => void;
}) {
  const entries: Entry[] = [
    ...file.events.map((event, i): Entry => ({ type: 'station', at: event.at, event, number: i + 1 })),
    ...file.sideEvents.map((side): Entry => ({ type: 'side', at: side.at, side })),
    ...(options.chat
      ? file.chat
          .filter((line) => line.channel !== 'system')
          .map((line): Entry => ({ type: 'chat', at: line.at, line }))
      : []),
  ].sort((a, b) => a.at - b.at);

  return (
    <div className={s.lifeline}>
      <div className={s.cardColumn}>
        <ItemCard file={file} />
        <div className={s.checks}>
          <Checkbox
            label={t.showChat}
            checked={options.chat}
            onChange={(chat) => onOptions({ ...options, chat })}
          />
          <Checkbox
            label={t.showWitnesses}
            checked={options.witnesses}
            onChange={(witnesses) => onOptions({ ...options, witnesses })}
          />
          <Checkbox
            label={t.showPath}
            checked={options.path}
            onChange={(path) => onOptions({ ...options, path })}
          />
        </div>
        {options.path && file.tracks.length > 0 ? (
          <CaseMap
            compact
            size={208}
            places={file.places}
            tracks={file.tracks}
            events={file.events}
            players={players}
            showPath
          />
        ) : null}
      </div>
      <ol className={s.timeline} aria-label={t.timeline}>
        {entries.map((entry) => {
          if (entry.type === 'side')
            return (
              <li key={`s${entry.at}`} className={s.side}>
                <span className={s.sideDot} aria-hidden="true" />
                <span className={s.mono}>{fmtClock(entry.at, entry.at % 1000 !== 0)}</span>{' '}
                {entry.side.actorName ? `${entry.side.actorName}: ` : ''}
                {entry.side.text}
              </li>
            );
          if (entry.type === 'chat')
            return (
              <li key={entry.line.id} className={s.chatRow} data-lifeline-chat="true">
                <span className={s.sideDot} aria-hidden="true" />
                <span className={s.chatText}>{chatText(entry.line)}</span>
              </li>
            );
          const { event, number } = entry;
          const witnesses = file.witnesses[event.id] ?? [];
          const time = fmtClock(event.at, true);
          return (
            <li key={event.id} className={s.station}>
              <span className={cx(s.node, KIND_CLASS[event.kind])} aria-hidden="true">
                {number}
              </span>
              <button
                type="button"
                className={s.stationButton}
                onClick={() => void openEventFile(event.id, event.kind)}
                aria-label={t.nodeLabel(time, event.details)}
                data-station={event.id}
              >
                <span className={s.stationHead}>
                  <span className={s.mono}>{time}</span>
                  <Badge tone="muted">{t.kinds[event.kind]}</Badge>
                </span>
                <span className={s.stationTitle}>{event.details}</span>
                <span className={s.stationMeta}>
                  {event.actorName ?? t.noActor} · {event.place} ·{' '}
                  <span className={s.mono}>{fmtCoordsAuto(event.position)}</span>
                </span>
                {event.slots ? <span className={s.stationMeta}>{event.slots}</span> : null}
              </button>
              {options.witnesses ? (
                <p className={s.witnessLine} data-lifeline-witnesses="true">
                  {witnesses.length === 0
                    ? t.noWitnesses
                    : `${t.witnessesShort} ${witnesses
                        .map((w) =>
                          t.witnessEntry(
                            w.playerName,
                            de.data.blocks(fmtDecimal(w.distance)),
                            w.lineOfSightLabel,
                          ),
                        )
                        .join(', ')}`}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
