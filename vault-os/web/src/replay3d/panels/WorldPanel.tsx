'use client';

// (Opus 5.5) Round after stage 10, part C: the WELT area of REPLAY.exe. Shows the scene file
// (name, size, chunk columns, block kinds), the chunk selection and "3D-Welt erstellen" with
// a progress bar (chunks x of y, triangles, duration) and the report of the last build.
import { useMemo, useState } from 'react';
import { de } from '@/i18n/de';
import { Button, GroupBox, ProgressBar, Radio } from '@/ui';
import type { BuildProgress } from '../world/build';
import type { SceneBuild } from '../world/useSceneBuild';
import { focusColumn, selectColumns, type Selection, type VaultScene } from '../world/vaultscene';
import s from './panels.module.css';

const t = de.replay.world;
const RADII = [1, 2, 4, 8] as const;
/** From this many cells on the build gets the hint "Kann dauern". */
const SLOW_CELLS = 8_000_000;

const number = (n: number): string => n.toLocaleString('de-DE');
const kb = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`
    : `${(bytes / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} KB`;
const seconds = (ms: number): string =>
  (ms / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Selections that make sense for a file: a radius as large as the file is "Alle". */
export function selectionsFor(scene: VaultScene): Selection[] {
  const [fx, fz] = focusColumn(scene);
  const reach = scene.chunks.reduce((max, c) => Math.max(max, Math.abs(c.cx - fx), Math.abs(c.cz - fz)), 0);
  return [
    { mode: 'important' },
    ...RADII.filter((r) => r < reach).map((radius) => ({ mode: 'radius', radius }) as Selection),
    { mode: 'all' },
  ];
}

const keyOf = (selection: Selection): string =>
  selection.mode === 'radius' ? `radius-${selection.radius}` : selection.mode;
const labelOf = (selection: Selection): string =>
  selection.mode === 'radius' ? t.modes.radius(selection.radius) : t.modes[selection.mode];

/** Share of the whole build, for the bar: decoding a third, light a tenth, meshes the rest. */
export function buildFraction(progress: BuildProgress | null): number {
  if (!progress) return 0;
  const f = progress.total > 0 ? progress.done / progress.total : 0;
  if (progress.phase === 'decode') return 0.3 * f;
  if (progress.phase === 'light') return 0.3;
  return 0.4 + 0.6 * f;
}

export function WorldPanel({
  build,
  important,
  onBuild,
}: {
  build: SceneBuild | null;
  important: readonly [number, number][];
  onBuild: (selection: Selection) => void;
}) {
  const scene = build?.scene ?? null;
  const options = useMemo(() => (scene ? selectionsFor(scene) : []), [scene]);
  const [choice, setChoice] = useState<string | null>(null);
  const current = build ? keyOf(build.selection) : 'important';
  const chosen = options.find((o) => keyOf(o) === (choice ?? current)) ?? options[0] ?? null;
  const columns = useMemo(
    () => (scene && chosen ? selectColumns(scene, chosen, important) : []),
    [scene, chosen, important],
  );
  if (!build) return <div className={s.page} />;
  const building = build.status === 'building' || build.status === 'reading';
  const height = scene ? scene.bounds.y1 - scene.bounds.y0 : 0;
  const slow = columns.length * 256 * height >= SLOW_CELLS;
  const report = build.built?.report ?? null;
  const b = build.info?.bounds;
  const elapsed = building ? build.elapsed : build.ms;
  return (
    <div className={s.page} data-world-panel data-world-status={build.status}>
      <dl className={s.facts}>
        <dt>{t.file}</dt>
        <dd data-world-file>{build.name}</dd>
        {build.info && (
          <>
            <dt>{t.size}</dt>
            <dd data-world-bytes={build.info.bytes}>{kb(build.info.bytes)}</dd>
            <dt>{t.chunks}</dt>
            <dd data-world-chunks={build.info.chunks}>{build.info.chunks}</dd>
            <dt>{t.kinds}</dt>
            <dd>{build.info.kinds}</dd>
          </>
        )}
        {b && (
          <>
            <dt>{t.bounds}</dt>
            <dd>{t.boundsValue(`${b.x0}…${b.x1 - 1}`, `${b.y0}…${b.y1 - 1}`, `${b.z0}…${b.z1 - 1}`)}</dd>
          </>
        )}
      </dl>
      {build.error && (
        <p className={s.note} role="alert" data-world-error={build.error}>
          {t.error(build.error)}
        </p>
      )}
      {scene && (
        <GroupBox title={t.load}>
          <div className={s.worldModes} role="radiogroup" aria-label={t.load}>
            {options.map((option) => (
              <Radio
                key={keyOf(option)}
                name="replay-world-selection"
                label={labelOf(option)}
                checked={chosen !== null && keyOf(chosen) === keyOf(option)}
                disabled={building}
                data-world-mode={keyOf(option)}
                onChange={(on) => on && setChoice(keyOf(option))}
              />
            ))}
          </div>
          <p className={s.note} data-world-selected={columns.length}>
            {t.selected(columns.length, scene.chunks.length)}
          </p>
          {slow && <p className={s.note}>{t.slow}</p>}
          <Button
            isDefault
            disabled={building || !chosen}
            data-world-build
            onClick={() => chosen && onBuild(chosen)}
          >
            {t.build}
          </Button>
        </GroupBox>
      )}
      {building && (
        <div className={s.worldProgress} role="status" aria-live="polite" data-world-progress>
          <ProgressBar value={Math.round(buildFraction(build.progress) * 100)} label={t.build} />
          <span>
            {build.progress ? t.phases[build.progress.phase] : t.phases.decode}
            {build.progress && build.progress.phase !== 'light'
              ? ` · ${t.progress(build.progress.done, build.progress.total)}`
              : ''}
            {build.progress?.phase === 'mesh' ? ` · ${t.triangles(number(build.progress.triangles))}` : ''}
            {` · ${t.duration(seconds(elapsed))}`}
          </span>
        </div>
      )}
      {report && (
        <>
          <h3 className={s.heading}>{t.current}</h3>
          <dl
            className={s.facts}
            data-world-report
            data-world-triangles={report.triangles}
            data-world-built={report.built.length}
            data-world-where={report.where}
          >
            <dt>{t.load}</dt>
            <dd>{labelOf(build.selection)}</dd>
            <dd className={s.factsWide}>{t.built(report.built.length, report.selected)}</dd>
            <dd className={s.factsWide}>
              {t.triangles(number(report.triangles))} · {t.duration(seconds(build.ms))}
            </dd>
            <dd className={s.factsWide} data-world-unknown={report.unknown}>
              {report.unknown > 0 ? t.unknown(number(report.unknown)) : t.noUnknown}
            </dd>
          </dl>
          {report.limit && (
            <p className={s.note} role="status" data-world-limit={report.limit}>
              {report.limit === 'budget' ? t.budget : t.memory}
            </p>
          )}
        </>
      )}
      {build.status === 'fallback' && <p className={s.note}>{t.fallback}</p>}
      <p className={s.note}>{t.hint}</p>
    </div>
  );
}
