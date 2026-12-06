/**
 * Shared utilities for demo scripts.
 */

import { spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFlags } from '@senars/util/cli';
import {
  getDemoBaselinesDir,
  getDemoRoot,
  getDemoRunsDir,
} from '../../src/bin/commands/demo/lib/paths';

export function getScriptRoot(importMetaUrl: string): string {
  const __filename = fileURLToPath(importMetaUrl);
  return resolve(dirname(__filename), '..');
}

export interface RunCommandResult {
  stdout: string;
  stderr: string;
  code: number;
  error?: string;
}

export async function runCommand(
  cmd: string,
  args: string[],
  options: { cwd?: string; env?: Record<string, string>; timeout?: number } = {}
): Promise<RunCommandResult> {
  const root = options.cwd ?? process.cwd();

  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: root,
      env: { ...process.env, ...options.env, NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (data) => {
      stdout += data.toString();
    });
    child.stderr?.on('data', (data) => {
      stderr += data.toString();
    });

    const timeout = options.timeout ?? 300000;
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({
        stdout,
        stderr: stderr + '\nTimeout after ' + timeout + 'ms',
        code: 124,
        error: 'Timeout',
      });
    }, timeout);

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code: code ?? 0 });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code: 1, error: err.message });
    });
  });
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface DemoTourConfig {
  tour: string;
  headless?: boolean;
  draft?: boolean;
  baseUrl?: string;
  metrics?: boolean;
  metricsFilter?: string;
  outputDir?: string;
  baseline?: string;
}

function buildDemoArgs(baseArgs: string[], config: Partial<DemoTourConfig>): string[] {
  const args = [...baseArgs];
  if (config.headless !== undefined) args.push(config.headless ? '--headless' : '--no-headless');
  if (config.draft) args.push('--draft');
  if (config.baseUrl) args.push('--base-url', config.baseUrl);
  if (config.metrics) args.push('--metrics');
  if (config.metricsFilter) args.push('--metrics-filter', config.metricsFilter);
  if (config.outputDir) args.push('--output', config.outputDir);
  if (config.baseline) args.push('--baseline', config.baseline);
  return args;
}

export async function recordDemoTour(
  root: string,
  config: DemoTourConfig
): Promise<RunCommandResult> {
  const args = buildDemoArgs(['senars', 'demo', 'record', '--tour', config.tour], config);
  return runCommand('pnpm', args, { cwd: root });
}

export async function diffDemoTours(
  root: string,
  baseline: string,
  current: string,
  tour?: string,
  assertOnly?: boolean,
  metrics?: boolean,
  outputFile?: string
): Promise<RunCommandResult> {
  const args = ['senars', 'demo', 'diff', '--baseline', baseline, '--current', current];
  if (tour) args.push('--tour', tour);
  if (assertOnly) args.push('--assert-only');
  if (metrics) args.push('--metrics');
  if (outputFile) args.push('--output', outputFile);
  return runCommand('pnpm', args, { cwd: root });
}

export async function validateDemoArtifacts(
  root: string,
  options: {
    baseline?: string;
    tour?: string;
    checkManifests?: boolean;
    checkAssertions?: boolean;
  } = {}
): Promise<RunCommandResult> {
  const args = ['demo:validate'];
  if (options.baseline) args.push('--baseline', options.baseline);
  if (options.tour) args.push('--tour', options.tour);
  if (options.checkManifests) args.push('--check-manifests');
  if (options.checkAssertions) args.push('--check-assertions');
  return runCommand('pnpm', args, { cwd: root });
}

export async function generateDemoGallery(
  root: string,
  outputDir: string
): Promise<RunCommandResult> {
  return runCommand('pnpm', ['demo:gallery', '--output', outputDir], { cwd: root });
}
