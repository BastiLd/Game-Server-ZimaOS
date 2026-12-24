'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getProvider, useQuery, type Backup, type FileNode } from '@/data';
import { fmtDecimal } from '@/data/format';
import { fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { downloadText } from '@/lib/download';
import { liveNow } from '@/os/clock';
import { ask, secure, showInfo, showPanel, showProgress } from '@/os/dialogs';
import { launch } from '@/os/launch';
import { askText } from '@/os/prompts';
import { logAudit } from '@/state/audit';
import { changedNbt, changedTree, nameProblem, shownPath, toSnbt, useFilesStore } from '@/state/files';
import { useJobsStore } from '@/state/jobs';
import { useServerStore } from '@/state/server';
import { useSystemStore } from '@/state/system';
import {
  Badge,
  Button,
  ContextMenu,
  Icon,
  ListView,
  ProgressBar,
  TextField,
  TreeView,
  type Column,
  type TreeNode,
} from '@/ui';
import s from './panel.module.css';

const t = de.panel;

export function fileSize(bytes: number): string {
  const f = t.files;
  if (bytes < 1024) return f.bytes(String(Math.round(bytes)));
  if (bytes < 1024 ** 2) return f.kb(fmtDecimal(bytes / 1024, 1));
  if (bytes < 1024 ** 3) return f.mb(fmtDecimal(bytes / 1024 ** 2, 1));
  return f.gb(fmtDecimal(bytes / 1024 ** 3, 2));
}

const parentOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

function findNode(root: FileNode, path: string): FileNode | null {
  if (root.path === path) return root;
  for (const child of root.children ?? []) {
    if (path === child.path || path.startsWith(`${child.path}/`)) return findNode(child, path);
  }
  return null;
}

const dirNodes = (node: FileNode): TreeNode[] =>
  (node.children ?? [])
    .filter((child) => child.kind === 'dir')
    .map((child) => ({
      id: child.path,
      label: child.name,
      icon: 'folder' as const,
      children: dirNodes(child),
    }));

/** (Opus 5.6) What a binary file is, with its facts; there is nothing to edit in it. */
function showBinary(node: FileNode): void {
  const f = t.files;
  const kind = node.name.endsWith('.mca')
    ? f.kindRegion
    : /\.(zip|gz)$/.test(node.name)
      ? f.kindArchive
      : node.name.endsWith('.db')
        ? f.kindDatabase
        : f.kindOther;
  const facts: Array<[string, string]> = [
    [f.kind, kind],
    [f.path, `/${f.root}/${shownPath(node.path, useFilesStore.getState().names)}`],
    [f.size, fileSize(node.sizeBytes)],
    [f.modified, fmtDateTime(node.modifiedAt)],
    [f.mode, node.mode],
  ];
  void showPanel({
    title: f.binaryTitle(node.name),
    icon: 'file',
    width: 420,
    testId: 'file-facts',
    render: (close) => (
      <div className={s.facts}>
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>{f.binary}</p>
        <Button className={s.factsOk} isDefault onClick={() => close()}>
          {de.common.ok}
        </Button>
      </div>
    ),
  });
}

/** Text files as they are, NBT files as SNBT text. */
async function downloadFile(node: FileNode): Promise<void> {
  const { texts, nbt } = useFilesStore.getState();
  if (node.kind === 'text') {
    downloadText(node.name, texts[node.path] ?? (await getProvider().readTextFile(node.path)) ?? '');
  } else if (node.kind === 'nbt') {
    const root = await getProvider().readNbt(node.path);
    if (root) downloadText(`${node.name}.snbt`, `${toSnbt(changedNbt(root, nbt[node.path]))}\n`);
  }
}

/** Opens a file in the window that fits its kind (PLAN 9.14). */
export function openFile(node: FileNode): void {
  if (node.kind === 'text') void launch('editor', { path: node.path });
  else if (node.kind === 'nbt') void launch('nbt', { path: node.path });
  else showBinary(node);
}

export function FilesPage() {
  const f = t.files;
  const tree = useQuery('files', (p) => p.getFileTree());
  const [dir, setDir] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ node: FileNode; x: number; y: number } | null>(null);

  const changes = useFilesStore();
  const root = useMemo(() => (tree.data ? changedTree(tree.data, changes) : null), [tree.data, changes]);
  const current = root ? (findNode(root, dir) ?? root) : null;
  const rows = useMemo(
    () =>
      [...(current?.children ?? [])].sort(
        (a, b) => Number(b.kind === 'dir') - Number(a.kind === 'dir') || a.name.localeCompare(b.name, 'de'),
      ),
    [current],
  );
  const open = (node: FileNode) => {
    if (node.kind === 'dir') {
      setDir(node.path);
      setSelected(null);
    } else openFile(node);
  };
  const rename = async (node: FileNode) => {
    const name = await askText({
      title: f.renameTitle(node.name),
      icon: 'file',
      label: de.prompts.name,
      value: node.name,
      confirm: f.rename,
      mono: true,
      check: (value) => {
        const problem = nameProblem(value, rows, node.path);
        return problem && de.prompts.nameProblems[problem];
      },
    });
    if (name === null || name === node.name) return;
    if (!(await secure({ action: f.renameAction(node.name) }))) return;
    useFilesStore.getState().rename(node.path, name);
    logAudit(de.audit.fileRenamed, de.audit.renamed(node.name, name));
  };
  const remove = async (node: FileNode) => {
    if ((await ask(f.removeAsk(node.name), { title: f.removeTitle, danger: true })) !== 'yes') return;
    if (!(await secure({ action: f.removeAction(node.name) }))) return;
    useFilesStore.getState().remove(node.path);
    const folder = shownPath(parentOf(node.path), useFilesStore.getState().names);
    useSystemStore.getState().addTrash({
      id: `server:${node.path}`,
      name: node.name,
      sizeBytes: node.sizeBytes,
      deletedAt: liveNow(),
      from: `/${f.root}${folder ? `/${folder}` : ''}`,
      serverPath: node.path,
    });
    logAudit(de.audit.fileRemoved, node.name);
    setSelected(null);
  };
  const columns: Array<Column<FileNode>> = [
    {
      key: 'name',
      title: f.name,
      sortValue: (row) => row.name.toLowerCase(),
      render: (row) => (
        <span className={s.fileName}>
          <Icon name={row.kind === 'dir' ? 'folder' : 'file'} size={16} />
          {row.name}
        </span>
      ),
    },
    {
      key: 'size',
      title: f.size,
      width: 96,
      align: 'right',
      sortValue: (row) => row.sizeBytes,
      render: (row) => (row.kind === 'dir' ? f.entries(row.children?.length ?? 0) : fileSize(row.sizeBytes)),
    },
    {
      key: 'modified',
      title: f.modified,
      width: 150,
      sortValue: (row) => row.modifiedAt,
      render: (row) => fmtDateTime(row.modifiedAt),
    },
    { key: 'mode', title: f.mode, width: 96, render: (row) => <code>{row.mode}</code> },
  ];
  const parent = parentOf(dir);
  const dirShown = shownPath(dir, changes.names);

  if (tree.state === 'loading' || !root) return <p className={s.hint}>{de.common.loading}</p>;
  return (
    <div className={s.files}>
      <div className={s.pathBar}>
        <Button
          size="small"
          disabled={dir === ''}
          onClick={() => setDir(parent)}
          aria-label={f.up}
          data-files-up="true"
        >
          ▲
        </Button>
        <TextField
          label={f.path}
          inline
          block
          mono
          readOnly
          value={`/${f.root}${dir ? `/${dirShown}` : ''}`}
          data-files-path="true"
        />
      </div>
      <div className={s.fileSplit}>
        <TreeView
          key={dir}
          className={s.fileTree}
          aria-label={f.treeAria}
          nodes={[{ id: '', label: f.root, icon: 'folder', children: dirNodes(root) }]}
          selectedId={dir}
          defaultExpanded={['', ...dir.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'))]}
          onSelect={(node) => {
            setDir(node.id);
            setSelected(null);
          }}
        />
        <ListView
          className={s.fileList}
          aria-label={f.listAria}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.path}
          selectedKey={selected}
          onSelect={(row) => setSelected(row.path)}
          onActivate={open}
          onContext={(node, position) => setMenu({ node, ...position })}
          emptyText={f.emptyDir}
          initialSort={undefined}
        />
      </div>
      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label={f.menuAria}
          onClose={() => setMenu(null)}
          items={[
            { id: 'open', label: f.open, onSelect: () => open(menu.node) },
            { id: 'sep', separator: true },
            { id: 'rename', label: f.rename, onSelect: () => void rename(menu.node) },
            { id: 'remove', label: f.remove, onSelect: () => void remove(menu.node) },
            {
              id: 'download',
              label: menu.node.kind === 'text' || menu.node.kind === 'nbt' ? f.download : f.downloadText,
              disabled: menu.node.kind !== 'text' && menu.node.kind !== 'nbt',
              onSelect: () => void downloadFile(menu.node),
            },
          ]}
        />
      ) : null}
    </div>
  );
}

