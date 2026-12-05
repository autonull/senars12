import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const __dirname = resolve(dirname(fileURLToPath(import.meta.url)));

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
  },
  resolve: {
    alias: {
      '@senars/ui-server': resolve(__dirname, 'src'),
      '@senars/ui-contract': resolve(__dirname, '../ui-contract/src'),
    },
  },
});
