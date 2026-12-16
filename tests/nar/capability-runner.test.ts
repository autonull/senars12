import { CAPABILITY_CORPUS } from '@senars/lm/system-one/capability-corpus';
import { EvalRegressionError } from '@senars/lm/system-one/eval-set';
import { FakeTrainingBackend, ModelRegistry } from '@senars/lm/system-one/training-seam';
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
    const byScenario = Object.fromEntries(
      CAPABILITY_CORPUS.map((s) => [
        s.id,
        s.probes.map((p) => ({
          text: [p.expectAny?.[0], ...(p.expectAll ?? [])].filter(Boolean).join(' ') || 'answer',
          toolCalls: p.expectToolCall ? [p.expectToolCall] : [],
        })),
      ])
    );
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
    const perfect = Object.fromEntries(
      CAPABILITY_CORPUS.map((s) => [
        s.id,
        s.probes.map((p) => ({
          text: [p.expectAny?.[0], ...(p.expectAll ?? [])].filter(Boolean).join(' ') || 'answer',
          toolCalls: p.expectToolCall ? [p.expectToolCall] : [],
        })),
      ])
    );
    const wrong = Object.fromEntries(
      CAPABILITY_CORPUS.map((s) => [s.id, s.probes.map(() => ({ text: 'zzzqqq' }))])
    );
    const backend = new FakeTrainingBackend();
    const registry = new ModelRegistry();
    const baseline = { brier: 0.1176, ece: 0.1176, count: 17 }; // S159/S162 live totals
    const specFor = (jobId: string, corpusDigest: string) => ({
      jobId,
      baseModel: 'embedded-default',
      method: 'sft' as const,
      datasetDigest: corpusDigest,
    });
    const good = scoreLiveOutputs(perfect);
    const goodSpec = specFor('cap-good', good.corpusDigest);
    const goodModel = registry.register(goodSpec, await backend.submit(goodSpec), good.metrics.totals);
    registry.promote(goodModel.id, baseline, 0.02);
    expect(registry.get(goodModel.id)?.status).toBe('approved');

    const bad = scoreLiveOutputs(wrong);
    const badSpec = specFor('cap-bad', bad.corpusDigest);
    const badModel = registry.register(badSpec, await backend.submit(badSpec), bad.metrics.totals);
    expect(() => registry.promote(badModel.id, baseline, 0.02)).toThrow(EvalRegressionError);
    expect(registry.get(badModel.id)?.status).toBe('candidate');
  });
});
