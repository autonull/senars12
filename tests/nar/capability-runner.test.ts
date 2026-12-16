import { CAPABILITY_CORPUS } from '@senars/lm/system-one/capability-corpus';
import { EvalRegressionError } from '@senars/lm/system-one/eval-set';
import {
  buildDpoRows,
  datasetDigestOf,
  episodeFromPreference,
  exportEpisodes,
  FakeTrainingBackend,
  ModelRegistry,
  splitEpisodes,
  type PreferenceLike,
} from '@senars/lm/system-one/training-seam';
import type { ProbeResult } from '../conversational/framework';
import {
  capabilityScenarioToScenario,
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

  it('promotes a corpus-trained candidate through the registry gate, rejects a regressor', async () => {
    const backend = new FakeTrainingBackend();
    const registry = new ModelRegistry();
    const baseline = LIVE_BASELINE;
    const specFor = (jobId: string, corpusDigest: string) => ({
      jobId,
      baseModel: 'embedded-default',
      method: 'sft' as const,
      datasetDigest: corpusDigest,
    });
    const good = scoreLiveOutputs(perfectOutputs());
    const goodSpec = specFor('cap-good', good.corpusDigest);
    const goodModel = registry.register(goodSpec, await backend.submit(goodSpec), good.metrics.totals);
    registry.promote(goodModel.id, baseline, 0.02);
    expect(registry.get(goodModel.id)?.status).toBe('approved');

    const bad = scoreLiveOutputs(wrongOutputs());
    const badSpec = specFor('cap-bad', bad.corpusDigest);
    const badModel = registry.register(badSpec, await backend.submit(badSpec), bad.metrics.totals);
    expect(() => registry.promote(badModel.id, baseline, 0.02)).toThrow(EvalRegressionError);
    expect(registry.get(badModel.id)?.status).toBe('candidate');
  });

  it('promotes a preference-trained (DPO) candidate gated by capability metrics, rejects a regressor, rolls back', async () => {
    const backend = new FakeTrainingBackend();
    const registry = new ModelRegistry();
    const goodMetrics = scoreLiveOutputs(perfectOutputs()).metrics.totals;
    const badMetrics = scoreLiveOutputs(wrongOutputs()).metrics.totals;
    const dpoSpec = (jobId: string, digest: string) => ({
      jobId,
      baseModel: 'embedded-default',
      method: 'dpo' as const,
      datasetDigest: digest,
    });
    const registerDpo = async (jobId: string, choice: PreferenceLike['preference'], metrics: typeof goodMetrics) => {
      const { exported, rows, skipped, digest } = preferenceDatasetDigest(choice, jobId);
      expect(exported.rejected).toBe(1); // unknown-consent preference never reaches the dataset
      expect(rows).toHaveLength(1);
      expect(skipped).toBe(1); // SKIP yields no pair
      const spec = dpoSpec(jobId, digest);
      return registry.register(spec, await backend.submit(spec), metrics);
    };

    const first = await registerDpo('dpo-good-1', 'A', goodMetrics);
    expect(first.datasetDigest).not.toBe(scoreLiveOutputs(perfectOutputs()).corpusDigest);
    registry.promote(first.id, LIVE_BASELINE, 0.02);
    expect(registry.get(first.id)?.status).toBe('approved');

    const regressor = await registerDpo('dpo-bad', 'B', badMetrics);
    expect(regressor.datasetDigest).not.toBe(first.datasetDigest);
    expect(() => registry.promote(regressor.id, LIVE_BASELINE, 0.02)).toThrow(EvalRegressionError);
    expect(registry.get(regressor.id)?.status).toBe('candidate');
    expect(registry.get(first.id)?.status).toBe('approved');

    const second = await registerDpo('dpo-good-2', 'B', goodMetrics);
    registry.promote(second.id, LIVE_BASELINE, 0.02);
    expect(registry.get(first.id)?.status).toBe('superseded');
    registry.rollback(second.id);
    expect(registry.get(second.id)?.status).toBe('rolled-back');
    expect(registry.get(first.id)?.status).toBe('approved');
  });
});
