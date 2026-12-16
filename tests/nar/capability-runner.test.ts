import { CAPABILITY_CORPUS } from '@senars/lm/system-one/capability-corpus';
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
});
