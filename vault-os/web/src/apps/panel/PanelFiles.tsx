'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getProvider, useQuery, type Backup, type FileNode, type Schedule } from '@/data';
import { fmtDecimal } from '@/data/format';
import { fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { liveNow } from '@/os/clock';
import { ask, notAvailable, secure, showInfo } from '@/os/dialogs';
import { launch } from '@/os/launch';
import { logAudit } from '@/state/audit';
import {
  Badge,
  Button,
  Checkbox,
  ContextMenu,
  Icon,
  ListView,
  ProgressBar,
  Table,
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

/** Opens a file in the window that fits its kind (PLAN 9.14). */
export function openFile(node: FileNode): void {
  if (node.kind === 'text') void launch('editor', { path: node.path });
  else if (node.kind === 'nbt') void launch('nbt', { path: node.path });
  else void showInfo(t.files.binary(node.name));
}

export function FilesPage() {
  const f = t.files;
  const tree = useQuery('files', (p) => p.getFileTree());
  const [dir, setDir] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ node: FileNode; x: number; y: number } | null>(null);

  const root = tree.data;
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
  const parent = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '';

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
          value={`/${f.root}${dir ? `/${dir}` : ''}`}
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
            ...([f.rename, f.remove, f.download] as const).map((label, i) => ({
              id: `action-${i}`,
              label,
              onSelect: () => void notAvailable(f.feature(label, menu.node.name)),
            })),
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
  const [extra, setExtra] = useState<Backup[]>([]);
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
      const now = liveNow();
      const stamp = fmtDateTime(now);
      // "07.12.2026 19:20:05" becomes "2026-12-07-1920".
      const name = `backup-${stamp.slice(6, 10)}-${stamp.slice(3, 5)}-${stamp.slice(0, 2)}-${stamp.slice(11, 13)}${stamp.slice(14, 16)}-${b.manualSuffix}.zip`;
      setExtra((prev) => [
        { id: `${name}-${now}`, name, at: now, sizeGb: 1.84, kind: 'manual', status: 'ok' },
        ...prev,
      ]);
      logAudit(de.audit.backupMade, name);
      void showInfo(b.done(name));
    }, 100);
  };

  const restore = async () => {
    if (!chosen) return;
    if ((await ask(b.restoreAsk(chosen.name), { danger: true })) !== 'yes') return;
    if (!(await secure({ action: b.restoreAction(chosen.name), auth: true }))) return;
    void notAvailable(b.restoreFeature);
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

export function SchedulesPage() {
  const c = t.schedules;
  const list = useQuery('schedules', (p) => p.listSchedules());
  const [off, setOff] = useState<Set<Schedule['id']>>(new Set());
  // The provider is only read once; the switches hold for the session of the window.
  void getProvider;

  if (list.state === 'loading') return <p className={s.hint}>{de.common.loading}</p>;
  return (
    <div className={s.schedules}>
      <Table
        head={[c.active, c.task, c.time, c.note]}
        rows={(list.data ?? []).map((row) => [
          <Checkbox
            key="on"
            label={<span className={s.srOnly}>{c.switchAria(c[row.id])}</span>}
            checked={row.enabled && !off.has(row.id)}
            onChange={(checked) =>
              setOff((prev) => {
                const next = new Set(prev);
                if (checked) next.delete(row.id);
                else next.add(row.id);
                return next;
              })
            }
            data-schedule={row.id}
          />,
          c[row.id],
          <span key="t">
            <code>{row.time}</code> {c.daily}
          </span>,
          c.notes[row.id],
        ])}
      />
      <div className={s.consoleBar}>
        <Button onClick={() => void notAvailable(c.addFeature)}>{c.add}</Button>
      </div>
    </div>
  );
}
