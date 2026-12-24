'use client';

import { useMemo, useState } from 'react';
import { useQuery, type NbtNode, type NbtType } from '@/data';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { downloadText } from '@/lib/download';
import { secure } from '@/os/dialogs';
import { logAudit } from '@/state/audit';
import { changedNbt, toSnbt, useFilesStore } from '@/state/files';
import { Button, cx, GroupBox, TextField, Toolbar, TreeView, type TreeNode } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './nbt.module.css';

const t = de.panel.nbt;

/** One or two letters per tag type, drawn as a small coloured tile. */
const SYMBOL: Record<NbtType, string> = {
  compound: '{}',
  list: '[]',
  byte: 'B',
  short: 'S',
  int: 'I',
  long: 'L',
  float: 'F',
  double: 'D',
  string: 'T',
  byte_array: 'B[',
  int_array: 'I[',
  long_array: 'L[',
};
const TONE: Record<NbtType, string | undefined> = {
  compound: s.tileBox,
  list: s.tileBox,
  byte: s.tileInt,
  short: s.tileInt,
  int: s.tileInt,
  long: s.tileInt,
  float: s.tileReal,
  double: s.tileReal,
  string: s.tileText,
  byte_array: s.tileArray,
  int_array: s.tileArray,
  long_array: s.tileArray,
};

const INT_RANGE: Partial<Record<NbtType, [number, number]>> = {
  byte: [-128, 127],
  short: [-32768, 32767],
  int: [-2147483648, 2147483647],
};

function valid(type: NbtType, value: string): boolean {
  const text = value.trim();
  switch (type) {
    case 'byte':
    case 'short':
    case 'int': {
      const range = INT_RANGE[type];
      const n = Number(text);
      return /^-?\d+$/.test(text) && !!range && n >= range[0] && n <= range[1];
    }
    case 'long':
      return /^-?\d{1,19}$/.test(text);
    case 'float':
    case 'double':
      return /^-?\d+(\.\d+)?$/.test(text);
    case 'byte_array':
    case 'int_array':
    case 'long_array':
      return /^\[.*\]$/.test(text);
    default:
      return true;
  }
}

const isContainer = (type: NbtType): boolean => type === 'compound' || type === 'list';

function flatten(node: NbtNode, out: Map<string, NbtNode>): Map<string, NbtNode> {
  out.set(node.id, node);
  for (const child of node.children ?? []) flatten(child, out);
  return out;
}

