'use client';

import { useState, type PointerEvent } from 'react';
import { fmtClock } from '@/data/time';
import { de } from '@/i18n/de';
import s from './shared.module.css';

export interface ChartPoint {
  at: number;
  value: number;
}

const W = 400;
const H = 120;

/** A line chart drawn as SVG, with a crosshair that follows the pointer (PLAN 9.14). */
export function LineChart({
  title,
  points,
  min,
  max,
  color,
  format,
  limit,
  testId,
}: {
  title: string;
  points: ChartPoint[];
  min: number;
  max: number;
  color: string;
  format: (value: number) => string;
  limit?: { value: number; label: string };
  testId?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const count = points.length;
  const x = (i: number): number => (count <= 1 ? 0 : (i / (count - 1)) * W);
  const y = (value: number): number =>
    H - 4 - ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * (H - 8);
  const path = points
    .map((point, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(point.value).toFixed(1)}`)
    .join(' ');
  const last = points[count - 1];
  const shown = hover !== null ? points[hover] : undefined;
  const t = de.panel.resources;

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    if (count === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / Math.max(1, box.width);
    setHover(Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))));
  };

  return (
    <div className={s.chart} data-chart={testId}>
      <div className={s.chartHead}>
        <span className={s.chartTitle}>{title}</span>
        <span className={s.chartValue} data-chart-value="true">
          {last ? format(last.value) : ''}
        </span>
      </div>
      <svg
        className={s.chartSvg}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t.chartAria(title, last ? format(last.value) : '')}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} className={s.chartGrid} x1={0} x2={W} y1={H * f} y2={H * f} />
        ))}
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} className={s.chartGrid} x1={W * f} x2={W * f} y1={0} y2={H} />
        ))}
        {limit ? (
          <line className={s.chartLimit} x1={0} x2={W} y1={y(limit.value)} y2={y(limit.value)} />
        ) : null}
        <path className={s.chartLine} d={path} style={{ stroke: color }} />
        {hover !== null && shown ? (
          <>
            <line className={s.chartCross} x1={x(hover)} x2={x(hover)} y1={0} y2={H} />
            <line className={s.chartCross} x1={0} x2={W} y1={y(shown.value)} y2={y(shown.value)} />
          </>
        ) : null}
      </svg>
      <div className={s.chartFoot}>
        <span data-chart-hover="true">{shown ? t.at(fmtClock(shown.at), format(shown.value)) : ''}</span>
        {limit ? <span className={s.chartLimitLabel}>{limit.label}</span> : null}
      </div>
    </div>
  );
}
