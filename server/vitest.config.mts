import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./tests/global-setup.ts'],
    setupFiles: ['./tests/env.ts'],
    fileParallelism: false, // tests share one database
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
