import { defineConfig } from 'vitest/config';
import baseConfig from './vitest.config.ts';

export default defineConfig({
  ...baseConfig,
  test: {
    ...baseConfig.test,
    include: ['tests/unit/**/*.test.ts'],
    exclude: [
      ...(baseConfig.test?.exclude || []),
      '**/tests/contracts/**',
      '**/tests/integration/**',
      '**/tests/e2e/**',
      '**/tests/demo/**',
      '**/tests/benchmark/**',
    ],
  },
});
