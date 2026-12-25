'use client';

import { Fragment, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import type { ThemeName } from '@/config/brand';
import { LIVE } from '@/config/live';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { ask } from '@/os/dialogs';
import { TILE, type TileName } from '@/replay3d/world/blocks';
import { placeholderTile } from '@/replay3d/world/atlas';
import { textures, useTextureVersion, type Picture } from '@/textures';
import { itemPicture } from '@/textures/draw';
import { importPack, packReader } from '@/textures/load';
import { TILE_SOURCES, USED_ITEM_IDS } from '@/textures/map';
import { PackError } from '@/textures/pack';
import { packTiles } from '@/textures/tiles';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Checkbox, Icon, Panel, ProgressBar, Tabs, Toolbar, cx } from '@/ui';
import { ItemIcon } from '../shared/ItemIcon';
import { TextureCanvas } from '../shared/TextureCanvas';
import type { AppWindowProps } from '../registry';
import { ServersTab } from './ServersTab';
import s from './textures.module.css';

const t = de.textures;

interface Reading {
  name: string;
  done: number;
  total: number;
}

const isPack = (file: File): boolean => /\.(zip|jar)$/i.test(file.name) || file.type.includes('zip');

/** A pack version of one key as a small picture. */
/** (Opus 5.6) "diamond_pickaxe" may only break behind the underscore. */
const breakable = (id: string): ReactNode =>
  id.split('_').map((part, i) => (
    <Fragment key={i}>
      {i ? (
        <>
          _<wbr />
        </>
      ) : null}
      {part}
    </Fragment>
  ));

function Version({ packId, keyName, size = 32 }: { packId: string; keyName: string; size?: number }) {
  const image = textures().image(packId, keyName);
  if (!image) return <span className={s.blank} style={{ width: size, height: size }} />;
  const picture: Picture = {
    width: image.width,
    height: image.height,
    data: image.frames[0] as Uint8Array,
    packId,
  };
  return <TextureCanvas picture={picture} size={size} data-texture-version={`${packId}|${keyName}`} />;
}

