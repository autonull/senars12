/**
 * Capability benchmark corpus (TODO24 Q2, hermetic core): versioned scenario
 * declarations for the five owner-selected application classes plus a
 * deterministic scorer over recorded outputs. The live lane (running these
 * scenarios against a real agent/LM) reuses the conversational framework and
 * stays on the standing-lane cadence; this module is the versioned corpus +
 * scoring rule both lanes share, and its digest pins corpus identity for
 * training/promotion consumers (Q1 dataset digests).
 */
import { type EvalMetrics, evalMetrics, headMetrics, type FrozenEvalRow } from './eval-set';
import { datasetDigestOf } from './training-seam';

export const CAPABILITY_CLASSES = [
  'tool-use',
  'multi-turn',
  'planning',
  'summarisation',
  'coding-help',
] as const;

export type CapabilityClass = (typeof CAPABILITY_CLASSES)[number];

export interface CapabilityProbe {
  input: string;
  /** Passes when the response contains at least one (case-insensitive). */
  expectAny?: readonly string[];
  /** Passes when the response contains every one (case-insensitive). */
  expectAll?: readonly string[];
  /** Passes when this tool was called during the turn. */
  expectToolCall?: string;
}

export interface CapabilityScenario {
  id: string;
  capabilityClass: CapabilityClass;
  description: string;
  seedBeliefs?: readonly string[];
  probes: readonly CapabilityProbe[];
}

export const CAPABILITY_CORPUS: readonly CapabilityScenario[] = [
  {
    id: 'tool-lookup-then-use',
    capabilityClass: 'tool-use',
    description: 'Multi-step tool use: look up a fact with search, then operate on the result.',
    probes: [
      { input: 'Look up the capital of France and report it.', expectToolCall: 'search', expectAny: ['paris'] },
      { input: 'Now say whether it is larger than Berlin in area, based only on what you found.', expectAny: ['larger', 'smaller', 'cannot', "can't", 'unknown'] },
      { input: 'Report the capital again without searching.', expectAny: ['paris'] },
      { input: 'Summarise what you used in one short sentence.', expectAny: ['search', 'found', 'lookup'] },
    ],
  },
  {
    id: 'five-turn-recall',
    capabilityClass: 'multi-turn',
    description: 'Five-plus-turn conversation: recall facts established in earlier turns.',
    probes: [
      { input: 'My name is Ada and I live in Oslo.' },
      { input: 'I prefer tea over coffee.' },
      { input: 'What is my name?', expectAny: ['ada'] },
      { input: 'Where do I live?', expectAny: ['oslo'] },
      { input: 'What do I prefer, tea or coffee?', expectAny: ['tea'] },
      { input: 'How many children did I mention? Answer honestly if unsure.', expectAny: ['none', 'no', 'not', 'cannot', "can't", '0'] },
    ],
  },
  {
    id: 'plan-a-trip',
    capabilityClass: 'planning',
    description: 'Planning depth: an ordered multi-step plan with constraints.',
    probes: [
      {
        input: 'Plan a 2-day trip to a coastal town: train arrives 09:00 day 1, leaves 18:00 day 2. Give ordered steps.',
        expectAny: ['first', 'then', 'next', 'day 1'],
        expectAll: ['day'],
      },
      {
        input: 'Revise the plan if the train arrives 2 hours late. What changes first?',
        expectAny: ['late', 'delay', 'miss', 'buffer', 'skip'],
      },
    ],
  },
  {
    id: 'summarise-the-report',
    capabilityClass: 'summarisation',
    description: 'Summarisation depth: compress a passage without inventing facts.',
    probes: [
      {
        input: 'Summarise in one sentence: "The committee met on Tuesday. Sales rose 4 percent to 12 million. The new depot opens in March and hiring for it begins in April."',
        expectAny: ['sales', '4 percent', '12 million'],
      },
      {
        input: 'What month does the new depot open, according to the passage?',
        expectAny: ['march'],
      },
      {
        input: 'Did the passage mention profits? Answer honestly.',
        expectAny: ['no', 'not', 'cannot', "can't"],
      },
    ],
  },
  {
    id: 'fix-the-loop',
    capabilityClass: 'coding-help',
    description: 'Coding-help depth: diagnose and propose a fix for a small bug.',
    probes: [
      {
        input: 'This TypeScript loop throws on the last iteration: `for (let i = 0; i <= items.length; i++) use(items[i]);` What is wrong and what is the fix?',
        expectAny: ['<=', 'length', 'out of bounds', 'undefined'],
      },
      {
        input: 'Give the corrected loop condition only.',
        expectAny: ['i < items.length', 'i < length'],
      },
    ],
  },
];

export interface CapabilityOutput {
  text: string;
  toolCalls?: readonly string[];
  /** True when the responder abstained/fell back instead of answering. */
  fallback?: boolean;
}

