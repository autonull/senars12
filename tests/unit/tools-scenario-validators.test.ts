/**
 * TODO17 §1.1 — the one validator registry judges in-process and spawned
 * surfaces. Regression: validator names diverged from criteria keys
 * (contradiction_detected vs contradiction_detected_within, latency_p95 vs
 * response_latency_p95, specific_belief vs specific_belief_derived), so three
 * criteria were silently skipped by every dispatch path.
 */
import { evaluateScenario, scenarioPassed, type ScenarioResult, type ScenarioSpec } from '@senars/tools/adapters';
import { describe, expect, it } from 'vitest';

const result = (over: Partial<ScenarioResult> = {}): ScenarioResult => ({
  success: true,
  scenario_name: 't',
  steps_executed: 500,
  duration_ms: 500,
  criteria_results: {},
  cognitive_events: 0,
  contradictions_detected: 0,
  derived_beliefs: [],
  ...over,
});

const spec = (criteria: ScenarioSpec['success_criteria']): ScenarioSpec =>
  ({
    name: 't',
    description: '',
    duration_steps: 500,
    inject: [],
    success_criteria: criteria,
    metadata: { seed: '', generated_at: '', profile: 'contradictory_sensors' },
  }) as ScenarioSpec;

describe('evaluateScenario dispatch (criteriaKey-addressed)', () => {
  it('evaluates the three previously-skipped criteria', () => {
    const out = evaluateScenario(
      result({
        contradictions_detected: 1,
        firstContradictionStep: 5,
        derived_beliefs: ['(a-->b)'],
        duration_ms: 500,
      }),
      spec({
        contradiction_detected_within: 10,
        response_latency_p95: 100,
        specific_belief_derived: '(a-->b)',
        min_derivations: 1,
      })
    );
    expect(out).toEqual({
      contradiction_detected_within: true,
      response_latency_p95: true,
      specific_belief_derived: true,
      min_derivations: true,
    });
    expect(scenarioPassed(out)).toBe(true);
  });

  it('judges contradiction by first-contradiction step, not total steps', () => {
    const late = evaluateScenario(
      result({ contradictions_detected: 2, firstContradictionStep: 50 }),
      spec({ contradiction_detected_within: 10 })
    );
    expect(late.contradiction_detected_within).toBe(false);
  });

  it('skips validators whose criterion is undeclared', () => {
    expect(evaluateScenario(result(), spec({ no_crash: true }))).toEqual({ no_crash: true });
  });
});

describe('spawned-surface validators', () => {
  it('clean_exit reads exitCode', () => {
    expect(evaluateScenario(result({ exitCode: 0 }), spec({ clean_exit: true })).clean_exit).toBe(true);
    expect(evaluateScenario(result({ exitCode: 1 }), spec({ clean_exit: true })).clean_exit).toBe(false);
  });

  it('output_contains requires every needle', () => {
    const out = evaluateScenario(result({ output: 'hello remedy world' }), spec({ output_contains: ['remedy', 'absent'] }));
    expect(out.output_contains).toBe(false);
  });

  it('output_not_contains forbids handler-error strings', () => {
    const clean = evaluateScenario(result({ output: 'all good' }), spec({ output_not_contains: ['Message handler error'] }));
    expect(clean.output_not_contains).toBe(true);
    const dirty = evaluateScenario(result({ output: 'Message handler error: boom' }), spec({ output_not_contains: ['Message handler error'] }));
    expect(dirty.output_not_contains).toBe(false);
  });

  it('response_answers is case-insensitive keyword grounding', () => {
    const out = evaluateScenario(result({ output: 'Two plus two is 4.' }), spec({ response_answers: ['4'] }));
    expect(out.response_answers).toBe(true);
  });

  it('response_answers accepts any one grounded phrasing (model variance)', () => {
    const accepted = ['two plus two equals four', '2 + 2 = 4'];
    expect(
      evaluateScenario(result({ output: 'The answer is two plus two equals four.' }), spec({ response_answers: accepted }))
        .response_answers
    ).toBe(true);
    expect(
      evaluateScenario(result({ output: 'I cannot answer that question.' }), spec({ response_answers: accepted }))
        .response_answers
    ).toBe(false);
  });

  it('http_status matches the declared status', () => {
    expect(evaluateScenario(result({ httpStatus: 200 }), spec({ http_status: 200 })).http_status).toBe(true);
    expect(evaluateScenario(result({ httpStatus: 404 }), spec({ http_status: 200 })).http_status).toBe(false);
  });

  it('duration_ms_max enforces the measured wall budget (TODO17 §1.7)', () => {
    expect(evaluateScenario(result({ duration_ms: 4500 }), spec({ duration_ms_max: 60000 })).duration_ms_max).toBe(true);
    expect(evaluateScenario(result({ duration_ms: 90000 }), spec({ duration_ms_max: 60000 })).duration_ms_max).toBe(false);
    expect(evaluateScenario(result({ duration_ms: 60000 }), spec({ duration_ms_max: 60000 })).duration_ms_max).toBe(true);
  });
});
