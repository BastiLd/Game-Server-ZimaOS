// (Opus 5.5) Stage 10, B8: screen recording without Playwright's own video build. Chromium
// sends JPEG frames over the DevTools protocol (Page.startScreencast); each frame is written
// to a temporary folder with its time stamp and joined with the system ffmpeg into an MP4
// with the real frame durations.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function startScreencast(context, page) {
  const dir = mkdtempSync(join(tmpdir(), 'vault-clip-'));
  const frames = [];
  let stopped = false;
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    if (stopped) return;
    const file = join(dir, `f${String(frames.length).padStart(6, '0')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, t: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: 1440, maxHeight: 900 });

  /** Stops the recording and writes the MP4; returns the number of frames. */
  return async function stop(target) {
    stopped = true;
    await cdp.send('Page.stopScreencast').catch(() => {});
    if (frames.length === 0) {
      rmSync(dir, { recursive: true, force: true });
      return 0;
    }
    // Concat list with the time each frame stayed on screen; the last one gets 1 s.
    const lines = frames.flatMap((frame, i) => {
      const next = frames[i + 1];
      const duration = next ? Math.max(0.001, next.t - frame.t) : 1;
      return [`file '${frame.file}'`, `duration ${duration.toFixed(3)}`];
    });
    lines.push(`file '${frames[frames.length - 1].file}'`);
    const list = join(dir, 'list.txt');
    writeFileSync(list, lines.join('\n'));
    const run = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        list,
        '-vf',
        'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
        '-c:v',
        'libx264',
        '-crf',
        '20',
        '-movflags',
        '+faststart',
        target,
      ],
      { stdio: 'inherit' },
    );
    rmSync(dir, { recursive: true, force: true });
    if (run.status !== 0) throw new Error(`ffmpeg failed for ${target}`);
    return frames.length;
  };
}
