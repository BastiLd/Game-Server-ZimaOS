#!/usr/bin/env node
// Renders motion-graphics cards from titles.html into MOV files with alpha, written by Claude
// Opus 5.5. Each line of the job file is: <out.mov> <query string>, e.g.
//   /tmp/tr/cards/realistic/hook.mov theme=realistic&card=hook&a=Ein Item ist verschwunden.
//   node scripts/trailer/cards.mjs jobs.txt
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, FPS } from './rec.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const page0 = pathToFileURL(path.join(HERE, 'titles.html')).href;
const jobs = readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
const page = await context.newPage();
for (const line of jobs) {
  const cut = line.indexOf(' ');
  const out = line.slice(0, cut);
  const params = new URLSearchParams(line.slice(cut + 1));
  mkdirSync(path.dirname(out), { recursive: true });
  await page.goto(`${page0}?${params.toString()}`);
  await page.evaluate(() => window.ready);
  const duration = await page.evaluate(() => window.DURATION);
  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(FPS),
      '-c:v',
      'png',
      '-i',
      '-',
      '-c:v',
      'png',
      '-pix_fmt',
      'rgba',
      out,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = new Promise((resolve, reject) =>
    ff.on('close', (c) => (c ? reject(new Error(`ffmpeg ${c}`)) : resolve())),
  );
  const frames = Math.round(duration * FPS);
  for (let i = 0; i < frames; i += 1) {
    await page.evaluate((t) => window.render(t), i / FPS);
    const buf = await page.screenshot({ type: 'png', omitBackground: true });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  console.log(`[cards] ${out} (${frames} frames)`);
}
await browser.close();