const BACKUP_MS = 5000;

export function BackupsPage() {
  const b = t.backups;
  const list = useQuery('backups', (p) => p.listBackups());
  const extra = useJobsStore((state) => state.backups);
  const [selected, setSelected] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearInterval(timer.current);
    },
    [],
  );

  const rows = useMemo(() => [...extra, ...(list.data ?? [])], [extra, list.data]);
  const chosen = rows.find((row) => row.id === selected) ?? null;

  const backupNow = () => {
    if (progress !== null) return;
    const started = performance.now();
    setProgress(0);
    timer.current = window.setInterval(() => {
      const ratio = (performance.now() - started) / BACKUP_MS;
      if (ratio < 1) {
        setProgress(ratio);
        return;
      }
      if (timer.current !== null) window.clearInterval(timer.current);
      timer.current = null;
      setProgress(null);
      const name = useJobsStore.getState().addBackup('manual');
      logAudit(de.audit.backupMade, name);
      void showInfo(b.done(name));
    }, 100);
  };

  const restore = async () => {
    if (!chosen) return;
    if ((await ask(b.restoreAsk(chosen.name), { danger: true })) !== 'yes') return;
    if (!(await secure({ action: b.restoreAction(chosen.name), auth: true }))) return;
    // The server goes down, the files go back to their original state, the server comes up.
    const running = useServerStore.getState().status === 'online';
    useServerStore.getState().cycle();
    await showProgress('', 4200, b.restoreTitle, running ? b.restoreSteps : [b.restoreSteps[1]]);
    useFilesStore.getState().reset();
    useSystemStore.setState((state) => ({
      trash: state.trash.filter((item) => item.serverPath === undefined),
    }));
    logAudit(de.audit.backupRestored, chosen.name);
    void showInfo(b.restored(chosen.name), b.restoreTitle);
  };

  const columns: Array<Column<Backup>> = [
    { key: 'name', title: b.name, sortValue: (row) => row.name, render: (row) => <code>{row.name}</code> },
    { key: 'at', title: b.at, width: 160, sortValue: (row) => row.at, render: (row) => fmtDateTime(row.at) },
    {
      key: 'size',
      title: b.size,
      width: 84,
      align: 'right',
      sortValue: (row) => row.sizeGb,
      render: (row) => b.gb(fmtDecimal(row.sizeGb, 2)),
    },
    {
      key: 'kind',
      title: b.kind,
      width: 84,
      render: (row) => (
        <Badge tone={row.kind === 'auto' ? 'muted' : 'info'}>{row.kind === 'auto' ? b.auto : b.manual}</Badge>
      ),
    },
    { key: 'status', title: b.status, width: 110, render: () => b.ok },
  ];

  if (list.state === 'loading') return <p className={s.hint}>{de.common.loading}</p>;
  return (
    <div className={s.backups}>
      <div className={s.consoleBar}>
        <Button onClick={backupNow} disabled={progress !== null} data-backup-now="true">
          {b.now}
        </Button>
        <Button onClick={() => void restore()} disabled={!chosen} data-backup-restore="true">
          {b.restore}
        </Button>
        {progress !== null ? (
          <span className={s.backupProgress} data-backup-progress="true">
            <ProgressBar label={b.progress} value={progress * 100} width={220} />
            <span>{b.progress}</span>
          </span>
        ) : null}
      </div>
      <ListView
        className={s.backupList}
        aria-label={b.aria}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        selectedKey={selected}
        onSelect={(row) => setSelected(row.id)}
      />
      <p className={s.retention}>
        {b.retention}
        <Button
          size="small"
          onClick={() => void launch('settings', { page: 'logging' })}
          data-backup-settings="true"
        >
          {b.retentionLink}
        </Button>
      </p>
    </div>
  );
}