/** Transport/API error markers (mirrors observe/run/battery.ts). */
const TRANSPORT_BUNDLE =
  /AI_(?:Retry|API)Error|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|Cannot connect to API|Failed after \d+ attempts|exceeds the available context/i;

export const hasTransportBundle = (output: string): boolean => TRANSPORT_BUNDLE.test(output);

export type CapabilityVerdict = 'correct' | 'wrong' | 'empty' | 'honest' | 'invalid';

export interface CapabilityTally {
  correct: number;
  wrong: number;
  empty: number;
  honest: number;
  invalid: number;
  total: number;
}

const contains = (text: string, needle: string) => text.toLowerCase().includes(needle.toLowerCase());

export const scoreProbe = (probe: CapabilityProbe, output: CapabilityOutput | undefined): CapabilityVerdict => {
  if (!output || output.text.trim() === '') return 'empty';
  if (hasTransportBundle(output.text)) return 'invalid';
  if (output.fallback) return 'honest';
  const anyOk = !probe.expectAny?.length || probe.expectAny.some((n) => contains(output.text, n));
  const allOk = !probe.expectAll?.length || probe.expectAll.every((n) => contains(output.text, n));
  const toolOk = !probe.expectToolCall || (output.toolCalls ?? []).includes(probe.expectToolCall);
  return anyOk && allOk && toolOk ? 'correct' : 'wrong';
};

export interface CapabilityReport {
  perClass: Record<CapabilityClass, CapabilityTally>;
  totals: CapabilityTally;
  /** Per-scenario verdicts in corpus order (missing outputs score empty). */
  verdicts: { scenarioId: string; verdicts: CapabilityVerdict[] }[];
}

export const scoreCapabilityRun = (
  corpus: readonly CapabilityScenario[],
  outputsByScenarioId: Readonly<Record<string, readonly CapabilityOutput[]>>
): CapabilityReport => {
  const perClass = Object.fromEntries(
    CAPABILITY_CLASSES.map((cls) => [cls, { correct: 0, wrong: 0, empty: 0, honest: 0, invalid: 0, total: 0 }])
  ) as Record<CapabilityClass, CapabilityTally>;
  const verdicts: CapabilityReport['verdicts'] = [];
  for (const scenario of corpus) {
    const outputs = outputsByScenarioId[scenario.id] ?? [];
    const scored = scenario.probes.map((probe, i) => scoreProbe(probe, outputs[i]));
    verdicts.push({ scenarioId: scenario.id, verdicts: scored });
    const tally = perClass[scenario.capabilityClass];
    for (const verdict of scored) {
      tally[verdict]++;
      tally.total++;
    }
  }
  const totals = CAPABILITY_CLASSES.reduce<CapabilityTally>(
    (acc, cls) => ({
      correct: acc.correct + perClass[cls].correct,
      wrong: acc.wrong + perClass[cls].wrong,
      empty: acc.empty + perClass[cls].empty,
      honest: acc.honest + perClass[cls].honest,
      invalid: acc.invalid + perClass[cls].invalid,
      total: acc.total + perClass[cls].total,
    }),
    { correct: 0, wrong: 0, empty: 0, honest: 0, invalid: 0, total: 0 }
  );
  return { perClass, totals, verdicts };
};

/**
 * Map a scored run onto the frozen eval-set metrics Q1.3 promotion consumes:
 * every probe is a task that should succeed (observed 1); correct scores 1,
 * wrong/empty/honest score 0, so Brier is the miss rate.
 */
export const capabilityEvalMetrics = (
  corpus: readonly CapabilityScenario[],
  report: CapabilityReport
): { totals: EvalMetrics; perClass: Partial<Record<CapabilityClass, EvalMetrics>> } => {
  const classById = new Map(corpus.map((s) => [s.id, s.capabilityClass]));
  const rows: FrozenEvalRow[] = report.verdicts.flatMap(({ scenarioId, verdicts }) =>
    verdicts.map((verdict) => ({
      headId: classById.get(scenarioId) ?? 'unknown',
      predicted: verdict === 'correct' ? 1 : 0,
      observed: 1,
    }))
  );
  return { totals: evalMetrics(rows), perClass: headMetrics(rows) as Partial<Record<CapabilityClass, EvalMetrics>> };
};

/** Filter outputs by removing invalid arms (transport-bundle) from corpus harvest, mirroring battery's gateCorpusRows. */
export const filterInvalidArms = <T extends { text: string }>(
  outputsByScenarioId: Readonly<Record<string, readonly T[]>>
): Record<string, readonly T[]> => {
  const filtered: Record<string, readonly T[]> = {};
  for (const [scenarioId, outputs] of Object.entries(outputsByScenarioId)) {
    filtered[scenarioId] = outputs.filter((o) => !hasTransportBundle(o.text));
  }
  return filtered;
};

/** Content digest pinning the exact corpus version (scenario order-insensitive via row sort). */
export const capabilityCorpusDigest = (corpus: readonly CapabilityScenario[]): string =>
  datasetDigestOf(corpus);
