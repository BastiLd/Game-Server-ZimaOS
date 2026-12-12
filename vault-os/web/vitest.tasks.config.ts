import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// (Opus 5.5) Tasks that write files or measure (scene:export, scene:measure). They run
// through vitest for TypeScript and the path aliases, but are no part of `npm test`.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.task.ts'], environment: 'node', testTimeout: 900_000, reporters: ['dot'] },
});
