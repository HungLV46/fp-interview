import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC (not esbuild/oxc) is required: NestJS DI relies on `emitDecoratorMetadata`.
const swcPlugin = swc.vite({ module: { type: 'es6' } });

export default defineConfig({
  oxc: false,
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/main.ts', 'src/**/vendor/**', 'src/**/migrations/**'],
      thresholds: { lines: 60, branches: 60, functions: 60, statements: 60 },
    },
    projects: [
      {
        plugins: [swcPlugin],
        oxc: false,
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts'],
          environment: 'node',
        },
      },
      {
        plugins: [swcPlugin],
        oxc: false,
        test: {
          name: 'integration',
          include: ['test/**/*.test.ts'],
          environment: 'node',
          // One Postgres container per run; each test file gets its own database (see test/support).
          globalSetup: ['test/support/global-setup.ts'],
          hookTimeout: 120_000,
          testTimeout: 15_000, // the real-mock e2e test pays up to ~2.5 s of simulated latency
        },
      },
    ],
  },
});
