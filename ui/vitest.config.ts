import { defineConfig } from 'vitest/config';
import { resolveAliases } from './vite.aliases';

export default defineConfig({
  resolve: {
    alias: resolveAliases,
  },
  optimizeDeps: {
    exclude: ['@senars/nar', '@senars/core', '@senars/util'],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'jsdom',
    globals: true,
    // Reuse one jsdom per worker instead of recreating it for every test file
    pool: 'vmThreads',
    // Cache transformed modules on disk; reuse across reruns/cold starts
    fsModuleCache: true,
    setupFiles: ['./tests/setupTests.ts'],
  },
});
