import { defineConfig } from 'vitest/config';
import { aliases } from './vitest.aliases.ts';

// Plugin to normalize imports: remove trailing slashes
const normalizeImportsPlugin = {
  name: 'normalize-imports',
  enforce: 'pre' as const,
  resolveId(id, importer) {
    if (id.endsWith('/') && !id.endsWith('//')) {
      return id.slice(0, -1);
    }
    return null;
  },
};

export default defineConfig({
  // Explicit tsconfig: Oxc auto-discovery skips files outside a project's
  // `include`, which left lit decorators untransformed for ui-components.
  tsconfig: 'tsconfig.root.json',
  plugins: [normalizeImportsPlugin],
  resolve: {
    alias: aliases,
  },
  transformMode: {
    web: ['**/*.ts'],
    ssr: ['**/*.ts'],
  },
  experimental: {
    vm: {
      isolate: false,
    },
  },
  // Exclude problematic native modules from transformation
  deps: {
    external: [
      'node-llama-cpp',
      'src/lm/providers/embedded-llamacpp.ts',
      'src/lm/providers/llamacpp.ts',
    ],
    include: ['@senars/metrics/prometheus', '@senars/tools/adapters/self/context'],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      // E2E needs live transports; run via `pnpm test:e2e:*` (sets VITEST_E2E=1)
      ...(process.env.VITEST_E2E ? [] : ['**/tests/e2e/**']),
    ],
    setupFiles: ['./tests/setup/vitest-setup.ts'],
    testTimeout: 15000,
    teardownTimeout: 10000,
    coverage: { provider: 'v8', reporter: ['text', 'json', 'html'] },
    // Forks pool for E2E (native modules); threads for unit tests (shared module cache).
    pool: process.env.VITEST_E2E ? 'forks' : 'threads',
    maxConcurrency: 8,
    // Isolation only for E2E; unit tests share module cache to avoid 354x import overhead.
    isolate: !!process.env.VITEST_E2E,
    // Cache transformed modules on disk; reuse across reruns/cold starts.
    fsModuleCache: true,
    // Suppress AI SDK deprecation warnings and localStorage experimental warnings
    env: {
      AI_SDK_LOG_WARNINGS: 'false',
      NODE_OPTIONS: '--no-warnings',
      // Ambient .models discovery is a production default; hermetic tiers
      // opt out (explicit LM_LLAMACPP_MODEL legs still run).
      SENARS_DISABLE_MODEL_DISCOVERY: '1',
    },
  },
});
