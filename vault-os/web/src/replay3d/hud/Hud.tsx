'use client';

// Camera overlays of the replay (PLAN 11.6) plus the notices, banners and the end card
// (11.5, 11.7). Values that change every frame come from the live store (ten times a
// second); the rest from the engine store. (Opus 5.5)
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { ItemIcon } from '@/apps/shared/ItemIcon';
import { de } from '@/i18n/de';
import { Button } from '@/ui';
import { itemAt } from '../choreo/state';
import { clockText } from '../choreo/time';
import type { ReplayEngine } from '../engine';
import h from './hud.module.css';

const t = de.replay;

const fmt = (v: number, digits = 1): string => v.toFixed(digits).replace('.', ',');
const coords = (x: number, y: number, z: number): string => t.hud.coords(fmt(x, 2), fmt(y, 2), fmt(z, 2));

/** Noise picture for "SIGNAL VERLOREN" (seeded, drawn once). */
function noiseUrl(): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const image = ctx.createImageData(128, 128);
  let seed = 88492;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const v = (seed >> 16) & 255;
    image.data[i] = v;
    image.data[i + 1] = v;
    image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return `url(${canvas.toDataURL()})`;
}

function Compass({ yaw }: { yaw: number }) {
  // Bearing: N 0, O 90, S 180, W 270 (Minecraft yaw 0 looks south).
  const bearing = (((yaw + 180) % 360) + 360) % 360;
  const marks: { deg: number; text: string; major: boolean }[] = [];
  const names: Record<number, string> = {
    0: t.hud.compass.N,
    90: t.hud.compass.O,
    180: t.hud.compass.S,
    270: t.hud.compass.W,
  };
  for (let d = Math.ceil((bearing - 75) / 15) * 15; d <= bearing + 75; d += 15) {
    const deg = ((d % 360) + 360) % 360;
    const name = names[deg];
    marks.push({ deg: d, text: name ?? (deg % 45 === 0 ? String(deg) : '·'), major: Boolean(name) });
  }
  return (
    <div className={h.compass} data-hud="compass" aria-hidden="true">
      {marks.map((mark) => (
        <span
          key={mark.deg}
          className={h.compassMark}
          data-major={mark.major}
          style={{ left: `${50 + ((mark.deg - bearing) / 150) * 100}%` }}
        >
          {mark.text}
        </span>
      ))}
      <span className={h.compassNeedle} />
    </div>
  );
}

