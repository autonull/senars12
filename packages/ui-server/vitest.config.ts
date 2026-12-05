import { defineConfig, mergeConfig } from 'vitest/config';
import baseConfig from '@senars/vite-config/base';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(dirname(fileURLToPath(import.meta.url)));

export default mergeConfig(baseConfig, defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts', 'src/*/index.ts'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 70,
        statements: 80,
      },
    },
  },
  resolve: {
    alias: {
      '@senars/ui-server': resolve(__dirname, 'src'),
      '@senars/ui-contract': resolve(__dirname, '../ui-contract/src'),
    },
  },
}));