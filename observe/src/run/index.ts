import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from '../logger.js';
import { generateId } from '../schema.js';
import { Paths } from '../bundle.js';
import { EventBus } from '@senars/events/event-bus';
import { Recorder, createRecorder } from '../recorders.js';
import { runChecks, type CheckResult } from '../checks.js';
import { renderReport } from '../report.js';
import { emitTask } from '../task.js';
import type { ObserveProgram } from '../programs.js';
import type { Manifest, Verdict } from '../schema.js';
import { writeBundleFiles, writeAdHocManifest } from '../bundle.js';
import { observeRunBatch, renderBatchSummaryReport, type BatchRunOptions, type BatchRunResult, type BatchSummary } from './batch.js';
import type { ScenarioSpec } from '@senars/tools/adapters/scenario-execute';

const logger = getLogger('ObserveRun');

export { observeRunBatch, renderBatchSummaryReport, type BatchRunOptions, type BatchRunResult, type BatchSummary } from './batch.js';

export interface ObserveRunOptions {
  program: ObserveProgram;
  deps: any;
  bundleDir?: string;
  runReview?: boolean;
}

export interface ObserveRunResult {
  runId: string;
  bundleDir: string;
  manifest: Manifest;
  eventDigest: string;
  scenarioResult: any;
  checks: CheckResult[];
  verdict: any;
  reportPath: string;
  taskPath?: string;
}

export interface FailureBundle {
  runId: string;
  program: ObserveProgram;
  manifest: Manifest;
  verdict: Verdict;
  checks: CheckResult[];
  timestamp: number;
}

export type FailureHook = (bundle: FailureBundle) => Promise<void> | void;

const hooks: FailureHook[] = [];

export function registerFailureHook(hook: FailureHook): void {
  hooks.push(hook);
}

export async function runFailureHooks(bundle: FailureBundle): Promise<void> {
  if (hooks.length === 0) return;
  
  logger.info('Running failure hooks', { runId: bundle.runId, hooks: hooks.length });
  
  await Promise.allSettled(
    hooks.map(async (hook) => {
      try {
        await hook(bundle);
      } catch (error) {
        logger.error('Failure hook error', error instanceof Error ? error : new Error(String(error)), { runId: bundle.runId });
      }
    })
  );
}

export function createFailureBundle(
  runId: string,
  program: ObserveProgram,
  manifest: Manifest,
  verdict: Verdict,
  checks: CheckResult[]
): FailureBundle {
  return { runId, program, manifest, verdict, checks, timestamp: Date.now() };
}

export function hasActionableFindings(verdict: Verdict, checks: CheckResult[]): boolean {
  const hasWarnOrFailFindings = verdict.findings.some((f) => f.severity === 'warn' || f.severity === 'fail');
  const hasFailedChecks = checks.some((c) => !c.passed);
  return hasWarnOrFailFindings || hasFailedChecks;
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

async function createVerdict(bundleDir: string, program: ObserveProgram, checks: CheckResult[], runId: string, runReview: boolean): Promise<any> {
  const { reviewBundle } = await import('../review.js');
  return runReview ? reviewBundle(bundleDir, program, checks) : { runId, programId: program.name, overall: checks.some((c) => !c.passed) ? 'fail' : 'pass', perception: 'text', findings: [] };
}

export async function observeRecord(command: string, name: string, surfaces: ('console' | 'ui')[] = ['console'], lane: 'hermetic' | 'live' = 'hermetic', uiUrl?: string): Promise<{ runId: string; bundleDir: string; manifest: Manifest }> {
  const bundleDir = join(Paths.cacheObservations, name);
  await fs.mkdir(bundleDir, { recursive: true });

  logger.info('Starting ad-hoc recording', { runId: name, command });

  const recorder = await createRecorder({ bundleDir, surfaces, keyframeMarks: [], maxFrames: 100, lane, eventBus: new EventBus(), uiUrl });

  const { spawn } = await import('node:child_process');
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, { shell: true, stdio: 'inherit' });
    child.on('exit', (code: number | null) => code === 0 ? resolve() : reject(new Error(`Command exited with code ${code}`)));
    child.on('error', reject);
  });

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

export async function runCommand(command: string): Promise<void> {
  const { spawn } = await import('node:child_process');
  const child = spawn(command, { shell: true, stdio: 'inherit' });
  await new Promise<void>((resolve, reject) => { child.on('exit', (code: number | null) => code === 0 ? resolve() : reject(new Error(`Command exited with code ${code}`))); child.on('error', reject); });
}

export async function observeRun(options: ObserveRunOptions): Promise<ObserveRunResult> {
  const runId = generateId();
  const bundleDir = options.bundleDir ?? join(Paths.cacheObservations, runId);
  await fs.mkdir(bundleDir, { recursive: true });

  logger.info('Starting observe run', { runId, program: options.program.name });

  const recorder = await createRecorder({
    bundleDir,
    surfaces: options.program.observe.surfaces,
    keyframeMarks: options.program.observe.keyframeMarks,
    maxFrames: options.program.observe.maxFrames,
    lane: options.program.observe.lane,
    eventBus: new EventBus(),
    uiUrl: options.program.observe.uiUrl,
  });

  const { runScenario } = await import('@senars/tools/adapters/scenario-execute');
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