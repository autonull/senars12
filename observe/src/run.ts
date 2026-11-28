import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import { generateId } from './schema.js';
import { Paths } from './bundle.js';
import type { ScenarioSpec } from '@senars/tools/adapters/scenario-execute';
import { runScenario, type ScenarioRunnerDeps, type ScenarioResult } from '@senars/tools/adapters/scenario-execute';
import { EventBus } from '@senars/events/event-bus';
import { Recorder, createRecorder } from './recorders.js';
import { runChecks, type CheckResult } from './checks.js';
import { reviewBundle, type Verdict } from './review.js';
import { renderReport } from './report.js';
import { emitTask } from './task.js';
import { runFailureHooks, createFailureBundle, hasActionableFindings } from './hooks.js';
import type { ObserveProgram } from './programs.js';
import type { Manifest } from './schema.js';
import { writeBundleFiles, writeAdHocManifest } from './bundle.js';

const logger = getLogger('ObserveRun');

export interface ObserveRunOptions {
  program: ObserveProgram;
  deps: ScenarioRunnerDeps;
  bundleDir?: string;
  runReview?: boolean;
}

export interface ObserveRunResult {
  runId: string;
  bundleDir: string;
  manifest: Manifest;
  eventDigest: string;
  scenarioResult: ScenarioResult;
  checks: CheckResult[];
  verdict: Verdict;
  reportPath: string;
  taskPath?: string;
}

export interface BatchRunOptions {
  programs: ObserveProgram[];
  deps: ScenarioRunnerDeps;
  baseBundleDir?: string;
  runReview?: boolean;
  onProgress?: (completed: number, total: number, result: ObserveRunResult) => void;
}

export interface BatchRunResult {
  results: ObserveRunResult[];
  summary: BatchSummary;
}

export interface BatchSummary {
  total: number;
  passed: number;
  warned: number;
  failed: number;
  uncertain: number;
  totalFindings: number;
  totalDurationMs: number;
}

export async function observeRun(options: ObserveRunOptions): Promise<ObserveRunResult> {
  const runId = generateId();
  const bundleDir = options.bundleDir ?? join(Paths.cacheObservations, runId);
  await fs.mkdir(bundleDir, { recursive: true });

  logger.info('Starting observe run', { runId, program: options.program.name });

  const eventBus = new EventBus();
  const recorder = await createRecorder({
    bundleDir,
    surfaces: options.program.observe.surfaces,
    keyframeMarks: options.program.observe.keyframeMarks,
    maxFrames: options.program.observe.maxFrames,
    lane: options.program.observe.lane,
    eventBus,
    uiUrl: options.program.observe.uiUrl,
  });

  const scenarioResult = await runScenario(options.deps.nar, toScenarioSpec(options.program));

  const { manifest, eventDigest } = await recorder.stop();
  updateManifest(manifest, runId, options.program, recorder.getEventSeq());

  const checks = await runChecks(bundleDir, options.program);
  const verdict = await createVerdict(bundleDir, options.program, checks, runId, options.runReview !== false);

  const report = renderReport(manifest, verdict, checks);
  const reportPath = await writeBundleFiles({ bundleDir, manifest, verdict, checks, report });

  let taskPath: string | undefined;
  if (verdict.overall !== 'pass' && verdict.overall !== 'uncertain') taskPath = await emitTask(bundleDir, manifest, verdict, checks);

  if (hasActionableFindings(verdict, checks)) await runFailureHooks(createFailureBundle(runId, options.program, manifest, verdict, checks));

  logger.info('Observe run completed', { runId, verdict: verdict.overall, taskPath });
  return { runId, bundleDir, manifest, eventDigest, scenarioResult, checks, verdict, reportPath, taskPath };
}

function toScenarioSpec(program: ObserveProgram): ScenarioSpec {
  return { name: program.name, description: program.description, duration_steps: program.duration_steps, inject: program.inject, success_criteria: program.success_criteria, metadata: program.metadata };
}

function updateManifest(manifest: Manifest, runId: string, program: ObserveProgram, eventSeq: number): void {
  manifest.runId = runId;
  manifest.program = program;
  manifest.seed = program.metadata.seed;
  manifest.fromSeq = 1;
  manifest.toSeq = eventSeq;
}

async function createVerdict(bundleDir: string, program: ObserveProgram, checks: CheckResult[], runId: string, runReview: boolean): Promise<Verdict> {
  return runReview ? reviewBundle(bundleDir, program, checks) : { runId, programId: program.name, overall: checks.some((c) => !c.passed) ? 'fail' : 'pass', perception: 'text', findings: [] };
}

