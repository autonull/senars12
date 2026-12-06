import { defineConfig } from 'vitest/config';
import baseConfig from './vitest.config.ts';

export default defineConfig({
  ...baseConfig,
  test: {
    ...baseConfig.test,
    include: ['tests/e2e/**/*.test.ts'],
    exclude: [
      ...(baseConfig.test?.exclude || []),
      '**/tests/unit/**',
      '**/tests/contracts/**',
      '**/tests/integration/**',
      '**/tests/demo/**',
      '**/tests/benchmark/**',
    ],
    pool: 'forks',
    isolate: true,
  },
});
