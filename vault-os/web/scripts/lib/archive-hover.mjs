// (Opus 5.5) Section "hover" of check-archive.mjs: hover and click on the folders of the 3D
// archive with the real mouse (page.mouse), frame by frame. The clock of the archive stands
// still (`timeScale = 0`) and runs only through `step()`, 16.7 ms per picture, so every
// mouse event meets a known picture.
//
// Per drawer (all four, PIN 2580 for PERSONEN and LOCKDOWN):
//  a  the mouse on the middle of the visible tab (camera projection) selects that folder
//  b  along the tabs in 1-px steps, forwards and backwards: monotonic, at most 3 % of the
//     steps deviate (steps outside the longest monotonic run, plus steps that select
//     nothing while a folder is drawn there), every folder is reached
//  c  2 px of wiggle over 90 pictures: no change
//  d  40 px straight up and down through a tab: at most 2 changes
//  e  the hovered tab moves UP by 2.5 to 6 % of the window height (the ARCHIV window),
//     |dx| <= 0.4 |dy|, the neighbours move at most 2 px
//  f  after leaving, the folder is back at rest within 400 ms
//  g  hit map on a 10-px grid: each folder at least 300 px², the picked folder is the visible
//     one (id picture: every folder in one flat colour), at most 2 % different cells, only
//     at edges
//  h  a click on the centre of the visible area of each folder opens exactly that folder
// plus: the tooltip lets the pointer through and covers no tab.

const FRAME = 16.7;
const GRID = 10;
/** Pictures for one hover transition of 150 ms, with a margin. */
const SETTLE = 12;
const DRAWERS = [
  ['2025', false],
  ['2026', false],
  ['personen', true],
  ['lockdown', true],
];
/** Folders of the detailed checks c and d, by slot. */
const PROBES = [3, 7, 12];

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Installs the in-page helpers once per page load. */
export async function install(page) {
  await page.evaluate(() => {
    const c = window.__archive;
    const state = { log: [], realOpen: c.openFolder.bind(c), opened: [] };
    const move = c.pointerMove.bind(c);
    c.pointerMove = (hit, ray) => {
      state.log.push(hit?.kind === 'folder' ? hit.id : (hit?.kind ?? null));
      move(hit, ray);
    };
    window.__hover = {
      state,
      step(count = 1) {
        const scale = c.timeScale;
        c.timeScale = 1;
        for (let i = 0; i < count; i += 1) c.frame(16.7);
        c.timeScale = scale;
        c.inspect().sync();
        return c.ui.hover;
      },
      stubOpen(on) {
        c.openFolder = on
          ? async (id) => {
              state.opened.push(id);
            }
          : state.realOpen;
      },
      canvas() {
        const el = document.querySelector('[data-window="archive"] canvas');
        const r = el.getBoundingClientRect();
        const win = document.querySelector('[data-window="archive"]').getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width, height: r.height, window: win.height };
      },
      /** True when a page point reaches the canvas (no overlay above it). */
      reaches(x, y) {
        const el = document.elementFromPoint(x, y);
        return el?.tagName === 'CANVAS';
      },
    };
  });
}

