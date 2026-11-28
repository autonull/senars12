/**
 * Integration test for arcade tour recording.
 * Starts the playground server, records the tour, and verifies assertions.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { recordCli, type CliRecordResult } from '../../../src/bin/commands/demo/cli-record';
import { runTour, type TourExecutionResult, type TourControllerOptions } from '../../../src/bin/commands/demo/tour-controller';
import { getTour, type TourId } from '../../../src/bin/commands/demo/tours';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';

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
    await new Promise(resolve => setTimeout(resolve, 1000));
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
  await new Promise(resolve => setTimeout(resolve, 2000));
}, 60000);

afterAll(async () => {
  await stopServer();
}, 10000);

describe('Arcade Tour Integration', () => {
  it('should record arcade tour with UI', async () => {
    const tour = getTour('arcade');
    const outputDir = join(TEST_OUTPUT_DIR, 'arcade');
    mkdirSync(outputDir, { recursive: true });

    // Record CLI
    const cliCastPath = join(outputDir, 'cli.cast');
    const cliResult = await recordCli({
      command: 'pnpm',
      args: ['senars', 'demo', 'arcade', '--games', 'snake', '--arms', 'heuristic,random', '--episodes', '1', '--render'],
      outputPath: cliCastPath,
      width: 120,
      height: 40,
      title: 'Arcade Tournament - CLI Recording',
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

    expect(uiResult.videoPath).toBeDefined();
    expect(existsSync(uiResult.videoPath!)).toBe(true);
    expect(uiResult.tracePath).toBeDefined();
    expect(existsSync(uiResult.tracePath!)).toBe(true);

    // Verify assertions
    const passedAssertions = Object.values(uiResult.assertionResults).filter(r => r.pass).length;
    const totalAssertions = Object.keys(uiResult.assertionResults).length;
    expect(passedAssertions).toBe(totalAssertions);
  }, 180000); // 3 minute timeout
});

describe('REPL Tour Integration', () => {
  it('should record repl tour with UI', async () => {
    const tour = getTour('repl');
    const outputDir = join(TEST_OUTPUT_DIR, 'repl');
    mkdirSync(outputDir, { recursive: true });

    // Record CLI (just test the command starts)
    const cliCastPath = join(outputDir, 'cli.cast');
    const cliResult = await recordCli({
      command: 'echo',
      args: ['REPL tour - playground server already running'],
      outputPath: cliCastPath,
      width: 120,
      height: 40,
      title: 'REPL Playground - CLI Recording',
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

    expect(uiResult.videoPath).toBeDefined();
    expect(existsSync(uiResult.videoPath!)).toBe(true);
    expect(uiResult.tracePath).toBeDefined();
    expect(existsSync(uiResult.tracePath!)).toBe(true);

    // Verify assertions
    const passedAssertions = Object.values(uiResult.assertionResults).filter(r => r.pass).length;
    const totalAssertions = Object.keys(uiResult.assertionResults).length;
    expect(passedAssertions).toBe(totalAssertions);
  }, 180000);
});

describe('Observe Tour Integration', () => {
  it('should record observe tour with UI', async () => {
    const tour = getTour('observe');
    const outputDir = join(TEST_OUTPUT_DIR, 'observe');
    mkdirSync(outputDir, { recursive: true });

    // Record CLI
    const cliCastPath = join(outputDir, 'cli.cast');
    const cliResult = await recordCli({
      command: 'echo',
      args: ['Observe tour - using observe CLI'],
      outputPath: cliCastPath,
      width: 120,
      height: 40,
      title: 'Observe Program Run - CLI Recording',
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

    expect(uiResult.videoPath).toBeDefined();
    expect(existsSync(uiResult.videoPath!)).toBe(true);
    expect(uiResult.tracePath).toBeDefined();
    expect(existsSync(uiResult.tracePath!)).toBe(true);

    // Verify assertions
    const passedAssertions = Object.values(uiResult.assertionResults).filter(r => r.pass).length;
    const totalAssertions = Object.keys(uiResult.assertionResults).length;
    expect(passedAssertions).toBe(totalAssertions);
  }, 180000);
});

describe('Dashboard Tour Integration', () => {
  it('should record dashboard tour with UI', async () => {
    const tour = getTour('dashboard');
    const outputDir = join(TEST_OUTPUT_DIR, 'dashboard');
    mkdirSync(outputDir, { recursive: true });

    // Record UI only (no CLI for dashboard)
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

    expect(uiResult.videoPath).toBeDefined();
    expect(existsSync(uiResult.videoPath!)).toBe(true);
    expect(uiResult.tracePath).toBeDefined();
    expect(existsSync(uiResult.tracePath!)).toBe(true);

    // Verify assertions
    const passedAssertions = Object.values(uiResult.assertionResults).filter(r => r.pass).length;
    const totalAssertions = Object.keys(uiResult.assertionResults).length;
    expect(passedAssertions).toBe(totalAssertions);
  }, 180000);
});