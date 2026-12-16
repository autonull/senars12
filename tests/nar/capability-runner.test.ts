import { CAPABILITY_CLASSES, CAPABILITY_CORPUS, type CapabilityTally } from '@senars/lm/system-one/capability-corpus';
import { EvalRegressionError } from '@senars/lm/system-one/eval-set';
import {
  buildDpoRows,
  datasetDigestOf,
  episodeFromPreference,
  exportEpisodes,
  ModelRegistry,
  splitEpisodes,
  StubTrainingBackend,
  TfRewardBackend,
  type PreferenceLike,
  type RewardRow,
} from '@senars/lm/system-one/training-seam';
import type { ProbeResult } from '../conversational/framework';
import {
  capabilityScenarioToScenario,
  capabilityTrend,
  formatCapabilityTrend,
  probeResultToOutput,
  scoreLiveOutputs,
  toRecordPayload,
} from '../conversational/capability';
import { describe, expect, it } from 'vitest';

const result = (over: Partial<ProbeResult> = {}): ProbeResult => ({
  input: 'q',
  response: 'Paris is the capital.',
  narseseParsed: true,
  nlTranslated: false,
  toolCalls: [{ name: 'search', args: {} }],
  beliefsBefore: 0,
  beliefsAfter: 1,
  beliefTermsAfter: [],
  derivations: 0,
  durationMs: 1,
  lmCalls: 1,
  errors: [],
  ruleFired: [],
  events: [],
  driveDeltas: {},
  rlfpPreferencesDelta: 0,
  rlfpPolicyChanged: false,
  ...over,
});

const LIVE_BASELINE = { brier: 0.1176, ece: 0.1176, count: 17 }; // S159/S162 live totals

const REWARD_ROWS: RewardRow[] = [
  { id: 'r0', features: [0, 0], label: 0 },
  { id: 'r1', features: [0, 1], label: 0 },
  { id: 'r2', features: [1, 0], label: 0 },
  { id: 'r3', features: [1, 1], label: 1 },
  { id: 'r4', features: [2, 1], label: 1 },
  { id: 'r5', features: [1, 2], label: 1 },
];

const rewardSpecFor = (jobId: string) => ({
  jobId,
  baseModel: 'embedded-default',
  method: 'reward' as const,
  datasetDigest: datasetDigestOf(REWARD_ROWS),
  epochs: 50,
  learningRate: 0.1,
});

const perfectOutputs = () =>
  Object.fromEntries(
    CAPABILITY_CORPUS.map((s) => [
      s.id,
      s.probes.map((p) => ({
        text: [p.expectAny?.[0], ...(p.expectAll ?? [])].filter(Boolean).join(' ') || 'answer',
        toolCalls: p.expectToolCall ? [p.expectToolCall] : [],
      })),
    ])
  );

const wrongOutputs = () =>
  Object.fromEntries(CAPABILITY_CORPUS.map((s) => [s.id, s.probes.map(() => ({ text: 'zzzqqq' }))]));

const preference = (choice: PreferenceLike['preference'], timestamp: number, content: string): PreferenceLike => ({
  trajectoryA: [{ timestamp, type: 'lm_response', data: { content } }],
  trajectoryB: [{ timestamp: timestamp + 1, type: 'lm_response', data: { content: 'other' } }],
  preference: choice,
  timestamp,
});

/** RLFP preferences (consented + SKIP + unknown-consent) → preference-dataset digest. */
const preferenceDatasetDigest = (choice: PreferenceLike['preference'], seed: string) => {
  const exported = exportEpisodes([
    episodeFromPreference(preference(choice, 1000, seed), 'explicit'),
    episodeFromPreference(preference('SKIP', 2000, seed), 'explicit'),
    episodeFromPreference(preference(choice, 3000, seed), 'unknown'),
  ]);
  const { train } = splitEpisodes(exported.episodes, { evalPercent: 0 });
  const { rows, skipped } = buildDpoRows(train);
  return { exported, rows, skipped, digest: datasetDigestOf(rows) };
};

