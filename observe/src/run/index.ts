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
import { runFailureHooks, createFailureBundle, hasActionableFindings } from '../hooks.js';
import type { ObserveProgram } from '../programs.js';
import type { Manifest } from '../schema.js';
import { writeBundleFiles, writeAdHocManifest, writeBundle } from '../bundle.js';
import { toScenarioSpec } from './spec.js';
import { updateManifest } from './manifest-update.js';
import { createVerdict } from './verdict.js';
import { observeRecord, runCommand } from './record.js';
import { observeRunBatch, renderBatchSummaryReport, type BatchRunOptions, type BatchRunResult, type BatchSummary } from './batch.js';
import { initOtel, getTracer, withSpan, shutdownOtel, tracingEnabled } from '@senars/otel';
import { updateCognitiveStateMetrics } from '@senars/metrics';

const logger = getLogger('ObserveRun');

export { observeRecord, runCommand } from './record.js';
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
  duration_ms: number;
}

export async function observeRun(options: ObserveRunOptions): Promise<ObserveRunResult> {
  // Initialize OTel if not already initialized (CC1)
  await initOtel({
    serviceName: 'senars-observe',
    otlpEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
    enabled: process.env.OTEL_ENABLED !== 'false',
  });

  return withSpan('observe.run', {
    'observe.program': options.program.name,
    'observe.lane': options.program.observe.lane,
  }, async (span) => {
    const startTime = Date.now();
    const runId = generateId();
    const bundleDir = options.bundleDir ?? join(Paths.cacheObservations, runId);
    await fs.mkdir(bundleDir, { recursive: true });

    span.setAttribute('observe.runId', runId);
    span.setAttribute('observe.bundleDir', bundleDir);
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
    updateManifest(manifest, runId, options.program, recorder.getEventSeq(), scenarioResult);

    // Write updated manifest to disk before running checks
    await writeBundle({ bundleDir, manifest });

    const checks = await runChecks(bundleDir, options.program);
    const verdict = await createVerdict(bundleDir, options.program, checks, runId, options.runReview !== false);

    const report = renderReport(manifest, verdict, checks);
    const reportPath = await writeBundleFiles({ bundleDir, manifest, verdict, checks, report });

    let taskPath: string | undefined;
    if (verdict.overall !== 'pass' && verdict.overall !== 'uncertain') taskPath = await emitTask(bundleDir, manifest, verdict, checks);

    if (hasActionableFindings(verdict, checks)) await runFailureHooks(createFailureBundle(runId, options.program, manifest, verdict, checks));

    const duration_ms = Date.now() - startTime;
    span.setAttribute('observe.duration_ms', duration_ms);
    span.setAttribute('observe.verdict', verdict.overall);
    span.setAttribute('observe.findings_count', verdict.findings?.length ?? 0);
    
    // Record metrics (CC2)
    updateCognitiveStateMetrics({
      beliefCount: 0,
      goalCount: 0,
      drives: {},
      focusWeights: {},
      activeCycles: 0,
      activeTasks: {},
    });

    logger.info('Observe run completed', { runId, verdict: verdict.overall, taskPath, duration_ms });
    return { runId, bundleDir, manifest, eventDigest, scenarioResult, checks, verdict, reportPath, taskPath, duration_ms };
  });
}