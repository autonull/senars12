import { describe, expect, it } from 'vitest';
import {
  createCognitionOps,
  createDelegationPlanner,
  createGovernanceMeter,
  createLearningQueue,
  ExceedanceLimitError,
  transformNalEvidence,
} from '../../../packages/agent/src/capabilities/exceedance';

describe('P7 exceedance substrate', () => {
  it('captures feedback and proposes audited improvements within bounds', () => {
    let clock = 100;
    let seq = 0;
    const queue = createLearningQueue({
      maxProposals: 2,
      minConfidence: 0.5,
      now: () => (clock += 1),
      id: () => `fb-${++seq}`,
    });
    expect(queue.recordFeedback({ rating: 'up', note: 'clear' }).proposal).toBeUndefined();
    const first = queue.recordFeedback({ rating: 'down', note: 'timeout is too short' });
    expect(first.proposal).toMatchObject({
      kind: 'config',
      status: 'proposed',
      title: 'Improve config from feedback',
      evidence: ['fb-2'],
    });
    expect(queue.decide(first.proposal!.id, 'apply')?.status).toBe('applied');
    expect(queue.decide(first.proposal!.id, 'reject')?.status).toBe('applied');
    expect(queue.stats()).toEqual({ feedback: 2, proposed: 0, applied: 1, rejected: 0 });
    queue.recordFeedback({ rating: 'down', note: 'tool fails' });
    queue.recordFeedback({ rating: 'down', note: 'prompt vague' });
    expect(queue.proposals().length).toBe(2);
  });

  it('bounds delegated roles, depth and child count', () => {
    const planner = createDelegationPlanner({ maxChildren: 2, maxDepth: 2, maxStepsPerChild: 3 });
    const plan = planner.plan({ parentId: 'p1', role: 'critic', task: 'review evidence', depth: 1, childCount: 1 });
    expect(plan).toMatchObject({
      parentId: 'p1', role: 'critic', task: 'review evidence', depth: 1, maxSteps: 3,
      instruction: '[CRITIC DELEGATION] review evidence',
    });
    expect(() => planner.plan({ parentId: 'p1', role: 'other', task: 'x' })).toThrow(ExceedanceLimitError);
    expect(() => planner.plan({ parentId: 'p1', role: 'critic', task: '' })).toThrow(ExceedanceLimitError);
    expect(() => planner.plan({ parentId: 'p1', role: 'critic', task: 'x', depth: 2 })).toThrow(ExceedanceLimitError);
    expect(() => planner.plan({ parentId: 'p1', role: 'critic', task: 'x', childCount: 2 })).toThrow(ExceedanceLimitError);
  });

  it('evaluates bounded MeTTa and deterministic NAL evidence transformations', async () => {
    const disabled = createCognitionOps({ mettaTool: false, nalTransformation: false });
    await expect(disabled.evalMetta('(+ 2 3)')).rejects.toThrow(ExceedanceLimitError);
    expect(() => disabled.transformNal(['<a --> b>'])).toThrow(ExceedanceLimitError);

    const ops = createCognitionOps({
      mettaTool: true,
      nalTransformation: true,
      maxChars: 60,
      evaluateMetta: async (q) => (q === '(+ 2 3)' ? '5' : (() => { throw new Error('bad query'); })()),
    });
    expect(await ops.evalMetta('(+ 2 3)')).toEqual({ query: '(+ 2 3)', result: '5' });
    expect(await ops.evalMetta('bad')).toEqual({ query: 'bad', error: 'bad query' });
    await expect(ops.evalMetta('x'.repeat(61))).rejects.toThrow(ExceedanceLimitError);
    expect(ops.transformNal(['<bird --> animal> (0.9, 0.8)', '<animal --> living> (0.8, 0.9)'])).toEqual({
      rule: 'deduce',
      derived: '<bird-->living>',
      truth: { f: 0.72, c: 0.72 },
      evidence: ['<bird --> animal> (0.9, 0.8)', '<animal --> living> (0.8, 0.9)'],
    });
    expect(transformNalEvidence(['<bird --> animal> (0.9, 0.8)', '<bird --> animal> (0.7, 0.6)'], 'revise').derived)
      .toBe('<bird-->animal>');
    expect(() => ops.transformNal(['<not-narsese>'])).toThrow(ExceedanceLimitError);
  });

  it('records non-fatal budget decisions on pressure transitions', () => {
    let clock = 0;
    const meter = createGovernanceMeter({ maxStepsPerRun: 10, maxTokensPerRun: 100, now: () => ++clock });
    expect(meter.record('run-1', { steps: 4, tokens: 40 }).decision).toBeUndefined();
    expect(meter.record('run-1', { steps: 4, tokens: 40 }).decision?.kind).toBe('budget.warn');
    expect(meter.record('run-1', { steps: 4, tokens: 40 }).decision?.kind).toBe('budget.deny');
    expect(meter.record('run-1', { steps: 1 }).decision).toBeUndefined();
    expect(meter.snapshot('run-1')).toMatchObject({ usedSteps: 13, usedTokens: 120, pressure: 1 });
    expect(meter.decisions().map((d) => d.kind)).toEqual(['budget.warn', 'budget.deny']);
  });
});
