import { defineConfig } from 'vitest/config';
import baseConfig from './vitest.config.ts';

export default defineConfig({
  ...baseConfig,
  test: {
    ...baseConfig.test,
    include: ['tests/integration/**/*.test.ts'],
    exclude: [
      ...(baseConfig.test?.exclude || []),
      '**/tests/unit/**',
      '**/tests/contracts/**',
      '**/tests/e2e/**',
      '**/tests/demo/**',
      '**/tests/benchmark/**',
    ],
  },
});
