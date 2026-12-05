import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// The opt-in live test (`pnpm run test:live`), kept out of `pnpm test`, coverage and CI.
// Only GIPHY_* and KLIPY_* variables are taken from .env / the environment, and none is printed.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['live/**/*.live.test.ts'],
    env: loadEnv('', process.cwd(), ['GIPHY_', 'KLIPY_']),
    testTimeout: 30_000,
  },
});
