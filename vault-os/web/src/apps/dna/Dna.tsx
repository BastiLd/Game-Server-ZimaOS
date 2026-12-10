'use client';

import { useId, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useQuery, type BatchNode, type ItemFile, type ItemHit, type Player } from '@/data';
import { clockSpan, tryClock } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { showWarning } from '@/os/dialogs';
import { Badge, Button, cx, GroupBox, Panel, Table, Tabs, TextField, TreeView, type TreeNode } from '@/ui';
import type { AppWindowProps } from '../registry';
import { combineStates } from '../shared/query';
import { CaseMap } from './CaseMap';
import s from './dna.module.css';
import { Lifeline, type LifelineOptions } from './Lifeline';

const t = de.dna;

interface Form {
  text: string;
  player: string;
  coords: string;
  from: string;
  to: string;
}
const EMPTY: Form = { text: '', player: '', coords: '', from: '', to: '' };

/** The hit list: two lines per hit so that all four fields fit beside the tabs. */
function HitList({
  hits,
  selectedId,
  onSelect,
}: {
  hits: ItemHit[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const baseId = useId();
  const optionId = (id: string): string => `${baseId}-${id.replace(/[^\w-]/g, '')}`;
  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const index = hits.findIndex((hit) => hit.id === selectedId);
    const target =
      event.key === 'ArrowDown'
        ? index + 1
        : event.key === 'ArrowUp'
          ? index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? hits.length - 1
              : -1;
    const next = hits[target];
    if (target < 0 || !next) return;
    event.preventDefault();
    onSelect(next.id);
    document.getElementById(optionId(next.id))?.scrollIntoView({ block: 'nearest' });
  };
  return (
    <Panel variant="field" flush className={s.hitPanel}>
      <div className={s.hitHead} aria-hidden="true">
        <span>
          {t.colCase} / {t.colItem}
        </span>
        <span>
          {t.colStatus} / {t.colOwner}
        </span>
      </div>
      {hits.length === 0 ? (
        <p className={s.hitEmpty}>{t.noHits}</p>
      ) : (
        <ul
          className={s.hitList}
          role="listbox"
          aria-label={t.hits}
          tabIndex={0}
          aria-activedescendant={selectedId ? optionId(selectedId) : undefined}
          onKeyDown={onKey}
        >
          {hits.map((hit) => (
            <li
              key={hit.id}
              id={optionId(hit.id)}
              role="option"
              aria-selected={hit.id === selectedId}
              className={cx(s.hit, hit.id === selectedId && s.hitSelected)}
              onClick={() => onSelect(hit.id)}
              data-hit={hit.id}
            >
              <span className={s.hitLine}>
                <span className={s.mono}>{hit.caseId}</span>
                <Badge tone={hit.active ? 'ok' : 'danger'}>{hit.active ? t.active : t.destroyed}</Badge>
              </span>
              <span className={s.hitLine}>
                <span className={s.hitItem}>{hit.label}</span>
                <span>{hit.lastOwner}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const flatten = (node: BatchNode): BatchNode[] => [node, ...node.children.flatMap(flatten)];
const toTree = (node: BatchNode): TreeNode => ({
  id: node.batchId,
  icon: node.children.length ? 'folder' : 'file',
  label: t.batchNode(node.batchId, node.quantity, node.material),
  children: node.children.length ? node.children.map(toTree) : undefined,
});

function BatchTab({ file, onOpenBatch }: { file: ItemFile; onOpenBatch: (id: string) => void }) {
  const { batch } = file;
  if (!batch)
    return (
      <div className={s.batchNone}>
        <p>{t.batchNone}</p>
        {file.relatedBatchId ? (
          <>
            <p>{t.batchRelated(file.relatedBatchId)}</p>
            <Button onClick={() => onOpenBatch(file.relatedBatchId as string)} data-batch-open="true">
              {t.batchOpen}
            </Button>
          </>
        ) : null}
      </div>
    );
  const nodes = flatten(batch);
  return (
    <div className={s.batch} data-batch={batch.batchId}>
      <TreeView
        aria-label={t.batchTree}
        nodes={[toTree(batch)]}
        defaultExpanded={nodes.map((node) => node.batchId)}
        className={s.batchTree}
      />
      <Table
        head={[t.batchColId, t.batchColQty, t.batchColNote]}
        rows={nodes.map((node) => [
          <span key="id" className={s.mono}>
            {node.batchId}
          </span>,
          String(node.quantity),
          node.note,
        ])}
      />
      {batch.children.length > 0 ? (
        <p className={s.dim}>
          {t.batchSum(batch.quantity, batch.children.map((child) => String(child.quantity)).join(' + '))}
        </p>
      ) : null}
    </div>
  );
}

export default function Dna({ params }: AppWindowProps) {
  const [draft, setDraft] = useState<Form>({ ...EMPTY, text: params.q ?? '' });
  const [applied, setApplied] = useState<Form>(draft);
  const [selected, setSelected] = useState<string | null>(params.item ?? null);
  const [tab, setTab] = useState('lifeline');
  const [options, setOptions] = useState<LifelineOptions>({ chat: false, witnesses: false, path: true });

  const draftFrom = tryClock(draft.from);
  const draftTo = tryClock(draft.to);
  const from = tryClock(applied.from) ?? null;
  const toStart = tryClock(applied.to) ?? null;
  const to = toStart === null ? null : toStart + clockSpan(applied.to);

  const players = useQuery('players', (p) => p.listPlayers());
  const hits = useQuery(`items:${JSON.stringify(applied)}`, (p) =>
    p.searchItems({ text: applied.text, player: applied.player, coords: applied.coords, from, to }),
  );
  const list = hits.data ?? [];
  const selectedId = list.some((hit) => hit.id === selected) ? selected : (list[0]?.id ?? null);
  const file = useQuery(`item:${selectedId ?? ''}`, (p) =>
    selectedId ? p.getItemFile(selectedId) : Promise.resolve(null),
  );
  const playerMap = useMemo(
    () => new Map<string, Player>((players.data ?? []).map((p) => [p.uuid, p])),
    [players.data],
  );

  const search = (event: FormEvent) => {
    event.preventDefault();
    if (draftFrom === undefined || draftTo === undefined) {
      void showWarning(de.data.invalidTime);
      return;
    }
    setApplied(draft);
  };
  const reset = () => {
    setDraft(EMPTY);
    setApplied(EMPTY);
  };
  /** Shows a batch that may be hidden by the current search. */
  const openBatch = (id: string) => {
    if (!list.some((hit) => hit.id === id)) reset();
    setSelected(id);
    setTab('batch');
  };

  const data = file.data && file.data.hit.id === selectedId ? file.data : null;
  const field = (key: keyof Form) => (value: string) => setDraft({ ...draft, [key]: value });

  return (
    <AppFrame
      scroll={false}
      state={combineStates(players.state, hits.state === 'empty' ? 'ready' : hits.state)}
      emptyText={t.noHits}
      emptyIcon="dna"
      onRetry={() => {
        players.reload();
        hits.reload();
        file.reload();
      }}
      status={[
        hits.busy ? t.searching : t.hitCount(list.length),
        data ? t.statusSelected(data.hit.caseId) : de.data.none,
        de.data.source,
      ]}
    >
      <div className={s.root}>
        <form className={s.search} onSubmit={search} aria-label={t.searchRow}>
          <TextField
            label={t.itemId}
            inline
            mono
            width={96}
            value={draft.text}
            placeholder={t.itemIdHint}
            onChange={field('text')}
            data-dna-id="true"
          />
          <TextField
            label={t.player}
            inline
            width={92}
            value={draft.player}
            onChange={field('player')}
            data-dna-player="true"
          />
          <TextField
            label={t.coords}
            inline
            mono
            width={104}
            value={draft.coords}
            placeholder={t.coordsHint}
            onChange={field('coords')}
            data-dna-coords="true"
          />
          <TextField
            label={`${t.period} ${t.from}`}
            inline
            mono
            width={62}
            value={draft.from}
            placeholder={t.timeHint}
            invalid={draftFrom === undefined}
            onChange={field('from')}
          />
          <TextField
            label={t.to}
            inline
            mono
            width={62}
            value={draft.to}
            placeholder={t.timeHint}
            invalid={draftTo === undefined}
            onChange={field('to')}
          />
          <Button type="submit" isDefault data-dna-search="true">
            {t.search}
          </Button>
          <Button onClick={reset}>{t.reset}</Button>
        </form>
        <div className={s.body}>
          <GroupBox title={t.hits} className={s.hits}>
            <HitList hits={list} selectedId={selectedId} onSelect={setSelected} />
          </GroupBox>
          {data ? (
            <Tabs
              className={s.tabs}
              value={tab}
              onChange={setTab}
              tabs={[
                {
                  id: 'lifeline',
                  label: t.tabLifeline,
                  content: (
                    <Lifeline file={data} players={playerMap} options={options} onOptions={setOptions} />
                  ),
                },
                { id: 'batch', label: t.tabBatch, content: <BatchTab file={data} onOpenBatch={openBatch} /> },
                {
                  id: 'map',
                  label: t.tabMap,
                  content: (
                    <CaseMap
                      size={500}
                      places={data.places}
                      tracks={data.tracks}
                      events={data.events}
                      players={playerMap}
                      showPath={options.path}
                    />
                  ),
                },
              ]}
            />
          ) : (
            <div className={s.noFile} role="status">
              {selectedId ? t.loadingFile : list.length === 0 ? t.noHits : t.selectHit}
            </div>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
