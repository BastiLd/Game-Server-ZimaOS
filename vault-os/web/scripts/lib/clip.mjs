// (Opus 5.6) In-page measurements for check-ui.mjs: what is cut off, what overlaps, what
// leaves its button. Everything is measured on the rendered page, not on the stylesheets.

/** Installs window.__clip once per page load. */
export async function installClip(page) {
  await page.evaluate(() => {
    if (window.__clip) return;
    const INTERACTIVE =
      'button, a[href], input, textarea, select, summary, [role="button"], [role="tab"], [role="option"], [role="menuitem"], [role="treeitem"], [tabindex="0"], label';
    const short = (el) => {
      const cls = String(el.className?.baseVal ?? el.className ?? '')
        .split(/\s+/)
        .map((c) => c.replace(/^.*module__\w+__/, '').replace(/^[\w-]+_([A-Za-z]\w*)__.*$/, '$1'))
        .filter(Boolean)
        .slice(0, 3)
        .join('.');
      const text = (
        el.getAttribute?.('aria-label') ||
        el.textContent ||
        el.getAttribute?.('placeholder') ||
        ''
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40);
      return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''} "${text}"`;
    };
    const visible = (el) => {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    /** Every ancestor that cuts its content, with its box and whether it scrolls. */
    const clips = (el) => {
      const out = [];
      let fixed = getComputedStyle(el).position === 'fixed';
      let absolute = getComputedStyle(el).position === 'absolute';
      for (let p = el.parentElement; p; p = p.parentElement) {
        const st = getComputedStyle(p);
        const positioned =
          st.position !== 'static' || st.transform !== 'none' || st.willChange.includes('transform');
        if (fixed && st.transform === 'none' && !st.willChange.includes('transform')) continue;
        fixed = false;
        if (absolute && !positioned) continue;
        absolute = st.position === 'absolute';
        if (st.position === 'fixed') fixed = true;
        const cx = st.overflowX !== 'visible';
        const cy = st.overflowY !== 'visible';
        if (cx || cy) {
          const r = p.getBoundingClientRect();
          const left = r.left + p.clientLeft;
          const top = r.top + p.clientTop;
          out.push({
            el: p,
            left: cx ? left : -Infinity,
            top: cy ? top : -Infinity,
            right: cx ? left + p.clientWidth : Infinity,
            bottom: cy ? top + p.clientHeight : Infinity,
            scrollX: /auto|scroll/.test(st.overflowX),
            scrollY: /auto|scroll/.test(st.overflowY),
          });
        }
      }
      out.push({
        el: document.documentElement,
        left: 0,
        top: 0,
        right: innerWidth,
        bottom: innerHeight,
        scrollX: false,
        scrollY: false,
      });
      return out;
    };
    /** Pixels of `rect` that a clipping ancestor cuts and that no scrolling can bring back. */
    const cut = (el, rect, scrollCounts = false) => {
      let worst = 0;
      let by = null;
      let side = '';
      let box = { ...rect };
      for (const c of clips(el)) {
        const sides = [
          ['left', c.left - box.left, c.scrollX],
          ['right', box.right - c.right, c.scrollX],
          ['top', c.top - box.top, c.scrollY],
          ['bottom', box.bottom - c.bottom, c.scrollY],
        ];
        for (const [name, px, scrolls] of sides) {
          if (px <= 0.6) continue;
          if (scrolls && !scrollCounts) {
            // Content beyond the end of the scroll range can never be reached.
            const { scrollLeft, scrollTop, clientWidth, clientHeight, scrollWidth, scrollHeight } = c.el;
            const reachable = {
              left: scrollLeft > 0,
              top: scrollTop > 0,
              right: scrollLeft + clientWidth < scrollWidth - 1,
              bottom: scrollTop + clientHeight < scrollHeight - 1,
            };
            if (reachable[name]) continue;
          }
          if (px > worst) [worst, by, side] = [px, c.el, name];
        }
        box = {
          left: Math.max(box.left, c.left),
          top: Math.max(box.top, c.top),
          right: Math.min(box.right, c.right),
          bottom: Math.min(box.bottom, c.bottom),
        };
        if (box.right <= box.left || box.bottom <= box.top) break;
      }
      return worst ? { px: Math.round(worst * 10) / 10, side, by: short(by) } : null;
    };
    /** The part of a control that its scrolling boxes leave visible. */
    const seen = (el) => {
      const r = el.getBoundingClientRect();
      const box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      for (const c of clips(el)) {
        box.left = Math.max(box.left, c.left);
        box.top = Math.max(box.top, c.top);
        box.right = Math.min(box.right, c.right);
        box.bottom = Math.min(box.bottom, c.bottom);
      }
      return box;
    };
    /** The next box around an element that the eye sees as one: a frame, a shadow or a colour. */
    const frameOf = (el, root) => {
      for (let p = el; p && p !== root; p = p.parentElement) {
        const st = getComputedStyle(p);
        if (st.position === 'absolute' || st.position === 'fixed') return null;
        if (st.display === 'inline' || st.display === 'contents') continue;
        if (/auto|scroll|hidden|clip/.test(st.overflowX + st.overflowY)) return null;
        const line = ['Left', 'Right'].every(
          (side) =>
            parseFloat(st[`border${side}Width`]) > 0 &&
            st[`border${side}Style`] !== 'none' &&
            !/, 0\)$|transparent/.test(st[`border${side}Color`]),
        );
        if (line || st.boxShadow !== 'none' || !/, 0\)$|transparent/.test(st.backgroundColor)) return p;
      }
      return null;
    };
    const plain = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

    window.__clip = {
      short,
      cut,
      visible,
      /** Texts that are cut, hard or with an ellipsis. */
      texts(root) {
        const hard = new Map();
        const soft = new Map();
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          const el = node.parentElement;
          if (!node.textContent.trim() || !el || el.closest('script,style,noscript,[hidden],[data-clip-ok]'))
            continue;
          if (!visible(el)) continue;
          const st = getComputedStyle(el);
          if (st.clip !== 'auto' || el.closest('[class*="srOnly"]')) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          let ellipsis = null;
          for (let p = el; p && p !== root; p = p.parentElement) {
            const ps = getComputedStyle(p);
            if (ps.textOverflow === 'ellipsis' && ps.overflowX !== 'visible') {
              ellipsis = p;
              break;
            }
          }
          if (ellipsis && ellipsis.scrollWidth > ellipsis.clientWidth + 1) {
            ellipsis.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
            const titled = ellipsis.closest('[title]');
            soft.set(short(ellipsis), {
              text: ellipsis.textContent.trim().slice(0, 80),
              lost: ellipsis.scrollWidth - ellipsis.clientWidth,
              titled: Boolean(titled),
            });
            continue;
          }
          for (const r of range.getClientRects()) {
            if (r.width < 1) continue;
            // A line box is taller than its glyphs; only the glyph height counts.
            const size = parseFloat(st.fontSize);
            const mid = (r.top + r.bottom) / 2;
            const glyph = {
              left: r.left,
              right: r.right,
              top: Math.max(r.top, mid - size * 0.42),
              bottom: Math.min(r.bottom, mid + size * 0.42),
            };
            const c = cut(el, glyph);
            if (c) hard.set(`${short(el)} | ${c.side}`, c);
            const frame = frameOf(el, root);
            const f = frame?.getBoundingClientRect();
            const over = f
              ? Math.max(
                  f.left - glyph.left,
                  glyph.right - f.right,
                  f.top - glyph.top,
                  glyph.bottom - f.bottom,
                )
              : 0;
            if (over > 1.5)
              hard.set(`${short(el)} | leaves`, {
                px: Math.round(over),
                side: 'out of its frame',
                by: short(frame),
              });
          }
        }
        // Hints in empty text fields: measured with the font of the field.
        const pen = document.createElement('canvas').getContext('2d');
        for (const el of root.querySelectorAll('input[placeholder], textarea[placeholder]')) {
          if (el.value || !visible(el)) continue;
          const st = getComputedStyle(el);
          pen.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
          const spacing = (parseFloat(st.letterSpacing) || 0) * el.placeholder.length;
          const wide = pen.measureText(el.placeholder).width + spacing;
          const room = el.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
          if (el.tagName === 'INPUT' && wide > room + 1)
            hard.set(`hint "${el.placeholder}"`, {
              px: Math.round(wide - room),
              side: 'right',
              by: short(el),
            });
        }
        return {
          hard: [...hard].map(([what, c]) => ({ what, ...c })),
          soft: [...soft].map(([what, c]) => ({ what, ...c })),
        };
      },
      /** Controls that are cut, whose text leaves them, or that lie over each other. */
      controls(root) {
        const out = [];
        const list = [...root.querySelectorAll(INTERACTIVE)].filter(visible);
        for (const el of list) {
          if (el.closest('[class*="srOnly"], [data-clip-ok]')) continue;
          const st = getComputedStyle(el);
          if (st.opacity === '0') continue;
          const r = el.getBoundingClientRect();
          const c = cut(el, plain(r));
          if (c) out.push({ kind: 'cut', what: short(el), ...c });
          if (el.tagName === 'BUTTON') {
            const range = document.createRange();
            range.selectNodeContents(el);
            for (const t of range.getClientRects()) {
              if (t.width < 1) continue;
              const over = Math.max(r.left - t.left, t.right - r.right);
              if (over > 1 && st.overflowX === 'visible')
                out.push({ kind: 'text leaves button', what: short(el), px: Math.round(over) });
            }
          }
        }
        const boxes = list
          .filter((el) =>
            el.matches(
              'button, input:not([type="checkbox"]):not([type="radio"]), textarea, [role="combobox"]',
            ),
          )
          .filter((el) => !el.matches('[class*="handle"]') && !el.closest('[data-clip-ok]'))
          .map((el) => [el, seen(el)])
          .filter(([, r]) => r.right > r.left && r.bottom > r.top);
        for (let i = 0; i < boxes.length; i += 1)
          for (let j = i + 1; j < boxes.length; j += 1) {
            const [a, ra] = boxes[i];
            const [b, rb] = boxes[j];
            if (a.contains(b) || b.contains(a)) continue;
            const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
            const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (w <= 2 || h <= 2) continue;
            // Only a real overlap counts: both must be hit somewhere in the shared area.
            const x = Math.max(ra.left, rb.left) + w / 2;
            const y = Math.max(ra.top, rb.top) + h / 2;
            const hit = document.elementFromPoint(x, y);
            if (hit && (a.contains(hit) || b.contains(hit)))
              out.push({
                kind: 'overlap',
                what: `${short(a)} / ${short(b)}`,
                px: Math.round(Math.min(w, h)),
              });
          }
        return out;
      },
      /** Boxes that scroll sideways although they should not need to. */
      sideways(root) {
        return (
          [...root.querySelectorAll('*')]
            // Code, console and tree views keep their long lines on purpose.
            .filter((el) => !el.closest('pre, textarea, [role="tree"], [data-clip-ok]'))
            .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowX) && visible(el))
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => ({ what: short(el), px: el.scrollWidth - el.clientWidth }))
        );
      },
      /** Handles of all controls for the hover and focus passes. */
      collect(root) {
        window.__clip.list = [...root.querySelectorAll(INTERACTIVE)].filter(
          (el) =>
            visible(el) &&
            !el.closest('[class*="srOnly"], [data-clip-ok]') &&
            getComputedStyle(el).opacity !== '0',
        );
        return window.__clip.list.map((el) => ({
          what: short(el),
          tag: el.tagName,
          disabled: Boolean(
            el.disabled || el.control?.disabled || el.getAttribute('aria-disabled') === 'true',
          ),
          // The chosen tab or theme does nothing on a click; the thumb of a slider cannot be measured;
          // a large text area answers with the text cursor.
          quiet: el.matches(
            '[aria-selected="true"], [aria-current], [aria-checked="true"][role="radio"], [type="range"], textarea',
          ),
          sig: `${el.tagName}|${String(el.className)}|${el.getAttribute('role') ?? ''}|${Boolean(el.disabled)}|${el.getAttribute('aria-selected') ?? el.getAttribute('aria-pressed') ?? ''}`,
        }));
      },
      rect(i) {
        const el = window.__clip.list[i];
        if (!el?.isConnected) return null;
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, width: r.width, height: r.height };
      },
      look(i) {
        const el = window.__clip.list[i];
        // The frame of a field belongs to it, the drawing of an icon does not.
        const frame = el.closest('[class*="fieldWrap"], [class*="timeField"], [class*="stepper"]') ?? el;
        const parts = [frame, el, ...el.querySelectorAll('*:not(svg *)')].slice(0, 16);
        const pick = (st) =>
          [
            st.backgroundColor,
            st.backgroundImage.slice(0, 60),
            st.color,
            st.boxShadow,
            st.outlineStyle === 'none' ? '' : `${st.outlineWidth}${st.outlineStyle}${st.outlineColor}`,
            st.textDecorationLine,
            st.filter,
            st.transform,
            st.borderColor,
            st.opacity,
          ].join('~');
        return parts
          .map(
            (p) =>
              `${pick(getComputedStyle(p))}^${pick(getComputedStyle(p, '::before'))}^${pick(getComputedStyle(p, '::after'))}`,
          )
          .join('\n');
      },
      /** Focuses a control and measures its focus mark against everything that cuts it. */
      focusMark(i) {
        const el = window.__clip.list[i];
        if (!el?.isConnected || el.disabled) return null;
        // For a text area the browser only brings the line of the cursor into view.
        if (el.tagName === 'TEXTAREA') el.scrollIntoView({ block: 'nearest' });
        el.focus();
        if (document.activeElement !== el) return null;
        const near = [el, ...el.querySelectorAll('*')];
        for (let p = el.parentElement, n = 0; p && n < 3; p = p.parentElement, n += 1) near.push(p);
        if (el.nextElementSibling) near.push(el.nextElementSibling);
        const marked = near.find((n) => {
          const st = getComputedStyle(n);
          return st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0;
        });
        if (!marked) return { mark: false, what: short(el) };
        const st = getComputedStyle(marked);
        const grow = parseFloat(st.outlineWidth) + parseFloat(st.outlineOffset);
        const r = marked.getBoundingClientRect();
        const box = {
          left: r.left - grow,
          top: r.top - grow,
          right: r.right + grow,
          bottom: r.bottom + grow,
        };
        return { mark: true, what: short(el), cut: cut(marked, box, true) };
      },
      popup(selector) {
        return [...document.querySelectorAll(selector)].filter(visible).map((el) => ({
          what: short(el),
          cut: cut(el, plain(el.getBoundingClientRect()), true),
        }));
      },
    };
  });
}