export async function hoverSection(page, { base, theme, fail, expect, report, drawers = null }) {
  await page.goto(`${base}/?start=desktop&open=archive&quality=niedrig&debug`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('[data-window="archive"] [data-scene-ready]', { timeout: 120000 });
  await install(page);

  const hover = () => page.evaluate(() => window.__archive.ui.hover);
  /** Runs `count` pictures and answers the hovered folder. */
  const step = (count = 1) => page.evaluate((n) => window.__hover.step(n), count);
  const tabs = () => page.evaluate(() => window.__archive.inspect().tabs());
  const summary = {
    a: [0, 0],
    b: { steps: 0, deviate: 0, empty: 0, blind: 0, unreached: 0, reversed: 0 },
    c: 0,
    d: 0,
    e: { min: Infinity, max: -Infinity, down: 0, dxRatio: 0, neighbours: 0 },
    f: 0,
    g: { cells: 0, wrong: 0, inner: 0, minCells: Infinity },
    h: [0, 0],
    tooltip: 0,
  };

  // `drawers` (from --drawers) narrows the run for a quick look; the full check takes all four.
  for (const [drawer, pin] of DRAWERS.filter(([id]) => !drawers || drawers.includes(id))) {
    await page.evaluate(() => {
      window.__archive.timeScale = 1;
    });
    await page.focus(`[data-window="archive"] [data-key-drawer="${drawer}"]`);
    await page.keyboard.press('Enter');
    if (pin && (await page.$('[data-pin="true"]').catch(() => null)) === null) {
      await page.waitForSelector('[data-pin="true"]', { timeout: 5000 }).catch(() => {});
    }
    if (await page.$('[data-pin="true"]')) {
      await page.keyboard.type('2580');
      await page.keyboard.press('Enter');
    }
    await page.waitForFunction(
      (id) =>
        window.__archive.ui.phase === 'drawer' &&
        window.__archive.ui.drawer === id &&
        !window.__archive.ui.busy,
      drawer,
      { timeout: 60000 },
    );
    // Let the camera arrive, then stop the clock.
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__archive.timeScale = 0;
    });
    await page.evaluate(() => window.__hover.step(1));
    const canvas = await page.evaluate(() => window.__hover.canvas());
    const at = (x, y) => [canvas.left + x, canvas.top + y];
    const moveTo = async (x, y) => page.mouse.move(...at(x, y));
    const rest = await tabs();
    const ids = rest.map((tab) => tab.id);
    const indexOf = (id) => ids.indexOf(id);
    const where = `${drawer}`;
    const started = Date.now();
    const lap = (what) =>
      console.log(
        `[check] ${theme}: hover ${drawer} ${what} after ${round((Date.now() - started) / 1000, 0)} s`,
      );

    // A point beside the drawer that is no folder and not under an overlay: moving there
    // ends any hover.
    const neutral = await page.evaluate(
      ({ c }) => {
        const d = window.__archive.inspect();
        for (const [fx, fy] of [
          [0.985, 0.4],
          [0.985, 0.55],
          [0.97, 0.3],
          [0.012, 0.5],
        ]) {
          const x = c.width * fx;
          const y = c.height * fy;
          if (d.pick(x, y)?.kind !== 'folder' && window.__hover.reaches(c.left + x, c.top + y)) return [x, y];
        }
        return null;
      },
      { c: canvas },
    );
    if (!neutral) {
      fail(`hover ${where}: no neutral point beside the drawer`);
      continue;
    }
    const reset = async () => {
      await moveTo(...neutral);
      await step(SETTLE * 2);
      expect((await hover()) === null, `hover ${where}: the neutral point keeps a folder hovered`);
    };

    // ---- a, e, f and the tooltip ------------------------------------------------------------
    for (const tab of rest) {
      await reset();
      await moveTo(tab.x, tab.y);
      const got = await step(1);
      summary.a[1] += 1;
      if (got === tab.id) summary.a[0] += 1;
      else fail(`hover a ${where}: the tab of ${tab.id} (slot ${tab.index}) selects ${got ?? 'nothing'}`);
      if (got !== tab.id) continue;
      await step(SETTLE);
      const lifted = await tabs();
      const me = lifted[tab.index];
      const dy = tab.y - me.y;
      const dx = me.x - tab.x;
      const share = dy / canvas.window;
      summary.e.min = Math.min(summary.e.min, share);
      summary.e.max = Math.max(summary.e.max, share);
      if (dy < 0) summary.e.down += 1;
      summary.e.dxRatio = Math.max(summary.e.dxRatio, Math.abs(dx) / Math.max(0.001, Math.abs(dy)));
      expect(
        share >= 0.025 && share <= 0.06,
        `hover e ${where}: the tab of ${tab.id} moves ${round(dy)} px up (${round(share * 100, 2)} % of the ${round(canvas.window, 0)} px window)`,
      );
      expect(
        Math.abs(dx) <= 0.4 * Math.abs(dy),
        `hover e ${where}: the tab of ${tab.id} drifts ${round(dx)} px sideways for ${round(dy)} px up`,
      );
      for (const other of lifted) {
        if (other.index === tab.index) continue;
        const moved = Math.hypot(other.x - rest[other.index].x, other.y - rest[other.index].y);
        summary.e.neighbours = Math.max(summary.e.neighbours, moved);
        expect(
          moved <= 2,
          `hover e ${where}: ${other.id} moves ${round(moved)} px while ${tab.id} is hovered`,
        );
      }
      // The tooltip lets the pointer through and covers no tab.
      const tip = await page.evaluate(() => {
        const el = document.querySelector('[data-window="archive"] [role="tooltip"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { box: [r.left, r.top, r.right, r.bottom], events: getComputedStyle(el).pointerEvents };
      });
      if (!tip) fail(`hover ${where}: no tooltip for ${tab.id}`);
      else {
        expect(tip.events === 'none', `hover ${where}: the tooltip takes pointer events (${tip.events})`);
        for (const other of lifted) {
          const [l, t, r, b] = other.box;
          const overlap =
            Math.min(tip.box[2], canvas.left + r) - Math.max(tip.box[0], canvas.left + l) > 0 &&
            Math.min(tip.box[3], canvas.top + b) - Math.max(tip.box[1], canvas.top + t) > 0;
          if (overlap) {
            summary.tooltip += 1;
            fail(`hover ${where}: the tooltip of ${tab.id} covers the tab of ${other.id}`);
          }
        }
      }
      // f: leave and count the pictures until every tab is back at rest.
      await moveTo(...neutral);
      let frames = 0;
      for (; frames < 60; frames += 1) {
        const now = await page.evaluate(() => {
          window.__hover.step(1);
          return window.__archive.inspect().tabs();
        });
        if (now.every((other, i) => Math.hypot(other.x - rest[i].x, other.y - rest[i].y) <= 0.5)) break;
      }
      const ms = (frames + 1) * FRAME;
      summary.f = Math.max(summary.f, ms);
      expect(ms <= 400, `hover f ${where}: ${tab.id} needs ${round(ms, 0)} ms back to rest`);
    }

    lap('a, e, f');
    // ---- g: hit map against the id picture --------------------------------------------------
    await reset();
    const map = await page.evaluate(
      ({ grid }) => {
        const d = window.__archive.inspect();
        const id = d.idMap();
        const { width, height, data, ids } = id;
        const visibleAt = (x, y) => {
          const v = data[Math.round(y) * width + Math.round(x)] ?? 0;
          return v ? ids[v - 1] : null;
        };
        /** A cell counts as edge when the id picture changes within 4 px of its centre. */
        const edge = (x, y) => {
          const here = visibleAt(x, y);
          for (let dy = -4; dy <= 4; dy += 1)
            for (let dx = -4; dx <= 4; dx += 1) {
              const px = Math.min(width - 1, Math.max(0, x + dx));
              const py = Math.min(height - 1, Math.max(0, y + dy));
              if (visibleAt(px, py) !== here) return true;
            }
          return false;
        };
        const cells = {};
        const wrong = [];
        let total = 0;
        // Cell centres sit on pixel centres (x + 0.5), where the id picture samples too.
        for (let y = grid / 2; y < height; y += grid)
          for (let x = grid / 2; x < width; x += grid) {
            const hit = d.pick(x + 0.5, y + 0.5);
            const picked = hit?.kind === 'folder' ? hit.id : null;
            const seen = visibleAt(x, y);
            if (!picked && !seen) continue;
            total += 1;
            if (picked) cells[picked] = (cells[picked] ?? 0) + 1;
            if (picked !== seen) wrong.push({ x, y, picked, seen, edge: edge(x, y) });
          }
        // h: centre of the visible area of every folder. The centroid when it lies on the
        // folder at least 3 px inside, otherwise the inside pixel nearest to it.
        const centres = {};
        ids.forEach((fid, i) => {
          const v = i + 1;
          let sx = 0;
          let sy = 0;
          let n = 0;
          for (let y = 0; y < height; y += 1)
            for (let x = 0; x < width; x += 1)
              if (data[y * width + x] === v) {
                sx += x;
                sy += y;
                n += 1;
              }
          if (!n) return;
          const cx = sx / n;
          const cy = sy / n;
          const inside = (x, y) => {
            for (let dy = -3; dy <= 3; dy += 1)
              for (let dx = -3; dx <= 3; dx += 1) if (data[(y + dy) * width + (x + dx)] !== v) return false;
            return true;
          };
          let best = null;
          let bestDistance = Infinity;
          for (let y = 3; y < height - 3; y += 1)
            for (let x = 3; x < width - 3; x += 1)
              if (data[y * width + x] === v && inside(x, y)) {
                const distance = Math.hypot(x - cx, y - cy);
                if (distance < bestDistance) {
                  bestDistance = distance;
                  best = [x, y];
                }
              }
          centres[fid] = { centroid: [cx, cy], target: best, area: n, shift: bestDistance };
        });
        return { cells, wrong, total, centres };
      },
      { grid: GRID },
    );
    for (const id of ids) {
      const count = map.cells[id] ?? 0;
      summary.g.minCells = Math.min(summary.g.minCells, count);
      expect(
        count * GRID * GRID >= 300,
        `hover g ${where}: ${id} has ${count} cells (${count * GRID * GRID} px²)`,
      );
    }
    summary.g.cells += map.total;
    summary.g.wrong += map.wrong.length;
    const inner = map.wrong.filter((cell) => !cell.edge);
    summary.g.inner += inner.length;
    expect(
      map.wrong.length <= 0.02 * map.total,
      `hover g ${where}: ${map.wrong.length} of ${map.total} cells pick another folder than the visible one`,
    );
    for (const cell of inner.slice(0, 5))
      fail(`hover g ${where}: inner cell ${cell.x},${cell.y} picks ${cell.picked} but shows ${cell.seen}`);

    // ---- h: click on the centre of every visible folder ------------------------------------
    await page.evaluate(() => window.__hover.stubOpen(true));
    for (const id of ids) {
      const centre = map.centres[id];
      summary.h[1] += 1;
      if (!centre?.target) {
        fail(`hover h ${where}: ${id} has no visible area`);
        continue;
      }
      await reset();
      await page.evaluate(() => {
        window.__hover.state.opened.length = 0;
      });
      await moveTo(centre.target[0] + 0.5, centre.target[1] + 0.5);
      await step(SETTLE);
      await page.mouse.down();
      await page.mouse.up();
      const opened = await page.evaluate(() => [...window.__hover.state.opened]);
      if (opened.length === 1 && opened[0] === id) summary.h[0] += 1;
      else
        fail(
          `hover h ${where}: a click on the visible centre of ${id} opens ${opened.join(', ') || 'nothing'}`,
        );
    }
    await page.evaluate(() => window.__hover.stubOpen(false));
    // Three of them for real, with the flight to the desk and back.
    for (const id of [ids[0], ids[Math.floor(ids.length / 2)], ids[ids.length - 1]]) {
      const target = map.centres[id]?.target;
      if (!target) continue;
      await reset();
      await moveTo(...target);
      await step(SETTLE);
      await page.evaluate(() => {
        window.__archive.timeScale = 1;
      });
      await page.mouse.click(...at(...target));
      const opened = await page
        .waitForFunction(
          (fid) => window.__archive.ui.phase === 'folder' && window.__archive.ui.file?.id === fid,
          id,
          { timeout: 30000 },
        )
        .then(() => true)
        .catch(() => false);
      expect(opened, `hover h ${where}: a real click does not open ${id}`);
      await page.evaluate(() => window.__archive.closeFolder());
      await page.waitForFunction(
        () => window.__archive.ui.phase === 'drawer' && !window.__archive.ui.busy,
        null,
        {
          timeout: 30000,
        },
      );
      await page.evaluate(() => {
        window.__archive.timeScale = 0;
      });
      await step(SETTLE);
    }

    lap('g, h');
    // ---- b: along the tabs in 1-px steps, forwards and backwards ----------------------------
    const path = [];
    for (let i = 0; i + 1 < rest.length; i += 1) {
      const [x0, y0] = [rest[i].x, rest[i].y];
      const [x1, y1] = [rest[i + 1].x, rest[i + 1].y];
      const length = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.round(length));
      for (let k = 0; k < n; k += 1) path.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
    path.push([rest.at(-1).x, rest.at(-1).y]);
    for (const direction of [1, -1]) {
      const points = direction === 1 ? path : [...path].reverse();
      await reset();
      const seen = [];
      // Steps without a selection must lie where no folder is drawn: the id picture of
      // that very moment (lifted folder included) shows none within 2 px.
      let blind = 0;
      for (const [x, y] of points) {
        await moveTo(x, y);
        const got = await step(1);
        seen.push(got);
        if (got !== null) continue;
        const drawn = await page.evaluate(
          ([px, py]) => {
            const m = window.__archive.inspect().idMap();
            const cx = Math.floor(px);
            const cy = Math.floor(py);
            for (let dy = -2; dy <= 2; dy += 1)
              for (let dx = -2; dx <= 2; dx += 1)
                if ((m.data[(cy + dy) * m.width + (cx + dx)] ?? 0) === 0) return false;
            return true;
          },
          [x, y],
        );
        if (drawn) blind += 1;
      }
      // Deviating steps: the selected steps outside the longest monotonic run through the
      // sequence (forwards non-decreasing, backwards non-increasing). A short look at a folder
      // further back counts with its own steps, not with everything up to the next folder.
      const order = seen.filter((id) => id !== null).map((id) => indexOf(id) * direction);
      const tails = [];
      for (const value of order) {
        let lo = 0;
        let hi = tails.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (tails[mid] <= value) lo = mid + 1;
          else hi = mid;
        }
        tails[lo] = value;
      }
      const deviate = order.length - tails.length;
      const empty = seen.length - order.length;
      let reversed = 0;
      for (let i = 1; i < order.length; i += 1) if (order[i] < order[i - 1]) reversed += 1;
      if (process.env.HOVER_TRACE) {
        const runs = [];
        for (const [i, id] of seen.entries()) {
          const label = id === null ? '-' : String(indexOf(id));
          if (runs.at(-1)?.[0] === label) runs.at(-1)[1] += 1;
          else runs.push([label, 1, i]);
        }
        console.log(`[trace] ${where} ${direction}: ${runs.map(([l, n, i]) => `${l}x${n}@${i}`).join(' ')}`);
      }
      const reached = new Set(seen.filter(Boolean));
      const missing = ids.filter((id) => !reached.has(id));
      summary.b.steps += seen.length;
      summary.b.deviate += deviate + blind;
      summary.b.empty += empty;
      summary.b.blind += blind;
      summary.b.reversed += reversed;
      summary.b.unreached += missing.length;
      const name = direction === 1 ? 'forwards' : 'backwards';
      expect(
        deviate + blind <= 0.03 * seen.length,
        `hover b ${where} ${name}: ${deviate} of ${seen.length} steps go against the order, ${blind} select nothing over a drawn folder (${empty} without selection)`,
      );
      expect(missing.length === 0, `hover b ${where} ${name}: never reached ${missing.join(', ')}`);
    }

    lap('b');
    // ---- c and d: wiggle and a vertical sweep through a tab ---------------------------------
    for (const slot of PROBES.filter((index) => index < rest.length)) {
      const tab = rest[slot];
      await reset();
      await moveTo(tab.x, tab.y);
      await step(SETTLE);
      let changes = 0;
      let before = await hover();
      for (let i = 0; i < 90; i += 1) {
        await moveTo(tab.x + (i % 2 ? 0 : 2), tab.y);
        const now = await step(1);
        if (now !== before) changes += 1;
        before = now;
      }
      summary.c = Math.max(summary.c, changes);
      expect(
        changes === 0,
        `hover c ${where}: 2 px of wiggle on ${tab.id} change the selection ${changes} times`,
      );

      await reset();
      await moveTo(tab.x, tab.y + 20);
      await step(SETTLE);
      changes = 0;
      before = await hover();
      const sweep = [];
      for (let dy = 19; dy >= -20; dy -= 1) sweep.push(dy);
      for (let dy = -19; dy <= 20; dy += 1) sweep.push(dy);
      for (const dy of sweep) {
        await moveTo(tab.x, tab.y + dy);
        const now = await step(1);
        if (now !== before) changes += 1;
        before = now;
      }
      summary.d = Math.max(summary.d, changes);
      expect(
        changes <= 2,
        `hover d ${where}: 40 px up and down through ${tab.id} change the selection ${changes} times`,
      );
    }
    await reset();
    lap('c, d');
  }

  await page.evaluate(() => {
    window.__archive.timeScale = 1;
  });
  const pct = (value) => `${round(value * 100, 2)} %`;
  report(
    `hover: a ${summary.a[0]}/${summary.a[1]}, b ${summary.b.deviate}/${summary.b.steps} deviating steps (${summary.b.empty} without selection, ${summary.b.blind} of them over a folder, ${summary.b.reversed} reversals, ${summary.b.unreached} unreached), c max ${summary.c} changes, d max ${summary.d} changes, e ${pct(summary.e.min)} to ${pct(summary.e.max)} up (${summary.e.down} down, |dx|/|dy| max ${round(summary.e.dxRatio, 2)}, neighbours max ${round(summary.e.neighbours)} px), f max ${round(summary.f, 0)} ms, g ${summary.g.wrong}/${summary.g.cells} cells wrong (${summary.g.inner} inner, min ${summary.g.minCells} cells per folder), h ${summary.h[0]}/${summary.h[1]}, tooltip covers ${summary.tooltip} tabs`,
  );
  return summary;
}