/** "NBT – 7c1e5a90….dat" (PLAN 9.14): tag tree on the left, value editor on the right. */
export default function Nbt({ params }: AppWindowProps) {
  const path = params.path ?? '';
  const name = path.split('/').pop() ?? '';
  const shortName = name.length > 16 ? `${name.slice(0, 8)}….dat` : name;
  const file = useQuery(
    `nbt:${path}`,
    (p) => p.readNbt(path),
    (data) => data === null,
  );
  const stored = useFilesStore((state) => state.nbt[path]);
  const root = useMemo(() => (file.data ? changedNbt(file.data, stored) : null), [file.data, stored]);
  const [state, setState] = useState<{
    path: string;
    edits: Record<string, string>;
    selected: string | null;
    draft: string;
  }>({
    path,
    edits: {},
    selected: null,
    draft: '',
  });
  const own = state.path === path ? state : { path, edits: {}, selected: null, draft: '' };
  const { edits, selected, draft } = own;

  const byId = useMemo(() => (root ? flatten(root, new Map()) : new Map<string, NbtNode>()), [root]);
  const node = selected ? byId.get(selected) : undefined;
  const changed = Object.keys(edits).length;

  const toTree = (item: NbtNode): TreeNode => {
    const edited = edits[item.id] !== undefined;
    const value = edits[item.id] ?? item.value;
    return {
      id: item.id,
      label: (
        <span
          className={cx(s.tag, edited && s.tagEdited)}
          data-nbt-name={item.name}
          data-nbt-edited={edited || undefined}
        >
          <span className={cx(s.tile, TONE[item.type])} title={t.types[item.type]} aria-hidden="true">
            {SYMBOL[item.type]}
          </span>
          <span className={s.tagName}>{item.name}</span>
          {isContainer(item.type) ? (
            <span className={s.tagCount}>{t.entries(item.children?.length ?? 0)}</span>
          ) : (
            <span className={s.tagValue}>
              {item.type === 'string'
                ? `"${value ?? ''}"`
                : `${value ?? ''}${item.type === 'float' ? 'f' : ''}`}
            </span>
          )}
        </span>
      ),
      children: item.children?.map(toTree),
    };
  };

  const select = (id: string) => {
    const next = byId.get(id);
    setState({ path, edits, selected: id, draft: edits[id] ?? next?.value ?? '' });
  };
  const apply = () => {
    if (!node || isContainer(node.type) || !valid(node.type, draft)) return;
    const next = { ...edits };
    if (draft === (node.value ?? '')) delete next[node.id];
    else next[node.id] = draft;
    setState({ path, edits: next, selected, draft });
  };
  const undo = () => {
    if (!node) return;
    const next = { ...edits };
    delete next[node.id];
    setState({ path, edits: next, selected, draft: node.value ?? '' });
  };
  const save = async () => {
    if (!changed || !(await secure({ action: t.saveAction(shortName) }))) return;
    useFilesStore.getState().saveNbt(path, edits);
    setState({ path, edits: {}, selected, draft });
    logAudit(de.audit.nbtSaved, shortName);
  };

  const draftValid = !node || isContainer(node.type) || valid(node.type, draft);
  return (
    <AppFrame
      title={name ? t.title(shortName) : undefined}
      scroll={false}
      state={path === '' ? 'empty' : file.state}
      emptyText={path === '' ? t.noFile : t.missing}
      emptyIcon="file"
      onRetry={file.reload}
      toolbar={
        <Toolbar>
          <Button size="small" disabled={changed === 0} onClick={() => void save()} data-nbt-save="true">
            {t.save}
          </Button>
          <Button
            size="small"
            disabled={!root}
            onClick={() => root && downloadText(`${name}.snbt`, `${toSnbt(root)}\n`)}
            data-nbt-download="true"
          >
            {t.download}
          </Button>
          <span className={cx(s.dirty, changed > 0 && s.dirtyOn)} data-nbt-dirty={changed > 0}>
            {changed > 0 ? t.modified : stored ? t.saved : t.unchanged}
          </span>
        </Toolbar>
      }
      status={[t.changes(changed), path]}
    >
      <div className={s.root}>
        {root ? (
          <TreeView
            key={path}
            className={s.tree}
            aria-label={t.treeAria}
            nodes={[toTree(root)]}
            selectedId={selected}
            defaultExpanded={[
              root.id,
              ...(root.children ?? [])
                .filter((c) => c.name === 'Inventory' || c.name === 'Pos')
                .map((c) => c.id),
            ]}
            onSelect={(item) => select(item.id)}
          />
        ) : null}
        <GroupBox title={t.editor} className={s.side}>
          {!node ? (
            <p className={s.note}>{t.pick}</p>
          ) : (
            <div className={s.form} data-nbt-editor={node.name}>
              <TextField label={t.field} block readOnly mono value={node.name} />
              <TextField label={t.type} block readOnly value={t.types[node.type]} />
              {isContainer(node.type) ? (
                <p className={s.note}>{t.container}</p>
              ) : (
                <>
                  <TextField
                    label={t.value}
                    block
                    mono
                    value={draft}
                    invalid={!draftValid}
                    onChange={(value) => setState({ path, edits, selected, draft: value })}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') apply();
                    }}
                    data-nbt-value="true"
                  />
                  {draftValid ? null : (
                    <p className={s.error} role="alert">
                      {t.invalid(t.types[node.type])}
                    </p>
                  )}
                  <div className={s.buttons}>
                    <Button onClick={apply} disabled={!draftValid} data-nbt-apply="true">
                      {t.apply}
                    </Button>
                    <Button onClick={undo} disabled={edits[node.id] === undefined} data-nbt-undo="true">
                      {t.undo}
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </GroupBox>
      </div>
    </AppFrame>
  );
}
