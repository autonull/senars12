import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { EventBus } from '@senars/events';
import { updateCognitiveStateMetrics } from '@senars/metrics';
import { createNAR } from '@senars/nar';
import { getTracer, initOtel, shutdownOtel, tracingEnabled, withSpan } from '@senars/otel';
import { SeededRNG } from '@senars/util/random';
import { Paths, writeAdHocManifest, writeBundle, writeBundleFiles } from '../bundle.js';
import { type CheckResult, runChecks } from '../checks.js';
import { createFailureBundle, hasActionableFindings, runFailureHooks } from '../hooks.js';
import { getLogger } from '../logger.js';
import type { ObserveProgram } from '../programs.js';
import { createRecorder, Recorder } from '../recorders.js';
import { renderReport } from '../report.js';
import type { Manifest } from '../schema.js';
import { generateId } from '../schema.js';
import { emitTask } from '../task.js';
import {
  type BatchRunOptions,
  type BatchRunResult,
  type BatchSummary,
  observeRunBatch,
  renderBatchSummaryReport,
} from './batch.js';
import { updateManifest } from './manifest-update.js';
import { observeRecord, runCommand } from './record.js';
import { toScenarioSpec } from './spec.js';
import { createVerdict } from './verdict.js';

const logger = getLogger('ObserveRun');

export {
  type BatchRunOptions,
  type BatchRunResult,
  type BatchSummary,
  observeRunBatch,
  renderBatchSummaryReport,
} from './batch.js';
export { observeRecord, runCommand } from './record.js';
export { runSpawnedProgram, resolveCommand, childEnv, type SpawnedRunOptions, type SpawnedRunResult } from './spawned.js';
export {
  MODEL_BENCHMARK_PREFIX,
  runModelBenchmark,
  type BenchmarkItemReport,
  type ModelBenchmarkOptions,
  type ModelBenchmarkReport,
} from './model-benchmark.js';
export {
  BATTERY_PREFIX,
  BATTERY_SPECS,
  GATE_FALLBACK,
  DEMO_BATTERY_ITEMS,
  batterySpecFor,
  classifyBatteryOutput,
  segmentOf,
  turnSegmentsOf,
  fabricatedTwins,
  gateCorpusRows,
  hasTransportBundle,
  auditSearchCrutch,
  presentTranscript,
  runBattery,
  stripLmBanner,
  type BatteryClassification,
  type BatteryClassName,
  type BatteryItemReport,
  type BatteryOptions,
  type BatteryOutcome,
  type BatteryReport,
  type BatterySpec,
  type GateCorpusInput,
  type GateCorpusLabel,
  type GateCorpusRow,
  type GateNoteKind,
  type SearchAuditItem,
  type SearchCrutchAudit,
} from './battery.js';

export interface ObserveRunOptions {
  program: ObserveProgram;
  deps: any;
  bundleDir?: string;
  runReview?: boolean;
  seed?: number;
}

/** Generate deterministic runId from seed. */
function generateDeterministicRunId(seed: number): string {
  return createHash('sha256').update(`run-${seed}`).digest('hex').slice(0, 26);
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

  // Create NAR with seeded RNG if seed provided, otherwise use deps.nar
  let nar = options.deps.nar;
  if (options.seed !== undefined) {
    const rng = new SeededRNG(options.seed);
    nar = createNAR({ ...options.deps, rng });
  }

  return withSpan(
    'observe.run',
    {
      'observe.program': options.program.name,
      'observe.lane': options.program.observe.lane,
    },
    async (span) => {
      const startTime = Date.now();
      const runId =
        options.seed !== undefined ? generateDeterministicRunId(options.seed) : generateId();
      const bundleDir = options.bundleDir ?? join(Paths.cacheObservations, runId);
      await fs.mkdir(bundleDir, { recursive: true });

      span.setAttribute('observe.runId', runId);
      span.setAttribute('observe.bundleDir', bundleDir);
      logger.info('Starting observe run', {
        runId,
        program: options.program.name,
        seed: options.seed,
      });

      const recorder = await createRecorder({
        bundleDir,
        surfaces: options.program.observe.surfaces,
        keyframeMarks: options.program.observe.keyframeMarks,
        maxFrames: options.program.observe.maxFrames,
        lane: options.program.observe.lane,
        // Record the session's own bus (TODO17 §1.2): an orphan bus left
        // events.jsonl empty and every event check vacuous.
        eventBus: nar?.getSystemEventBus?.() ?? new EventBus(),
        uiUrl: options.program.observe.uiUrl,
      });

      const { runScenario } = await import('@senars/tools/adapters');
      const scenarioResult = await runScenario(nar, toScenarioSpec(options.program));

      const { manifest, eventDigest } = await recorder.stop();
      updateManifest(manifest, runId, options.program, recorder.getEventSeq(), scenarioResult);

      // Write updated manifest to disk before running checks
      await writeBundle({ bundleDir, manifest });

      const checks = await runChecks(bundleDir, options.program);
      const verdict = await createVerdict(
        bundleDir,
        options.program,
        checks,
        runId,
        options.runReview !== false
      );

      // Write verdict to bundle
      await writeBundle({ bundleDir, manifest, verdict });

      const report = renderReport(manifest, verdict, checks);
      const reportPath = await writeBundleFiles({ bundleDir, manifest, verdict, checks, report });

      let taskPath: string | undefined;
      if (verdict.overall !== 'pass' && verdict.overall !== 'uncertain')
        taskPath = await emitTask(bundleDir, manifest, verdict, checks);

      if (hasActionableFindings(verdict, checks))
        await runFailureHooks(
          createFailureBundle(runId, options.program, manifest, verdict, checks)
        );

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

      logger.info('Observe run completed', {
        runId,
        verdict: verdict.overall,
        taskPath,
        duration_ms,
      });
      return {
        runId,
        bundleDir,
        manifest,
        eventDigest,
        scenarioResult,
        checks,
        verdict,
        reportPath,
        taskPath,
        duration_ms,
      };
    }
  );
}
