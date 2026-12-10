import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Unit tests exist only for the replay choreography (PLAN 11.10) and the
// config check (PLAN 13.4); everything else is verified visually.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'], environment: 'node' },
});
