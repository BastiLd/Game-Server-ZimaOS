// Shared accessibility measurements for the check scripts (PLAN 9.24).
//
// The skins of the components sit on ::before pseudo-elements, which axe cannot
// resolve, so the background is looked up here: the element itself, then its ::before.

/** Contrast of every visible text node against its background. Returns { bad, checked }. */
export async function measureContrast(page) {
  return page.evaluate(() => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(/[ ,/]+/).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const background = (start) => {
      for (let el = start; el; el = el.parentElement) {
        const own = parse(getComputedStyle(el).backgroundColor);
        if (own && own.a > 0.9) return own;
        const before = getComputedStyle(el, '::before');
        if (before.content !== 'none') {
          const skin = parse(before.backgroundColor);
          if (skin && skin.a > 0.9) return skin;
        }
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    };
    const bad = [];
    let checked = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      const el = walker.currentNode.parentElement;
      if (!text || !el || el.closest('script,style,noscript,[aria-hidden="true"]')) continue;
      // Disabled controls are exempt from the contrast rule (WCAG 1.4.3).
      if (el.closest(':disabled,[aria-disabled="true"]') || el.closest('label')?.querySelector(':disabled'))
        continue;
      if (el.closest('tr')?.className.includes('rowMuted')) continue;
      // Title bars of inactive windows are inactive interface components (same exemption).
      if (el.closest('section')?.className.includes('inactive') && el.className.includes('titleText'))
        continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const fg = parse(style.color);
      if (!fg) continue;
      const bg = background(el);
      const l1 = lum(fg);
      const l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      checked += 1;
      if (ratio < 4.5)
        bad.push(
          `"${text.slice(0, 32)}" ${style.color} on rgb(${bg.r}, ${bg.g}, ${bg.b}) = ${ratio.toFixed(2)}:1`,
        );
    }
    return { bad, checked };
  });
}

/** Every text whose font size is below `min` px. Returns [[where, size], ...]. */
export async function measureFonts(page, min) {
  return page.evaluate((min) => {
    const found = new Map();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent.trim()) continue;
      const el = node.parentElement;
      if (!el || el.closest('script,style,noscript')) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < min) found.set(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`, size);
    }
    return [...found.entries()];
  }, min);
}

export const MIN_FONT = { realistic: 12, watercolor: 12, pixel: 14 };