export async function observeRecord(command: string, name: string, surfaces: ('console' | 'ui')[] = ['console'], lane: 'hermetic' | 'live' = 'hermetic', uiUrl?: string): Promise<{ runId: string; bundleDir: string; manifest: Manifest }> {
  const bundleDir = join(Paths.cacheObservations, name);
  await fs.mkdir(bundleDir, { recursive: true });

  logger.info('Starting ad-hoc recording', { runId: name, command });

  const eventBus = new EventBus();
  const recorder = await createRecorder({ bundleDir, surfaces, keyframeMarks: [], maxFrames: 100, lane, eventBus, uiUrl });

  await runCommand(command);

  const { manifest, eventDigest } = await recorder.stop();
  manifest.runId = name;
  manifest.program = { name: 'ad-hoc', observe: { surfaces, keyframeMarks: [], maxFrames: 100, lane } };
  manifest.seed = 'ad-hoc';
  manifest.fromSeq = 1;
  manifest.toSeq = recorder.getEventSeq();

  await writeAdHocManifest(bundleDir, manifest);
  logger.info('Ad-hoc recording completed', { runId: name });
  return { runId: name, bundleDir, manifest };
}

async function runCommand(command: string): Promise<void> {
  const { spawn } = await import('node:child_process');
  const child = spawn(command, { shell: true, stdio: 'inherit' });
  await new Promise<void>((resolve, reject) => { child.on('exit', (code: number | null) => code === 0 ? resolve() : reject(new Error(`Command exited with code ${code}`))); child.on('error', reject); });
}

/** Run multiple observe programs in sequence with aggregated results. */
export async function observeRunBatch(options: BatchRunOptions): Promise<BatchRunResult> {
  const startTime = Date.now();
  const results: ObserveRunResult[] = [];
  const { programs, deps, baseBundleDir, runReview = true, onProgress } = options;

  for (let i = 0; i < programs.length; i++) {
    const program = programs[i];
    const bundleDir = baseBundleDir ? join(baseBundleDir, program.name) : undefined;

    const result = await observeRun({ program, deps, bundleDir, runReview });
    results.push(result);

    onProgress?.(i + 1, programs.length, result);
  }

  const summary = computeBatchSummary(results, Date.now() - startTime);
  return { results, summary };
}

function computeBatchSummary(results: ObserveRunResult[], totalDurationMs: number): BatchSummary {
  const verdictCounts = results.reduce((acc, r) => {
    acc[r.verdict.overall] = (acc[r.verdict.overall] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return {
    total: results.length,
    passed: verdictCounts.pass ?? 0,
    warned: verdictCounts.warn ?? 0,
    failed: verdictCounts.fail ?? 0,
    uncertain: verdictCounts.uncertain ?? 0,
    totalFindings: results.reduce((sum, r) => sum + r.verdict.findings.length, 0),
    totalDurationMs,
  };
}

/** Generate a summary report across multiple runs. */
export function renderBatchSummaryReport(summary: BatchSummary, results: ObserveRunResult[]): string {
  const lines: string[] = [
    '# Observe Batch Run Summary',
    '',
    `**Total Runs:** ${summary.total}`,
    `**Duration:** ${(summary.totalDurationMs / 1000).toFixed(1)}s`,
    '',
    '## Verdict Distribution',
    '',
    `- ✅ Passed: ${summary.passed}`,
    `- ⚠️ Warned: ${summary.warned}`,
    `- ❌ Failed: ${summary.failed}`,
    `- ❓ Uncertain: ${summary.uncertain}`,
    '',
    `**Total Findings:** ${summary.totalFindings}`,
    '',
    '## Run Details',
    '',
  ];

  for (const result of results) {
    const status = result.verdict.overall === 'pass' ? '✅' :
      result.verdict.overall === 'warn' ? '⚠️' :
      result.verdict.overall === 'fail' ? '❌' : '❓';

    lines.push(`### ${status} ${result.manifest.program?.name ?? 'unknown'} (\`${result.runId}\`)`);
    lines.push(`- **Verdict:** ${result.verdict.overall.toUpperCase()}`);
    lines.push(`- **Findings:** ${result.verdict.findings.length}`);
    lines.push(`- **Checks:** ${result.checks.filter(c => c.passed).length}/${result.checks.length} passed`);
    lines.push(`- **Bundle:** ${result.bundleDir}`);
    lines.push(`- **Report:** ${result.reportPath}`);
    lines.push('');
  }

  return lines.join('\n');
}

