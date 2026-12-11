import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '@convosim/fsm': path.resolve(__dirname, 'packages/fsm/src/index.ts'),
      '@convosim/personas': path.resolve(__dirname, 'packages/personas/src/index.ts'),
      '@convosim/runner': path.resolve(__dirname, 'packages/runner/src/index.ts'),
      '@convosim/reporters': path.resolve(__dirname, 'packages/reporters/src/index.ts'),
    },
  },
});
