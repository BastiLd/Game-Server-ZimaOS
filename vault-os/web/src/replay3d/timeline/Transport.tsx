'use client';

// Transport bar of REPLAY.exe (PLAN 11.7): start, -10 s, tick back, play or pause, tick
// forward, +10 s, end; the speed, auto slow motion, loop and the large time. (Opus 5.5)
import { useStore } from 'zustand';
import { de } from '@/i18n/de';
import { Button, Checkbox, Select } from '@/ui';
import { clockText } from '../choreo/time';
import { type ReplayEngine, SPEEDS, TICK_MS } from '../engine';
import s from './transport.module.css';

const t = de.replay.transport;

const Svg = ({ d }: { d: string }) => (
  <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" shapeRendering="crispEdges">
    <path d={d} fill="currentColor" />
  </svg>
);

const GLYPHS = {
  start: 'M1 1h2v10H1zM13 1v10L4 6z',
  tickBack: 'M10 1v10L3 6zM11 1h2v10h-2z',
  play: 'M3 1v10l9-5z',
  pause: 'M3 1h3v10H3zM8 1h3v10H8z',
  tickForward: 'M4 1v10l7-5zM1 1h2v10H1z',
  end: 'M11 1h2v10h-2zM1 1v10l9-5z',
} as const;

export function Transport({ engine, disabled }: { engine: ReplayEngine; disabled: boolean }) {
  const playing = useStore(engine.store, (ui) => ui.playing);
  const speed = useStore(engine.store, (ui) => ui.speed);
  const slowmo = useStore(engine.store, (ui) => ui.slowmo);
  const loop = useStore(engine.store, (ui) => ui.loop);
  const loopOn = useStore(engine.store, (ui) => ui.loopOn);
  const to = useStore(engine.store, (ui) => ui.to);
  const from = useStore(engine.store, (ui) => ui.from);
  // The large time follows every frame (only this text re-renders).
  const time = useStore(engine.store, (ui) => Math.round(ui.t));

  return (
    <div className={s.transport} role="group" aria-label={t.aria} data-transport>
      <Button
        size="small"
        title={t.start}
        aria-label={t.start}
        disabled={disabled}
        onClick={() => engine.seek(from)}
      >
        <Svg d={GLYPHS.start} />
      </Button>
      <Button size="small" title={t.back10Title} disabled={disabled} onClick={() => engine.step(-10_000)}>
        {t.back10}
      </Button>
      <Button
        size="small"
        title={t.tickBack}
        aria-label={t.tickBack}
        disabled={disabled}
        onClick={() => engine.step(-TICK_MS)}
      >
        <Svg d={GLYPHS.tickBack} />
      </Button>
      <Button
        size="small"
        className={s.play}
        title={playing ? t.pause : t.play}
        aria-label={playing ? t.pause : t.play}
        pressed={playing}
        disabled={disabled}
        data-replay-play
        onClick={() => engine.toggle()}
      >
        <Svg d={playing ? GLYPHS.pause : GLYPHS.play} />
      </Button>
      <Button
        size="small"
        title={t.tickForward}
        aria-label={t.tickForward}
        disabled={disabled}
        onClick={() => engine.step(TICK_MS)}
      >
        <Svg d={GLYPHS.tickForward} />
      </Button>
      <Button size="small" title={t.forward10Title} disabled={disabled} onClick={() => engine.step(10_000)}>
        {t.forward10}
      </Button>
      <Button
        size="small"
        title={t.end}
        aria-label={t.end}
        disabled={disabled}
        onClick={() => engine.seek(to)}
      >
        <Svg d={GLYPHS.end} />
      </Button>
      <span className={s.sep} />
      <Select
        label={t.speed}
        value={String(speed)}
        width={78}
        disabled={disabled}
        options={SPEEDS.map((value) => ({ value: String(value), label: t.speedValue(value) }))}
        onChange={(value) => engine.setSpeed(Number(value))}
      />
      <Checkbox
        label={t.slowmo}
        checked={slowmo}
        disabled={disabled || engine.still}
        onChange={(checked) => engine.setSlowmo(checked)}
      />
      <Button
        size="small"
        pressed={Boolean(loop) && loopOn}
        disabled={disabled || !loop}
        onClick={() => engine.toggleLoop()}
      >
        {t.loop}
      </Button>
      <span className={s.time} data-replay-time={time}>
        <strong>{clockText(time)}</strong>
        <small>{t.total(clockText(to))}</small>
      </span>
    </div>
  );
}
