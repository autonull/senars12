import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './scenarios',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: [
    ['html', { open: 'never' }],
    ['list'],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],

  webServer: {
    command: 'NODE_NO_WARNINGS=1 tsx --tsconfig ../tsconfig.root.json scripts/guarded-agent-server.ts 3456',
    port: 3456,
    reuseExistingServer: false,
    cwd: process.cwd(),
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: 30000,
  },

  use: {
    baseURL: process.env.TEST_URL || 'http://localhost:3456',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  // Chromium-only lane (owner S118): firefox/webkit executables are not
  // part of the dev/verify environment; the F bound is Chromium-only.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  timeout: 30000,
  expect: { timeout: 15000 },
});
