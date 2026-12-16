/**
 * Capability benchmark live lane (TODO24 Q2): runs the versioned
 * `CAPABILITY_CORPUS` through the conversational harness and scores the
 * recorded outputs with the hermetic scorer. With no LM_PROVIDER configured
 * the scripted mock provider runs — that is a wiring smoke, not capability
 * evidence; live evidence requires a real provider (llama-server/cloud).
 */
import {
  CAPABILITY_CLASSES,
  CAPABILITY_CORPUS,
  capabilityCorpusDigest,
  capabilityEvalMetrics,
  filterInvalidArms,
  hasTransportBundle,
  scoreCapabilityRun,
  type CapabilityClass,
  type CapabilityOutput,
  type CapabilityScenario,
  type CapabilityTally,
} from '@senars/lm/system-one/capability-corpus';
import { parseFlags } from '@senars/util/cli';
import { pathToFileURL } from 'node:url';
import { ConversationalTestHarness, type ProbeResult, type Scenario } from './framework';
import { describeProvider, resolveProvider, resolveTestLMService } from './providers';

export const capabilityScenarioToScenario = (scenario: CapabilityScenario): Scenario => ({
  name: scenario.id,
  description: scenario.description,
  seedBeliefs: scenario.seedBeliefs ? [...scenario.seedBeliefs] : undefined,
  probes: scenario.probes.map((probe) => ({ input: probe.input })),
});

export const probeResultToOutput = (result: ProbeResult): CapabilityOutput => ({
  text: result.response,
  toolCalls: result.toolCalls.map((call) => call.name),
  fallback: result.errors.length > 0,
});

export const scoreLiveOutputs = (
  byScenario: Readonly<Record<string, readonly CapabilityOutput[]>>,
  corpus: readonly CapabilityScenario[] = CAPABILITY_CORPUS
) => {
  const report = scoreCapabilityRun(corpus, byScenario);
  return {
    report,
    metrics: capabilityEvalMetrics(corpus, report),
    corpusDigest: capabilityCorpusDigest(CAPABILITY_CORPUS),
  };
};

export interface CapabilityRun {
  provider: string;
  report: ReturnType<typeof scoreCapabilityRun>;
  metrics: ReturnType<typeof capabilityEvalMetrics>;
  corpusDigest: string;
  outputs: Record<string, CapabilityOutput[]>;
  invalidCounts: Record<string, number>;
}

/** JSON-safe recorded run: verdicts + metrics + the raw outputs behind them (trend/diagnosis). */
export const toRecordPayload = (run: CapabilityRun) => ({
  provider: run.provider,
  corpusDigest: run.corpusDigest,
  perClass: run.report.perClass,
  totals: run.report.totals,
  metrics: run.metrics.totals,
  verdicts: run.report.verdicts,
  outputs: run.outputs,
});

export interface CapabilityRunRecord {
  recordedAt: string;
  provider: string;
  corpusDigest: string;
  perClass: Record<CapabilityClass, CapabilityTally>;
  totals: CapabilityTally;
  metrics: { brier: number };
  invalidCounts?: Record<string, number>;
}

const isTally = (v: unknown): v is CapabilityTally => {
  if (typeof v !== 'object' || v === null) return false;
  const t = v as Record<string, unknown>;
  return ['correct', 'wrong', 'empty', 'honest', 'invalid', 'total'].every((k) => typeof t[k] === 'number' && Number.isFinite(t[k]));
};

export const isCapabilityRunRecord = (v: unknown): v is CapabilityRunRecord => {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  const perClass = r.perClass as Record<string, unknown> | null;
  const metrics = r.metrics as Record<string, unknown> | null;
  return (
    typeof r.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(r.recordedAt)) &&
    typeof r.provider === 'string' &&
    typeof r.corpusDigest === 'string' &&
    isTally(r.totals) &&
    typeof perClass === 'object' &&
    perClass !== null &&
    CAPABILITY_CLASSES.every((c) => isTally(perClass[c])) &&
    typeof metrics === 'object' &&
    metrics !== null &&
    typeof metrics.brier === 'number' &&
    Number.isFinite(metrics.brier)
  );
};

const tallyDelta = (a: CapabilityTally, b: CapabilityTally): CapabilityTally => ({
  correct: a.correct - b.correct,
  wrong: a.wrong - b.wrong,
  empty: a.empty - b.empty,
  honest: a.honest - b.honest,
  invalid: a.invalid - b.invalid,
  total: a.total - b.total,
});

export interface CapabilityTrendRun extends CapabilityRunRecord {
  brier: number;
  deltaVsBaseline: CapabilityTally;
  deltaVsPrevious: CapabilityTally;
}

