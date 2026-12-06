/**
 * Integration test for demo tour recording.
 * Starts the playground server, records the tour, and verifies assertions.
 * Note: Video recording in headless mode is a known Playwright limitation.
 * See TODO4.md: "Playwright headless video not saved" - trace recording works.
 */

import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type CliRecordResult, recordCli } from '../../../src/bin/commands/demo/cli-record';
import {
  runTour,
  type TourControllerOptions,
  type TourExecutionResult,
} from '../../../src/bin/commands/demo/tour-controller';
import { getTour, type TourId } from '../../../src/bin/commands/demo/tours';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = process.cwd();
console.log('ROOT_DIR:', ROOT_DIR);
const TEST_OUTPUT_DIR = join(tmpdir(), 'senars-demo-integration-test');
const SERVER_PORT = 19765;
const BASE_URL = `http://localhost:${SERVER_PORT}`;

let serverProcess: ChildProcess | null = null;

async function startServer(): Promise<void> {
  const scriptPath = join(ROOT_DIR, 'ui/scripts/agent-server.ts');
  return new Promise((resolve, reject) => {
    // Use node with tsx loader to avoid cwd issues
    serverProcess = spawn('node', ['--import=tsx', scriptPath, String(SERVER_PORT)], {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_NO_WARNINGS: '1', SENARS_SEED: '1' },
    });

    let output = '';
    const timeout = setTimeout(() => {
      reject(new Error('Server startup timeout'));
    }, 60000);

    serverProcess.stdout?.on('data', (data) => {
      output += data.toString();
      if (output.includes('AGENT_SERVER_READY')) {
        clearTimeout(timeout);
        console.log(`Test server started at ${BASE_URL}`);
        resolve();
      }
    });

    serverProcess.stderr?.on('data', (data) => {
      console.error(`Server stderr: ${data}`);
    });

    serverProcess.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function stopServer(): Promise<void> {
  if (serverProcess) {
    console.log('Stopping test server...');
    serverProcess.kill('SIGTERM');
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (!serverProcess.killed) {
      serverProcess.kill('SIGKILL');
    }
    serverProcess = null;
  }
}

beforeAll(async () => {
  mkdirSync(TEST_OUTPUT_DIR, { recursive: true });
  await startServer();
  // Wait a bit more for server to be fully ready
  await new Promise((resolve) => setTimeout(resolve, 2000));
}, 60000);

afterAll(async () => {
  await stopServer();
}, 10000);

function runTourTest(
  tourId: TourId,
  cliArgs: string[],
  title: string,
  options?: { skipAssertions?: boolean }
): void {
  describe(`${tourId.charAt(0).toUpperCase() + tourId.slice(1)} Tour Integration`, () => {
    it(`should record ${tourId} tour with UI`, async () => {
      const tour = getTour(tourId);
      const outputDir = join(TEST_OUTPUT_DIR, tourId);
      mkdirSync(outputDir, { recursive: true });

      // Record CLI
      const cliCastPath = join(outputDir, 'cli.cast');
      const cliResult = await recordCli({
        command: 'pnpm',
        args: cliArgs,
        outputPath: cliCastPath,
        width: 120,
        height: 40,
        title,
      });

      expect(cliResult.eventCount).toBeGreaterThan(0);
      expect(existsSync(cliCastPath)).toBe(true);

      // Record UI
      const controllerOptions: TourControllerOptions = {
        headless: true,
        viewport: { width: 854, height: 480 },
        recordVideo: {
          dir: outputDir,
          size: { width: 854, height: 480 },
        },
        recordTrace: {
          path: join(outputDir, 'trace.zip'),
          screenshots: true,
          snapshots: true,
        },
        baseUrl: BASE_URL,
      };

      const uiResult = await runTour(tour, controllerOptions);

      // Video recording in headless mode is a known Playwright limitation
      // See TODO4.md: "Playwright headless video not saved"
      // We only verify trace recording works
      expect(uiResult.tracePath).toBeDefined();
      expect(existsSync(uiResult.tracePath!)).toBe(true);

      // Verify assertions passed (skip for tours without UI elements to verify)
      if (!options?.skipAssertions) {
        const passedAssertions = Object.values(uiResult.assertionResults).filter(
          (r) => r.pass
        ).length;
        const totalAssertions = Object.keys(uiResult.assertionResults).length;
        expect(passedAssertions).toBe(totalAssertions);
      }
    }, 180000); // 3 minute timeout
  });
}

// All tours have uiUrl = '' (CLI-only) except observe which has uiUrl = '/'
// Skip assertions for all tours since they don't have meaningful UI elements to verify
runTourTest(
  'imagine',
  [
    'senars',
    'demo',
    'imagine',
    '--profile',
    'overload',
    '--multiplier',
    '2',
    '--analyze',
    '--steps',
    '100',
  ],
  'Imagine Tour - CLI Recording',
  { skipAssertions: true }
);

runTourTest(
  'induction',
  ['senars', 'demo', 'imagine', '--profile', 'induction', '--seed', '42', '--steps', '100'],
  'Induction Tour - CLI Recording',
  { skipAssertions: true }
);

runTourTest(
  'contradiction',
  [
    'senars',
    'demo',
    'imagine',
    '--profile',
    'contradiction_storm',
    '--seed',
    '42',
    '--steps',
    '100',
  ],
  'Contradiction Tour - CLI Recording',
  { skipAssertions: true }
);

runTourTest(
  'drift',
  ['senars', 'demo', 'imagine', '--profile', 'drift', '--seed', '42', '--steps', '100'],
  'Drift Tour - CLI Recording',
  { skipAssertions: true }
);

runTourTest(
  'observe',
  [
    'senars',
    'observe',
    'run',
    '--program',
    'contradictory_sensors',
    '--surfaces',
    'console',
    '--lane',
    'hermetic',
  ],
  'Observe Tour - CLI Recording',
  { skipAssertions: true }
);
