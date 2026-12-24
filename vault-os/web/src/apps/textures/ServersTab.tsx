'use client';

// (Opus 5.6) Tab "Server" of TEXTUREN.exe: which packs a server shows and which Minecraft
// version fills the gaps. The order is always the same and is written below every server:
// pack 1, pack 2, …, the chosen Minecraft version, the placeholders.
import { useState } from 'react';
import { de } from '@/i18n/de';
import { fmtBytes } from '@/data/format';
import { textures, useTextureVersion } from '@/textures';
import { connectPanel, loadBase, syncBases, usePanelStore } from '@/textures/panel';
import type { BaseChoice } from '@/textures/persist';
import { KNOWN_VERSIONS, type TextureServer } from '@/textures/servers';
import type { TextureStore } from '@/textures/store';
import { Button, Checkbox, GroupBox, ProgressBar, Radio, Select, type SelectOption } from '@/ui';
import s from './textures.module.css';

const t = de.textures.servers;

function baseOptions(
  versions: readonly string[],
  store: TextureStore,
  autoVersion: string | null,
  chosen?: BaseChoice,
): Array<SelectOption<string>> {
  const all = new Set([...versions, ...store.bases().map((base) => base.version)]);
  if (chosen && chosen !== 'auto' && chosen !== 'none') all.add(chosen);
  const sorted = [...all].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  return [
    { value: 'auto', label: t.auto(autoVersion) },
    { value: 'none', label: t.none },
    ...sorted.map((version) => ({ value: version, label: t.fixed(version) })),
  ];
}

/** What is known about the Minecraft textures of one server, and what can be done about it. */
function BaseState({ server }: { server: TextureServer }) {
  const store = textures();
  if (store.look(server.id).base === 'none') return <span className={s.dim}>{t.placeholders}</span>;
  const version = store.baseVersion(server.id);
  if (!version) return <span>{t.noVersion}</span>;
  const base = store.bases().find((b) => b.version === version);
  if (base) return <span data-base-state="ready">{t.ready(base.count)}</span>;
  const status = store.statusOf(version);
  if (status?.state === 'loading')
    return (
      <span className={s.baseState} data-base-state="loading">
        <span>{t.loading(status.done, status.total)}</span>
        <ProgressBar
          value={status.total ? (status.done / status.total) * 100 : undefined}
          label={t.fixed(version)}
        />
      </span>
    );
  return (
    <span className={s.baseState} data-base-state={status ? 'error' : 'missing'}>
      <span>{status ? (t.errors[status.code] ?? t.errors.corrupt) : t.missing}</span>
      <Button size="small" onClick={() => void loadBase(store, version)}>
        {status ? t.retry : t.load}
      </Button>
    </span>
  );
}

export function ServersTab() {
  useTextureVersion();
  const store = textures();
  const panel = usePanelStore();
  const servers = store.serverList();
  const shown = store.shown();
  const everywhere = store.everywhere();
  const [allBase, setAllBase] = useState<BaseChoice>('auto');
  const versions = panel.versions.length ? panel.versions : KNOWN_VERSIONS;
  const wanted = store.wantedVersions();
  const bases = store.bases();

  const choose = async (ids: string[], base: BaseChoice) => {
    await store.setLook(ids, { base });
    await syncBases(store);
  };

  return (
    <div className={s.tableWrap} data-textures-servers={panel.state}>
      <p className={s.rule}>
        {t.source[panel.state]}{' '}
        {panel.state === 'offline' || panel.state === 'auth' ? (
          <Button size="small" onClick={() => void connectPanel(store)}>
            {t.retry}
          </Button>
        ) : null}
      </p>
      <GroupBox title={t.everywhereTitle} className={s.everywhere}>
        <Checkbox
          checked={everywhere}
          label={t.everywhere}
          onChange={(on) => void store.setEverywhere(on)}
          data-textures-everywhere="true"
        />
        <p className={s.dim}>{everywhere ? t.everywhereHint : t.everywhereOff}</p>
        <div className={s.allBase}>
          <Select
            label={t.allBase}
            value={allBase}
            options={baseOptions(versions, store, null)}
            onChange={setAllBase}
            width={290}
          />
          <Button
            onClick={() =>
              void choose(
                servers.map((server) => server.id),
                allBase,
              )
            }
            data-textures="apply-all"
          >
            {t.apply}
          </Button>
        </div>
      </GroupBox>
      <table className={s.table} aria-label={t.tableAria}>
        <thead>
          <tr>
            <th>{t.columns.shown}</th>
            <th>{t.columns.server}</th>
            <th>{t.columns.packs}</th>
            <th>{t.columns.base}</th>
            <th>{t.columns.state}</th>
          </tr>
        </thead>
        {servers.map((server) => {
          const look = store.look(server.id);
          const version =
            server.version.toLowerCase() === 'latest' ? t.latest(server.resolved) : server.version;
          const steps = store.chain(server.id).map((step, i) => t.step(i + 1, step.name, step.fills));
          return (
            <tbody key={server.id} data-texture-server={server.id}>
              <tr className={s.serverRow}>
                <td>
                  <Radio
                    name="texture-server"
                    checked={server.id === shown.id}
                    label={<span className={s.srOnly}>{t.show(server.name)}</span>}
                    onChange={() => void store.show(server.id)}
                    data-server-shown={server.id}
                  />
                </td>
                <td>
                  <div className={s.packName}>{server.name}</div>
                  <div className={s.dim}>
                    {server.software} {version}
                  </div>
                </td>
                <td>
                  <Checkbox
                    checked={store.usesPacks(server.id)}
                    disabled={everywhere}
                    label={<span className={s.srOnly}>{t.packsOf(server.name)}</span>}
                    onChange={(packs) => void store.setLook([server.id], { packs })}
                    data-server-packs={server.id}
                  />
                </td>
                <td>
                  <Select
                    aria-label={t.baseOf(server.name)}
                    value={look.base}
                    options={baseOptions(versions, store, server.resolved, look.base)}
                    onChange={(base) => void choose([server.id], base)}
                    width={290}
                  />
                </td>
                <td>
                  <BaseState server={server} />
                </td>
              </tr>
              <tr className={s.chainRow}>
                <td />
                <td colSpan={4} data-server-chain={server.id}>
                  {t.chain} {steps.length ? [...steps, t.rest].join(', ') : t.placeholders}
                </td>
              </tr>
            </tbody>
          );
        })}
      </table>
      <h3 className={s.subhead}>{t.basesTitle}</h3>
      {bases.length ? (
        <ul className={s.bases}>
          {bases.map((base) => (
            <li key={base.version} data-texture-base={base.version}>
              <span>{t.base(base.version, base.count, fmtBytes(base.size))}</span>
              {wanted.includes(base.version) ? (
                <span className={s.dim}>{t.inUse}</span>
              ) : (
                <Button
                  size="small"
                  aria-label={t.removeBase(base.version)}
                  onClick={() => void store.removeBase(base.version)}
                >
                  {de.textures.remove}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.dim}>{t.noBases}</p>
      )}
      <p className={s.dim}>{t.mojang}</p>
    </div>
  );
}
