'use client';

import { memo, useMemo } from 'react';
import type { ThemeName } from '@/config/brand';
import { useTheme } from '@/theme/ThemeProvider';
import { ICONS, type IconName } from './art';

export type { IconName } from './art';
export { ICON_NAMES } from './art';

type Cell = { x: number; y: number; w: number; role: string };

// ---- palettes ----------------------------------------------------------------
const REAL: Record<string, string> = {
  '#': '#000000',
  w: '#FFFFFF',
  g: '#C0C0C0',
  k: '#808080',
  r: '#FF0000',
  y: '#FFFF00',
  n: '#000080',
  t: '#00FF00',
};
// Lighter and darker partner inside the same 16-colour palette, for the pixel bevel.
const REAL_LIGHT: Record<string, string> = {
  '#C0C0C0': '#FFFFFF',
  '#808080': '#C0C0C0',
  '#000080': '#0000FF',
  '#008080': '#00FFFF',
  '#008000': '#00FF00',
  '#808000': '#FFFF00',
  '#800000': '#FF0000',
  '#FFFF00': '#FFFFFF',
};
const REAL_DARK: Record<string, string> = {
  '#C0C0C0': '#808080',
  '#FFFFFF': '#C0C0C0',
  '#FFFF00': '#808000',
  '#FF0000': '#800000',
  '#00FF00': '#008000',
  '#808000': '#000000',
};
const WATER: Record<string, string> = {
  '#': '#2B2540',
  w: '#FFFDF7',
  g: '#DCD6E8',
  k: '#A9A0C4',
  r: '#E5604D',
  y: '#F7DE87',
  n: '#9D8CF0',
  t: '#7FD6D0',
};

function parse(rows: string): string[] {
  return rows.split('\n').filter((line) => line.length > 0);
}

/** Merges horizontal runs of the same role into one rectangle. */
function runs(grid: string[], accept: (role: string) => boolean): Cell[] {
  const cells: Cell[] = [];
  grid.forEach((line, y) => {
    let x = 0;
    while (x < line.length) {
      const role = line[x] ?? '.';
      if (role === '.' || !accept(role)) {
        x += 1;
        continue;
      }
      let w = 1;
      while (line[x + w] === role) w += 1;
      cells.push({ x, y, w, role });
      x += w;
    }
  });
  return cells;
}

const at = (grid: string[], x: number, y: number): string => grid[y]?.[x] ?? '.';

function realistic(name: IconName) {
  const icon = ICONS[name];
  const grid = parse(icon.rows);
  const [a, b] = icon.real ?? ['#C0C0C0', '#808080'];
  const color = (role: string) => (role === 'a' ? a : role === 'b' ? b : (REAL[role] ?? '#000000'));
  const base = runs(grid, () => true).map((c) => (
    <rect key={`${c.x}-${c.y}`} x={c.x * 2} y={c.y * 2} width={c.w * 2} height={2} fill={color(c.role)} />
  ));
  // Pixel bevel: a one-pixel light edge top/left and dark edge bottom/right on larger colour areas.
  const edges: React.ReactNode[] = [];
  grid.forEach((line, y) => {
    for (let x = 0; x < line.length; x += 1) {
      const role = line[x] ?? '.';
      if (role === '.' || role === '#') continue;
      const fill = color(role);
      const light = REAL_LIGHT[fill];
      const dark = REAL_DARK[fill];
      const same = (dx: number, dy: number) => at(grid, x + dx, y + dy) === role;
      if (light && !same(0, -1) && same(0, 1))
        edges.push(<rect key={`lt${x}-${y}`} x={x * 2} y={y * 2} width={2} height={1} fill={light} />);
      if (light && !same(-1, 0) && same(1, 0))
        edges.push(<rect key={`ll${x}-${y}`} x={x * 2} y={y * 2} width={1} height={2} fill={light} />);
      if (dark && !same(0, 1) && same(0, -1))
        edges.push(<rect key={`db${x}-${y}`} x={x * 2} y={y * 2 + 1} width={2} height={1} fill={dark} />);
      if (dark && !same(1, 0) && same(-1, 0))
        edges.push(<rect key={`dr${x}-${y}`} x={x * 2 + 1} y={y * 2} width={1} height={2} fill={dark} />);
    }
  });
  return (
    <g shapeRendering="crispEdges">
      {base}
      {edges}
    </g>
  );
}

function pixel(name: IconName) {
  const icon = ICONS[name];
  const grid = parse(icon.rows);
  // At most four colours: black, white and the two of the icon. Roles are mapped in order of appearance.
  const order: string[] = [];
  for (const line of grid)
    for (const role of line) if (!'.#w'.includes(role) && !order.includes(role)) order.push(role);
  const color = (role: string) => {
    if (role === '#') return '#000000';
    if (role === 'w') return '#FFFFFF';
    return order.indexOf(role) === 0 ? icon.pixel[0] : icon.pixel[1];
  };
  return (
    <g shapeRendering="crispEdges">
      {runs(grid, () => true).map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x * 2} y={c.y * 2} width={c.w * 2} height={2} fill={color(c.role)} />
      ))}
    </g>
  );
}

function watercolor(name: IconName) {
  const icon = ICONS[name];
  const grid = parse(icon.rows);
  const [a, b] = icon.water ?? ['#F4A6C0', '#7FD6D0'];
  const color = (role: string) => (role === 'a' ? a : role === 'b' ? b : (WATER[role] ?? '#2B2540'));
  return (
    <g>
      {/* colour wash: slightly larger than the cells and shifted, so it runs over the ink line */}
      <g filter="url(#fx-wc-bleed)" transform="translate(0.9 0.7)" opacity={0.92}>
        {runs(grid, (role) => role !== '#').map((c) => (
          <rect
            key={`${c.x}-${c.y}`}
            x={c.x * 2 - 0.4}
            y={c.y * 2 - 0.4}
            width={c.w * 2 + 0.8}
            height={2.8}
            fill={color(c.role)}
          />
        ))}
      </g>
      {/* ink line: full cells so strokes connect; the filter rounds and wobbles them */}
      <g filter="url(#fx-wc-ink)" fill={WATER['#']}>
        {runs(grid, (role) => role === '#').map((c) => (
          <rect
            key={`${c.x}-${c.y}`}
            x={c.x * 2 + 0.15}
            y={c.y * 2 + 0.15}
            width={c.w * 2 - 0.3}
            height={1.7}
          />
        ))}
      </g>
    </g>
  );
}

const RENDER: Record<ThemeName, (name: IconName) => React.ReactNode> = { realistic, watercolor, pixel };

export interface IconProps {
  name: IconName;
  /** edge length in px (default 32) */
  size?: number;
  /** force a variant instead of the current theme */
  variant?: ThemeName;
  className?: string;
  title?: string;
}

/** A hand-drawn icon in the variant of the current theme. */
export const Icon = memo(function Icon({ name, size = 32, variant, className, title }: IconProps) {
  const theme = useTheme();
  const kind = variant ?? theme;
  const content = useMemo(() => RENDER[kind](name), [kind, name]);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      style={{ flex: 'none', display: 'block', overflow: 'visible' }}
    >
      {content}
    </svg>
  );
});