describe('capability live-lane mapping', () => {
  it('maps every corpus scenario to a framework scenario preserving probe inputs', () => {
    for (const scenario of CAPABILITY_CORPUS) {
      const mapped = capabilityScenarioToScenario(scenario);
      expect(mapped.name).toBe(scenario.id);
      expect(mapped.probes.map((p) => p.input)).toEqual(scenario.probes.map((p) => p.input));
    }
  });

  it('maps probe results to scorer outputs (tools, honest-on-error)', () => {
    expect(probeResultToOutput(result())).toEqual({
      text: 'Paris is the capital.',
      toolCalls: ['search'],
      fallback: false,
    });
    expect(probeResultToOutput(result({ errors: ['boom'] })).fallback).toBe(true);
    expect(probeResultToOutput(result({ response: '' })).text).toBe('');
  });

  it('scores fabricated live outputs end-to-end through corpus + metrics', () => {
    const byScenario = perfectOutputs();
    const { report, metrics, corpusDigest } = scoreLiveOutputs(byScenario);
    expect(corpusDigest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(report.totals.correct).toBe(report.totals.total);
    expect(metrics.totals.brier).toBe(0);
    const payload = toRecordPayload({
      provider: 'mock:default',
      ...scoreLiveOutputs(byScenario),
      outputs: byScenario,
    });
    expect(payload.outputs['five-turn-recall']).toEqual(byScenario['five-turn-recall']);
    expect(payload.totals.correct).toBe(payload.totals.total);
    expect(JSON.stringify(payload)).toContain('62db64f6');
    const subset = scoreLiveOutputs(byScenario, CAPABILITY_CORPUS.filter((s) => s.id === 'five-turn-recall'));
    expect(subset.report.totals.total).toBe(6);
    expect(subset.corpusDigest).toBe(corpusDigest);
  });

  it('promotes a TF reward-trained candidate gated by capability metrics, rejects a regressor', async () => {
    const backend = new TfRewardBackend(REWARD_ROWS);
    const registry = new ModelRegistry();
    const good = scoreLiveOutputs(perfectOutputs());
    const goodSpec = rewardSpecFor('cap-good');
    const goodModel = registry.register(goodSpec, await backend.submit(goodSpec), good.metrics.totals);
    registry.promote(goodModel.id, LIVE_BASELINE, 0.02);
    expect(registry.get(goodModel.id)?.status).toBe('approved');

    const bad = scoreLiveOutputs(wrongOutputs());
    const badSpec = rewardSpecFor('cap-bad');
    const badModel = registry.register(badSpec, await backend.submit(badSpec), bad.metrics.totals);
    expect(() => registry.promote(badModel.id, LIVE_BASELINE, 0.02)).toThrow(EvalRegressionError);
    expect(registry.get(badModel.id)?.status).toBe('candidate');
  });

  it('preference DPO rows stay dataset-side (generative TODO stub); reward candidate promotes, rejects, rolls back', async () => {
    const backend = new TfRewardBackend(REWARD_ROWS);
    const registry = new ModelRegistry();
    const goodMetrics = scoreLiveOutputs(perfectOutputs()).metrics.totals;
    const badMetrics = scoreLiveOutputs(wrongOutputs()).metrics.totals;

    const { exported, rows, skipped, digest } = preferenceDatasetDigest('A', 'dpo-good-1');
    expect(exported.rejected).toBe(1); // unknown-consent preference never reaches the dataset
    expect(rows).toHaveLength(1);
    expect(skipped).toBe(1); // SKIP yields no pair
    expect(digest).not.toBe(scoreLiveOutputs(perfectOutputs()).corpusDigest);
    await expect(
      new StubTrainingBackend().submit({ jobId: 'dpo-good-1', baseModel: 'embedded-default', method: 'dpo', datasetDigest: digest })
    ).rejects.toThrow(/TODO/);

    const registerReward = async (jobId: string, metrics: typeof goodMetrics) => {
      const spec = rewardSpecFor(jobId);
      return registry.register(spec, await backend.submit(spec), metrics);
    };
    const first = await registerReward('reward-good-1', goodMetrics);
    registry.promote(first.id, LIVE_BASELINE, 0.02);
    expect(registry.get(first.id)?.status).toBe('approved');

    const regressor = await registerReward('reward-bad', badMetrics);
    expect(() => registry.promote(regressor.id, LIVE_BASELINE, 0.02)).toThrow(EvalRegressionError);
    expect(registry.get(regressor.id)?.status).toBe('candidate');
    expect(registry.get(first.id)?.status).toBe('approved');

    const second = await registerReward('reward-good-2', goodMetrics);
    registry.promote(second.id, LIVE_BASELINE, 0.02);
    expect(registry.get(first.id)?.status).toBe('superseded');
    registry.rollback(second.id);
    expect(registry.get(second.id)?.status).toBe('rolled-back');
    expect(registry.get(first.id)?.status).toBe('approved');
  });

  it('reads recorded runs as a sorted multi-run trend with baseline/previous deltas, skipping malformed records', () => {
    const tally = (correct: number, wrong: number): CapabilityTally => ({
      correct,
      wrong,
      empty: 0,
      honest: 0,
      invalid: 0,
      total: correct + wrong,
    });
    const zero = tally(0, 0);
    const rec = (
      recordedAt: string,
      totals: CapabilityTally,
      perClass: Partial<Record<string, CapabilityTally>>
    ) => ({
      recordedAt,
      provider: 'llamacpp-embedded:default',
      corpusDigest: 'sha256:62db64f6a7c45b9c3599a77b8a15c47e1b341dfcbe883c91efd47bbfa0d94aeb',
      totals,
      perClass: Object.fromEntries(CAPABILITY_CLASSES.map((c) => [c, perClass[c] ?? zero])),
      metrics: { brier: totals.total ? 1 - totals.correct / totals.total : 0, ece: 0, count: totals.total },
      verdicts: [],
      outputs: {},
    });
    const s159 = rec('2026-12-16T00:00:00.000Z', tally(15, 2), { 'tool-use': tally(4, 0), summarisation: tally(1, 2) });
    const s162 = rec('2026-12-16T01:00:00.000Z', tally(15, 2), { 'tool-use': tally(2, 2), summarisation: tally(3, 0) });
    const s164 = rec('2026-12-16T02:00:00.000Z', tally(16, 1), { 'tool-use': tally(4, 0), summarisation: tally(2, 1) });

    const trend = capabilityTrend([s164, null, s159, { nope: 1 }, s162]);
    expect(trend.skipped).toBe(2);
    expect(trend.runs.map((r) => r.recordedAt)).toEqual([s159.recordedAt, s162.recordedAt, s164.recordedAt]);
    expect(trend.runs[0]?.deltaVsBaseline.correct).toBe(0);
    expect(trend.runs[1]?.totals.correct).toBe(15);
    expect(trend.runs[1]?.perClass['tool-use']?.correct).toBe(2);
    expect(trend.runs[1]?.deltaVsBaseline.correct).toBe(0);
    expect(trend.runs[2]?.deltaVsBaseline.correct).toBe(1);
    expect(trend.runs[2]?.deltaVsPrevious.correct).toBe(1);
    expect(trend.runs[2]?.brier).toBeCloseTo(1 / 17);

    expect(capabilityTrend([])).toEqual({ runs: [], skipped: 0 });
    expect(capabilityTrend([s159]).runs[0]?.deltaVsPrevious).toMatchObject({ correct: 0, wrong: 0 });
    expect(formatCapabilityTrend(trend)).toContain('16/17');
    expect(formatCapabilityTrend(trend)).toContain('+1');
    expect(formatCapabilityTrend(capabilityTrend([]))).toContain('no valid recorded runs');
  });
});
