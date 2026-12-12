#!/usr/bin/env node
// (Opus 5.5) Stage 10, B8: records the walk-through of README/tour.mjs once per theme as a
// video to docs/clips/rundgang-<theme>.mp4 (Chromium screencast joined with the system
// ffmpeg, 1440 × 900). The folder is in .gitignore, the videos are not committed. A recording
// with OBS runs smoother: the screencast films the page as it comes, and 3D scenes stutter
// on machines without a graphics card. Needs ffmpeg on the PATH.
//
//   npm run clips                     all three themes
//   npm run clips -- --theme pixel    one theme
//
// Like tour.mjs it uses the dev server on http://localhost:3000 (or --base) and starts one
// itself when none answers.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argOf } from './lib/browser.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', '..', 'docs', 'clips');
mkdirSync(OUT, { recursive: true });
const themes = argOf('--theme') ? [argOf('--theme')] : ['realistic', 'watercolor', 'pixel'];
const base = argOf('--base');

let failed = 0;
for (const theme of themes) {
  const args = [join(HERE, 'tour.mjs'), '--theme', theme, '--video', OUT, ...(base ? ['--base', base] : [])];
  const run = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (run.status !== 0) failed += 1;
}
process.exit(failed ? 1 : 0);
