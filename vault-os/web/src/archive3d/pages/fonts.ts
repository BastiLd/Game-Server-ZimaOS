// Canvas text only uses a web font once the browser has loaded it, so the page renderer
// waits for the faces of a theme before the first drawing.
import type { ThemeName } from '@/config/brand';
import { PAGE_TOKENS } from '@/theme/pageTokens';

const SYSTEM_FACES = new Set(['Trebuchet MS', 'Segoe UI']);

const ready = new Map<ThemeName, Promise<void>>();

function families(theme: ThemeName): string[] {
  const { font } = PAGE_TOKENS[theme];
  const names = new Set<string>();
  for (const stack of Object.values(font)) {
    for (const match of stack.matchAll(/'([^']+)'/g)) {
      if (match[1]) names.add(match[1]);
    }
  }
  // The handwritten signature under a memo.
  if (theme !== 'pixel') names.add('Reenie Beanie');
  return [...names].filter((name) => !SYSTEM_FACES.has(name));
}

/** Resolves when the fonts of the pages of a theme can be drawn (also when one is missing). */
export function ensurePageFonts(theme: ThemeName): Promise<void> {
  const known = ready.get(theme);
  if (known) return known;
  const loading =
    typeof document === 'undefined' || !document.fonts
      ? Promise.resolve()
      : Promise.all(
          families(theme).flatMap((name) => [
            document.fonts.load(`400 16px '${name}'`).catch(() => []),
            document.fonts.load(`700 16px '${name}'`).catch(() => []),
          ]),
        ).then(() => undefined);
  ready.set(theme, loading);
  return loading;
}
