#!/usr/bin/env node
// (Opus 5.6) Builds the interface for a real server into out-plugin/. Gradle puts that folder into
// the jar of VaultLog. An npm script cannot set variables the same way on Windows and Linux,
// therefore this small starter.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out-plugin');

rmSync(OUT, { recursive: true, force: true });
const next = path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
const run = spawnSync(process.execPath, [next, 'build'], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, NEXT_PUBLIC_VAULT_LIVE: '1', VAULT_BASE_PATH: '' },
});
if (run.status !== 0) process.exit(run.status ?? 1);

// Pages of the preview that a server has no use for.
for (const extra of ['styleguide', 'og-image.png', 'scenes'])
  rmSync(path.join(OUT, extra), { recursive: true, force: true });
