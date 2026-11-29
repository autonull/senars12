/**
 * Shared utilities for demo scripts.
 */

import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFlags } from '@senars/util/cli';
import { spawn } from 'node:child_process';

export function getScriptRoot(importMetaUrl: string): string {
  const __filename = fileURLToPath(importMetaUrl);
  const __dirname = dirname(__filename);
  return resolve(__dirname, '..');
}

export function getReportsDir(root: string): string {
  return join(root, '.reports');
}

export function getDemoRunsDir(root: string): string {
  return join(root, '.reports', 'demo-runs');
}

export function getDemoBaselinesDir(root: string): string {
  return join(root, '.reports', 'demo-baselines');
}

export function parseScriptFlags(): ReturnType<typeof parseFlags> {
  return parseFlags();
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
  const { execFileSync } = await import('node:child_process');

  try {
    const stdout = execFileSync(cmd, args, {
      cwd: root,
      env: { ...process.env, ...options.env, NODE_NO_WARNINGS: '1' },
      encoding: 'utf-8',
      timeout: options.timeout ?? 120000,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { stdout, stderr: '', code: 0 };
  } catch (error: any) {
    return {
      stdout: error.stdout ?? '',
      stderr: error.stderr ?? error.message ?? String(error),
      code: error.status ?? error.code ?? 1,
      error: error.message,
    };
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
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

export async function recordDemoTour(
  root: string,
  config: DemoTourConfig
): Promise<RunCommandResult> {
  const args = [
    'senars', 'demo', 'record',
    '--tour', config.tour,
  ];

  if (config.headless !== undefined) args.push(config.headless ? '--headless' : '--no-headless');
  if (config.draft) args.push('--draft');
  if (config.baseUrl) args.push('--base-url', config.baseUrl);
  if (config.metrics) args.push('--metrics');
  if (config.metricsFilter) args.push('--metrics-filter', config.metricsFilter);
  if (config.outputDir) args.push('--output', config.outputDir);
  if (config.baseline) args.push('--baseline', config.baseline);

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
  const args = [
    'senars', 'demo', 'diff',
    '--baseline', baseline,
    '--current', current,
  ];

  if (tour) args.push('--tour', tour);
  if (assertOnly) args.push('--assert-only');
  if (metrics) args.push('--metrics');
  if (outputFile) args.push('--output', outputFile);

  return runCommand('pnpm', args, { cwd: root });
}

export async function validateDemoArtifacts(
  root: string,
  options: { baseline?: string; tour?: string; checkManifests?: boolean; checkAssertions?: boolean } = {}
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