export function Hud({ engine, still }: { engine: ReplayEngine; still: boolean }) {
  const camera = useStore(engine.store, (ui) => ui.camera);
  const target = useStore(engine.store, (ui) => ui.target);
  const hud = useStore(engine.store, (ui) => ui.hud);
  const night = useStore(engine.store, (ui) => ui.night);
  const notice = useStore(engine.store, (ui) => ui.notice);
  const ended = useStore(engine.store, (ui) => ui.ended);
  const capture = useStore(engine.store, (ui) => ui.capture);
  const freeSpeed = useStore(engine.store, (ui) => ui.freeSpeed);
  const tenth = useStore(engine.store, (ui) => Math.floor(ui.t / 100));
  const live = useStore(engine.live);
  const noise = useMemo(() => noiseUrl(), []);
  const time = tenth * 100;
  const tNow = engine.ui.t;

  const item = itemAt(engine.data, engine.tracks, tNow);
  const pose = live.target;
  const gait = pose ? t.gait[pose.gait] : '';
  const markerTarget = engine.cameras.marker.target;

  // Banners and notices of the scene (PLAN 11.5).
  const at = (kind: string): number =>
    engine.data.events.find((event) => event.kind === kind)?.t ?? Number.NaN;
  const lockdown = at('lockdown');
  const teleport = at('teleport');
  const server = at('server');
  const pin = at('pin');
  const code = at('code');
  const showLockdown = time >= lockdown && time < teleport;
  const showServer = time >= server && time < server + 6000;
  const adminNotice =
    time >= code && time < code + 4000
      ? t.notices.code
      : time >= pin && time < pin + 4000
        ? t.notices.pin
        : null;

  const lost = live.lost && (camera === 'pov' || camera === 'bodycam');
  const selectedSlot = item.holder === target && item.slot?.startsWith('Hotbar') ? 4 : 1;
  const hotbarItem = item.holder === target && item.state === 'held' && item.slot?.startsWith('Hotbar');

  return (
    <div
      className={h.hud}
      data-hud-camera={camera}
      data-hud={hud ? 'on' : 'off'}
      data-banner={(hud && showLockdown) || undefined}
    >
      {hud && camera === 'pov' && !lost && (
        <>
          <div className={h.topLeft}>
            <span className={h.chip} data-hud="pov-title">
              {t.hud.pov(target, gait)}
            </span>
          </div>
          <span className={h.cross} />
          <div className={h.bottomCenter}>
            <div className={h.hotbar} role="img" aria-label={t.hud.hotbar}>
              {Array.from({ length: 9 }, (_, i) => (
                <span
                  key={i}
                  className={h.slot}
                  data-selected={i + 1 === selectedSlot}
                  title={t.hud.slot(i + 1)}
                >
                  <span className={h.slotNo}>{i + 1}</span>
                  {hotbarItem && i + 1 === 4 ? <ItemIcon id="iron_shovel" size={24} /> : null}
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      {hud && camera === 'bodycam' && !lost && (
        <>
          <span className={h.frame} />
          <div className={h.topLeft}>
            <span className={`${h.chip} ${h.rec}`}>
              <span className={h.recDot} />
              {t.hud.rec}
            </span>
            <span className={h.chip} data-hud="bodycam-time">
              {`${t.hud.date} ${clockText(time, false)}.${Math.floor((time % 1000) / 100)}`}
            </span>
          </div>
          <div className={h.topRight}>
            <span className={h.chip}>{t.hud.wearer(target)}</span>
            {pose && <span className={h.chip}>{coords(pose.x, pose.y, pose.z)}</span>}
            {night && <span className={`${h.chip} ${h.night}`}>{t.hud.night}</span>}
          </div>
          <span className={`${h.chip} ${h.camName}`}>{t.hud.bodycamName}</span>
        </>
      )}

      {lost && (
        <div className={h.lost} style={{ ['--noise' as string]: noise }} data-hud="signal-lost">
          <span className={h.lostText}>{t.hud.signalLost}</span>
        </div>
      )}

      {hud && camera === 'drone' && (
        <>
          <Compass yaw={live.camera.yaw} />
          <div className={h.bottomLeft}>
            <div className={h.card} data-hud="drone-card">
              <strong>{target}</strong>
              {pose ? (
                <>
                  <span>{gait}</span>
                  <span className={h.dim}>{coords(pose.x, pose.y, pose.z)}</span>
                </>
              ) : (
                <span>{t.hud.targetGone}</span>
              )}
            </div>
          </div>
          {live.lost && <span className={`${h.chip} ${h.notice}`}>{t.hud.targetGone}</span>}
        </>
      )}

      {hud && camera === 'free' && (
        <>
          <span className={h.crossSmall} />
          <div className={h.topLeft}>
            <span className={h.chip} data-hud="free-coords">
              {coords(...live.camera.position)}
            </span>
            <span className={h.chip}>{t.hud.view(fmt(live.camera.yaw), fmt(live.camera.pitch))}</span>
            <span className={h.chip}>{t.hud.speed(freeSpeed)}</span>
          </div>
          <div className={h.bottomCenter}>
            <span className={h.chip}>{capture ? t.hud.captureOn : t.hud.captureOff}</span>
          </div>
        </>
      )}

      {hud && camera === 'marker' && (
        <div className={h.topLeft}>
          <span className={h.chip} data-hud="marker-target">
            {t.hud.markerTarget(
              markerTarget === 'item'
                ? t.item
                : markerTarget === 'chest'
                  ? t.chest
                  : (markerTarget ?? clockText(time, false)),
              fmt(engine.cameras.marker.distance),
            )}
          </span>
        </div>
      )}

      {hud && showLockdown && (
        <div className={h.banner} data-hud="lockdown" style={still ? { animation: 'none' } : undefined}>
          {t.banners.lockdown}
        </div>
      )}
      {hud && showServer && <div className={h.serverBanner}>{t.banners.server(t.serverLine)}</div>}
      {hud && adminNotice && !showLockdown && <div className={h.adminNotice}>{adminNotice}</div>}
      {notice && (
        <span key={notice.id} className={`${h.chip} ${h.notice}`} role="status" data-hud="notice">
          {notice.text}
        </span>
      )}

      {ended && (
        <div className={h.end} data-hud="end">
          <div className={h.endBox}>
            <span>{t.end.title}</span>
            <Button onClick={() => engine.play()}>{t.end.restart}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
