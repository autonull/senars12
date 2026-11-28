import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import { generateId } from './schema.js';
import { Paths } from './bundle.js';
import type { ScenarioSpec } from '@senars/tools/adapters/scenario-execute';
import { runScenario, type ScenarioRunnerDeps, type ScenarioResult } from '@senars/tools/adapters/scenario-execute';
import { EventBus } from '@senars/events/event-bus';
import { Recorder, createRecorder } from './record.js';
import { runChecks, type CheckResult } from './checks.js';
import { reviewBundle, type Verdict } from './review.js';
import { renderReport } from './report.js';
import { emitTask } from './task.js';
import { runFailureHooks, createFailureBundle, hasActionableFindings } from './hooks.js';
import type { ObserveProgram } from './programs.js';
import type { Manifest } from './schema.js';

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
  const reportPath = join(bundleDir, 'report.md');

  await Promise.all([
    fs.writeFile(join(bundleDir, 'manifest.json'), JSON.stringify(manifest, null, 2)),
    fs.writeFile(join(bundleDir, 'checks.json'), JSON.stringify(checks, null, 2)),
    fs.writeFile(join(bundleDir, 'verdict.json'), JSON.stringify(verdict, null, 2)),
    fs.writeFile(reportPath, report),
  ]);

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

  await fs.writeFile(join(bundleDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  logger.info('Ad-hoc recording completed', { runId: name });
  return { runId: name, bundleDir, manifest };
}

async function runCommand(command: string): Promise<void> {
  const { spawn } = await import('node:child_process');
  const child = spawn(command, { shell: true, stdio: 'inherit' });
  await new Promise<void>((resolve, reject) => { child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`Command exited with code ${code}`))); child.on('error', reject); });
}