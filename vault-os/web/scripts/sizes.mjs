#!/usr/bin/env node
// Bundle sizes of the static export (PLAN 3 and 14, stage 7), written by Claude Opus 5.5.
// Next.js 16 no longer prints sizes after `next build`, so this script reads `out/`: the
// JavaScript each page loads up front, the lazy chunks and which of them carry the 3D code
// (three.js). It fails when a page loads three.js up front. Run after `npm run build`.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const OUT = join(import.meta.dirname, '..', 'out');
const kb = (bytes) => `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

const all = walk(OUT);
const chunks = all.filter((f) => f.endsWith('.js'));
const info = new Map(
  chunks.map((file) => {
    const raw = readFileSync(file);
    const text = raw.toString('utf8');
    return [
      relative(OUT, file),
      {
        raw: raw.length,
        gzip: gzipSync(raw, { level: 9 }).length,
        three: text.includes('WebGLRenderer') || text.includes('WebGLRenderTarget'),
        r3f: text.includes('react-three-fiber') || text.includes('useFrame'),
        postfx: text.includes('EffectComposer'),
      },
    ];
  }),
);

const pages = all.filter((f) => f.endsWith('index.html') || f.endsWith('404.html'));
const problems = [];
console.log('Seite | JS beim Laden (roh) | gzip | Skripte | three.js vorab');
console.log('--- | --- | --- | --- | ---');
for (const page of pages.sort()) {
  const html = readFileSync(page, 'utf8');
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => {
    const src = m[1];
    return src.slice(src.indexOf('_next/'));
  });
  let raw = 0;
  let gzip = 0;
  let three = false;
  for (const src of new Set(scripts)) {
    const entry = info.get(src);
    if (!entry) continue;
    raw += entry.raw;
    gzip += entry.gzip;
    three ||= entry.three;
  }
  const name = `/${relative(OUT, page).replace(/index\.html$/, '')}`;
  console.log(`${name} | ${kb(raw)} | ${kb(gzip)} | ${new Set(scripts).size} | ${three ? 'ja' : 'nein'}`);
  if (three) problems.push(`${name} loads three.js up front`);
}

const sum = (list, key) => list.reduce((total, [, entry]) => total + entry[key], 0);
const entries = [...info.entries()].sort((a, b) => b[1].raw - a[1].raw);
const lazy3d = entries.filter(([, e]) => e.three || e.r3f || e.postfx);
console.log('');
console.log(
  `Alle Chunks: ${entries.length}, ${kb(sum(entries, 'raw'))} roh, ${kb(sum(entries, 'gzip'))} gzip`,
);
console.log(
  `3D-Chunks (nachgeladen): ${lazy3d.length}, ${kb(sum(lazy3d, 'raw'))} roh, ${kb(sum(lazy3d, 'gzip'))} gzip`,
);
console.log('');
console.log('Größte Chunks:');
for (const [name, e] of entries.slice(0, 8)) {
  const tags = [e.three && 'three', e.postfx && 'postprocessing', e.r3f && 'r3f'].filter(Boolean).join(', ');
  console.log(`  ${name}: ${kb(e.raw)} roh, ${kb(e.gzip)} gzip${tags ? ` (${tags})` : ''}`);
}
const media = all.filter((f) => f.includes(`${join('_next', 'static', 'media')}`));
console.log(
  `Schriften und Medien: ${media.length} Dateien, ${kb(media.reduce((t, f) => t + statSync(f).size, 0))}`,
);
console.log(`Export gesamt: ${kb(all.reduce((t, f) => t + statSync(f).size, 0))}`);

if (problems.length) {
  console.error(`\n[sizes] FAIL\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('\n[sizes] PASS: no page loads three.js up front');