export interface CapabilityTrend {
  runs: CapabilityTrendRun[];
  skipped: number;
}

/** Multi-run trend over recorded runs (chronological; first valid run is the baseline). Malformed records are skipped. */
export const capabilityTrend = (records: readonly unknown[]): CapabilityTrend => {
  const valid = records.filter(isCapabilityRunRecord).sort((x, y) => x.recordedAt.localeCompare(y.recordedAt));
  const runs = valid.map((r, i) => ({
    ...r,
    brier: r.metrics.brier,
    deltaVsBaseline: tallyDelta(r.totals, valid[0]?.totals ?? r.totals),
    deltaVsPrevious: tallyDelta(r.totals, valid[i - 1]?.totals ?? r.totals),
  }));
  return { runs, skipped: records.length - valid.length };
};

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

export const formatCapabilityTrend = (trend: CapabilityTrend): string => {
  if (trend.runs.length === 0) return `capability trend: no valid recorded runs (skipped ${trend.skipped})`;
  const lines = [`capability trend (${trend.runs.length} runs, skipped ${trend.skipped})`];
  for (const r of trend.runs)
    lines.push(
      `  ${r.recordedAt} ${r.provider} totals ${r.totals.correct}/${r.totals.total} brier=${r.brier.toFixed(4)} deltaVsBaseline=${signed(r.deltaVsBaseline.correct)} deltaVsPrevious=${signed(r.deltaVsPrevious.correct)}`
    );
  return lines.join('\n');
};

export const runCapabilityCorpus = async (options: { scenarioId?: string } = {}): Promise<CapabilityRun> => {
  const provider = resolveProvider();
  const harness = new ConversationalTestHarness({
    lmService: resolveTestLMService(),
    timeoutMs: provider === 'mock' ? 5_000 : 120_000,
  });
  const scenarios = CAPABILITY_CORPUS.filter((s) => !options.scenarioId || s.id === options.scenarioId);
  const byScenario: Record<string, CapabilityOutput[]> = {};
  try {
    await harness.setup();
    for (const scenario of scenarios) {
      const result = await harness.runScenario(capabilityScenarioToScenario(scenario));
      byScenario[scenario.id] = result.probes.map(probeResultToOutput);
    }
  } finally {
    await harness.teardown();
  }
  // Filter invalid arms (transport-bundle) before scoring, mirroring battery's gateCorpusRows
  const filtered = filterInvalidArms(byScenario);
  const invalidCounts = Object.fromEntries(
    Object.entries(byScenario).map(([id, outputs]) => [id, outputs.length - (filtered[id]?.length ?? 0)])
  );
  return { provider: describeProvider(), ...scoreLiveOutputs(filtered, scenarios), outputs: byScenario, invalidCounts };
};

const main = async (): Promise<void> => {
  const flags = parseFlags();
  if (flags.has('--trend')) {
    const { existsSync, readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join('benchmarks', 'capability-runs');
    const records: unknown[] = existsSync(dir)
      ? readdirSync(dir)
          .filter((f) => f.endsWith('.json'))
          .map((f) => {
            try {
              return JSON.parse(readFileSync(join(dir, f), 'utf8')) as unknown;
            } catch {
              return undefined;
            }
          })
      : [];
    console.log(formatCapabilityTrend(capabilityTrend(records)));
    return;
  }
  const scenarioId = flags.str('--scenario');
  const run = await runCapabilityCorpus({ scenarioId });
  const payload = toRecordPayload(run);
  if (flags.has('--record')) {
    const { mkdirSync, writeFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join('benchmarks', 'capability-runs');
    mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const path = join(dir, `capability-${run.provider.replace(/[^a-z0-9]+/gi, '-')}-${stamp}.json`);
    writeFileSync(path, `${JSON.stringify({ recordedAt: new Date().toISOString(), ...payload }, null, 2)}\n`);
    console.log(`[RECORDED] ${path}`);
  }
  if (flags.has('--json')) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`capability bench (${run.provider}, corpus ${run.corpusDigest})`);
    for (const [cls, tally] of Object.entries(run.report.perClass)) {
      console.log(`  ${cls}: correct=${tally.correct} wrong=${tally.wrong} empty=${tally.empty} honest=${tally.honest} invalid=${tally.invalid} (${tally.total})`);
    }
    const totalInvalid = Object.values(run.invalidCounts ?? {}).reduce((a, b) => a + b, 0);
    console.log(`  totals: ${run.report.totals.correct}/${run.report.totals.total} correct, invalid=${totalInvalid}, brier=${run.metrics.totals.brier.toFixed(4)}`);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('Fatal:', error);
    process.exit(1);
  });
}