function PacksTab({ busy }: { busy: boolean }) {
  useTextureVersion();
  const store = textures();
  const list = store.list();
  const report = store.report();
  if (list.length === 0)
    return (
      <div className={s.emptyState}>
        <Icon name="textures" size={32} />
        <p>{t.empty}</p>
      </div>
    );
  return (
    <div className={s.tableWrap}>
      <p className={s.rule}>{t.rule}</p>
      <table className={s.table} aria-label={t.tabs.packs}>
        <thead>
          <tr>
            <th>{t.columns.rank}</th>
            <th>{t.columns.on}</th>
            <th>{t.columns.name}</th>
            <th className={s.num}>{t.columns.total}</th>
            <th className={s.num}>{t.columns.added}</th>
            <th className={s.num}>{t.columns.duplicates}</th>
            <th className={s.num}>{t.columns.identical}</th>
            <th className={s.num}>{t.columns.otherSize}</th>
            <th>{t.columns.actions}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((pack, i) => {
            const r = report[i];
            return (
              <tr
                key={pack.id}
                data-pack={pack.name}
                data-pack-rank={i + 1}
                aria-label={t.packAria(pack.name)}
              >
                <td className={s.num}>{i + 1}</td>
                <td>
                  <Checkbox
                    checked={pack.enabled}
                    label={<span className={s.srOnly}>{t.enable(pack.name)}</span>}
                    disabled={busy}
                    onChange={(on) => void store.setEnabled(pack.id, on)}
                    data-pack-enabled={pack.name}
                  />
                </td>
                <td>
                  <div className={s.packName}>{pack.name}</div>
                  <div className={s.dim}>
                    {pack.fileName} · {t.format(pack.packFormat)}
                    {r && r.overrides ? ` · ${t.overrides(r.overrides)}` : ''}
                  </div>
                  {r && r.skipped ? <div className={s.dim}>{t.skipped(r.skipped)}</div> : null}
                </td>
                <td className={s.num} data-count="total">
                  {r?.total ?? 0}
                </td>
                <td className={s.num} data-count="added">
                  {pack.enabled ? r?.added : t.off}
                </td>
                <td className={s.num} data-count="duplicates">
                  {pack.enabled ? r?.duplicates : '–'}
                </td>
                <td className={s.num} data-count="identical">
                  {pack.enabled ? r?.identical : '–'}
                </td>
                <td className={s.num} data-count="otherSize">
                  {pack.enabled ? r?.otherSize : '–'}
                </td>
                <td>
                  <div className={s.actions}>
                    <Button
                      size="small"
                      aria-label={`${t.up}: ${pack.name}`}
                      title={t.up}
                      disabled={busy || i === 0}
                      onClick={() => void store.move(pack.id, -1)}
                      data-pack-up={pack.name}
                    >
                      ▲
                    </Button>
                    <Button
                      size="small"
                      aria-label={`${t.down}: ${pack.name}`}
                      title={t.down}
                      disabled={busy || i === list.length - 1}
                      onClick={() => void store.move(pack.id, 1)}
                      data-pack-down={pack.name}
                    >
                      ▼
                    </Button>
                    <Button
                      size="small"
                      aria-label={`${t.remove}: ${pack.name}`}
                      disabled={busy}
                      onClick={() => void store.remove(pack.id)}
                      data-pack-remove={pack.name}
                    >
                      {t.remove}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DuplicatesTab() {
  useTextureVersion();
  const store = textures();
  const duplicates = store.duplicates();
  const overrides = store.overrides();
  if (duplicates.length === 0) return <p className={s.rule}>{t.noDuplicates}</p>;
  return (
    <div className={s.tableWrap}>
      <p className={s.rule}>{t.duplicatesIntro}</p>
      <ul className={s.dupList} aria-label={t.tabs.duplicates}>
        {duplicates.map((dup) => (
          <li key={dup.key} className={s.dup} data-duplicate={dup.key}>
            <code className={s.key}>{dup.key}</code>
            <div className={s.versions}>
              {dup.versions.map((v) => {
                const used = v.packId === dup.winner;
                const same = v.hash === dup.versions.find((x) => x.packId === dup.winner)?.hash;
                return (
                  <div key={v.packId} className={cx(s.version, used && s.versionUsed)}>
                    <Version packId={v.packId} keyName={dup.key} />
                    <div>
                      <div>{store.packName(v.packId)}</div>
                      <div className={s.dim}>
                        {t.sizeOf(v.width, v.height)}
                        {!used && same ? ` · ${t.identical}` : ''}
                      </div>
                      {used ? (
                        <strong className={s.badge}>{t.inUse}</strong>
                      ) : (
                        <Button
                          size="small"
                          onClick={() => void store.setOverride(dup.key, v.packId)}
                          data-take={`${dup.key}|${store.packName(v.packId)}`}
                        >
                          {t.takeThis}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
              {overrides[dup.key] ? (
                <Button size="small" onClick={() => void store.setOverride(dup.key, null)}>
                  {t.backToOrder}
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const TILE_NAMES = Object.keys(TILE) as TileName[];

function TilePicture({ tile, theme, picture }: { tile: number; theme: ThemeName; picture: Picture | null }) {
  const fallback = useMemo(() => placeholderTile(tile, theme), [tile, theme]);
  return <TextureCanvas picture={picture ?? fallback} size={32} />;
}

function PreviewTab() {
  useTextureVersion();
  const theme = useTheme();
  const store = textures();
  const tiles = packTiles(store);
  const items = USED_ITEM_IDS.map((id) => ({ id, from: itemPicture(store, id)?.packId ?? null }));
  const packed = items.filter((i) => i.from).length + TILE_NAMES.filter((n) => tiles[TILE[n]]).length;
  return (
    <div className={s.tableWrap}>
      <p className={s.rule}>{t.previewIntro(packed, items.length + TILE_NAMES.length)}</p>
      <h3 className={s.subhead}>{t.previewItems}</h3>
      <ul className={s.grid} aria-label={t.previewItems}>
        {items.map(({ id, from }) => (
          <li
            key={id}
            className={cx(s.cell, !from && s.placeholder)}
            data-preview-item={id}
            data-source={from ? 'pack' : 'placeholder'}
            data-source-name={from ? store.packName(from) : undefined}
          >
            <ItemIcon id={id} size={32} />
            <span className={s.cellName}>{breakable(id)}</span>
            <span className={s.dim}>{from ? t.sourceIs(store.packName(from)) : t.placeholder}</span>
          </li>
        ))}
      </ul>
      <h3 className={s.subhead}>{t.previewBlocks}</h3>
      <ul className={s.grid} aria-label={t.previewBlocks}>
        {TILE_NAMES.map((name) => {
          const tile = tiles[TILE[name]];
          const source = TILE_SOURCES[name];
          return (
            <li
              key={name}
              className={cx(s.cell, !tile && s.placeholder)}
              data-preview-tile={name}
              data-source={tile ? 'pack' : 'placeholder'}
              data-source-name={tile ? store.packName(tile.packId) : undefined}
            >
              <TilePicture
                tile={TILE[name]}
                theme={theme}
                picture={
                  tile
                    ? { width: tile.width, height: tile.height, data: tile.data, packId: tile.packId }
                    : null
                }
              />
              <span className={s.cellName}>
                {breakable(source ? (source.keys[0] ?? name).replace('minecraft:', '') : name)}
              </span>
              <span className={s.dim}>{tile ? t.sourceIs(store.packName(tile.packId)) : t.placeholder}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** TEXTUREN.exe (round after stage 10, part B): resource packs, kept only in this browser. (Opus 5.5) */
export default function Textures(_props: AppWindowProps) {
  useTextureVersion();
  const store = textures();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [messages, setMessages] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [tab, setTab] = useState('packs');
  const [reader, setReader] = useState<string | null>(null);
  const list = store.list();

  const load = async (files: File[]) => {
    const found: string[] = [];
    const versions: string[] = [];
    for (const file of files) {
      setReading({ name: file.name, done: 0, total: 0 });
      try {
        if (!isPack(file)) throw new PackError('not-zip');
        const id = await importPack(store, file, (done, total) =>
          setReading({ name: file.name, done, total }),
        );
        const base = store.bases().find((b) => store.packName(id) === t.servers.fixed(b.version));
        if (base) versions.push(t.servers.addedBase(store.packName(id), base.count));
      } catch (error) {
        const code = error instanceof PackError ? error.code : 'corrupt';
        found.push(t.errorOf(file.name, t.errors[code] ?? t.errors.corrupt ?? ''));
      }
    }
    setReading(null);
    setReader(packReader());
    setMessages(found);
    setAdded(versions);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const files = [...event.dataTransfer.files];
    if (files.length && !reading) void load(files);
  };

  const removeAll = async () => {
    const answer = await ask(t.removeAllAsk, { title: t.removeAllTitle, danger: true });
    if (answer === 'yes') await store.removeAll();
  };

  const used = new Set(list.filter((p) => p.enabled).map((p) => p.id));
  return (
    <AppFrame
      scroll={false}
      toolbar={
        <Toolbar>
          <Button onClick={() => input.current?.click()} disabled={Boolean(reading)} data-textures="add">
            {t.add}
          </Button>
          <Button
            onClick={() => void removeAll()}
            disabled={Boolean(reading) || list.length === 0}
            data-textures="remove-all"
          >
            {t.removeAll}
          </Button>
        </Toolbar>
      }
      status={[t.status(list.length, used.size), ...(LIVE ? [] : [t.statusShown(store.shown().name)])]}
    >
      <div
        className={cx(s.root, dragging && s.dragging)}
        onDragOver={(event) => {
          event.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setDragging(false);
        }}
        onDrop={onDrop}
        data-textures-root="true"
        data-textures-reader={reader ?? undefined}
      >
        <input
          ref={input}
          type="file"
          accept=".zip,.jar,application/zip,application/java-archive"
          multiple
          hidden
          aria-label={t.addAria}
          data-textures="input"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            if (files.length) void load(files);
          }}
        />
        <Panel variant="sunken" className={s.notice}>
          <Icon name="info" size={16} />
          <span data-textures="notice">{t.notice}</span>
        </Panel>
        <div className={s.drop} aria-live="polite">
          {reading ? (
            <div className={s.reading} data-textures="reading">
              <span>
                {reading.total
                  ? t.reading(reading.name, reading.done, reading.total)
                  : t.opening(reading.name)}
              </span>
              <ProgressBar
                value={reading.total ? (reading.done / reading.total) * 100 : undefined}
                label={reading.name}
              />
            </div>
          ) : (
            <span>{dragging ? t.dropActive : t.drop}</span>
          )}
        </div>
        {messages.length ? (
          <Panel variant="sunken" className={s.errors} data-textures="errors">
            <strong>{t.errorTitle}</strong>
            <ul>
              {messages.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <Button size="small" onClick={() => setMessages([])}>
              {t.dismiss}
            </Button>
          </Panel>
        ) : null}
        {added.length ? (
          <Panel variant="sunken" className={s.notice} data-textures="added">
            <Icon name="info" size={16} />
            <span>{added.join(' ')}</span>
          </Panel>
        ) : null}
        <Tabs
          className={s.tabs}
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'packs', label: t.tabs.packs, content: <PacksTab busy={Boolean(reading)} /> },
            // (Opus 5.6) Only CraftControl can fetch the textures of a Minecraft version.
            ...(LIVE ? [] : [{ id: 'servers', label: t.tabs.servers, content: <ServersTab /> }]),
            { id: 'duplicates', label: t.tabs.duplicates, content: <DuplicatesTab /> },
            { id: 'preview', label: t.tabs.preview, content: <PreviewTab /> },
          ]}
        />
      </div>
    </AppFrame>
  );
}
