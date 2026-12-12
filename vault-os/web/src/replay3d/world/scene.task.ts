// (Opus 5.5) Round after stage 10, part C: `npm run scene:export` writes the demo crime scene
// (seed 88492) as vaultscene text to public/scenes/. Runs through vitest only for the path
// aliases and TypeScript; it is no test (vitest.tasks.config.ts, not part of `npm test`).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { it } from 'vitest';
import { CASE_IDS } from '@/config/brand';
import { buildReplay } from '@/data/mock/replay';
import { demoScene } from './demoScene';
import { DEMO_SCENE } from './loadScene';
import { sceneInfo, stringifyScene } from './vaultscene';

it('scene:export', () => {
  const data = buildReplay(CASE_IDS.item);
  const scene = demoScene(data);
  const text = stringifyScene(scene);
  const file = resolve(process.cwd(), 'public', DEMO_SCENE.replace(/^\//, ''));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  const info = sceneInfo(scene);
  process.stdout.write(
    `[scene:export] ${file}: ${text.length} bytes, ${info.chunks} chunk columns, ${info.kinds} block kinds, palette ${scene.palette.length}\n`,
  );
});
