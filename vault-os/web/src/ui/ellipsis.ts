// (Opus 5.6) Every text that is shortened with "…" shows its full text when the mouse rests on
// it. One listener for the whole page, so no window has to think of it and no title is wrong
// when the window becomes wide enough.
const MARK = 'ellipsisTitle';

function onPointerOver(event: PointerEvent): void {
  let el = event.target instanceof HTMLElement ? event.target : null;
  for (let depth = 0; el && depth < 4; depth += 1, el = el.parentElement) {
    if (el.title && el.dataset[MARK] === undefined) return;
    if (getComputedStyle(el).textOverflow !== 'ellipsis') continue;
    if (el.scrollWidth > el.clientWidth) {
      el.title = (el.textContent ?? '').trim();
      el.dataset[MARK] = '';
    } else if (el.dataset[MARK] !== undefined) {
      el.removeAttribute('title');
      delete el.dataset[MARK];
    }
    return;
  }
}

export function installEllipsisTitles(): () => void {
  document.addEventListener('pointerover', onPointerOver, { passive: true });
  return () => document.removeEventListener('pointerover', onPointerOver);
}
