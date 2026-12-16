/**
 * Capability benchmark live lane (TODO24 Q2): runs the versioned
 * `CAPABILITY_CORPUS` through the conversational harness and scores the
 * recorded outputs with the hermetic scorer. With no LM_PROVIDER configured
 * the scripted mock provider runs — that is a wiring smoke, not capability
 * evidence; live evidence requires a real provider (llama-server/cloud).
 */
import {
  CAPABILITY_CORPUS,
  capabilityCorpusDigest,
  capabilityEvalMetrics,
  scoreCapabilityRun,
  type CapabilityOutput,
  type CapabilityScenario,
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

export const runCapabilityCorpus = async (options: { scenarioId?: string } = {}) => {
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
  return { provider: describeProvider(), ...scoreLiveOutputs(byScenario, scenarios) };
};

const main = async (): Promise<void> => {
  const flags = parseFlags();
  const scenarioId = flags.str('--scenario');
  const run = await runCapabilityCorpus({ scenarioId });
  const payload = {
    provider: run.provider,
    corpusDigest: run.corpusDigest,
    perClass: run.report.perClass,
    totals: run.report.totals,
    metrics: run.metrics.totals,
  };
  if (flags.has('--json')) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`capability bench (${run.provider}, corpus ${run.corpusDigest})`);
    for (const [cls, tally] of Object.entries(run.report.perClass)) {
      console.log(`  ${cls}: correct=${tally.correct} wrong=${tally.wrong} empty=${tally.empty} honest=${tally.honest} (${tally.total})`);
    }
    console.log(`  totals: ${run.report.totals.correct}/${run.report.totals.total} correct, brier=${run.metrics.totals.brier.toFixed(4)}`);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('Fatal:', error);
    process.exit(1);
  });
}
