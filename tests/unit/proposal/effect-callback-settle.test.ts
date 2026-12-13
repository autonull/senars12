/**
 * Committed-effect outcome reporting settles (S80 audit, Batch 45 class).
 * `performCommittedEffects` drains outcomes on the producer's serial queue
 * and floats the run (`void this.flushes.run(...)`): a throwing
 * `onEffectOutcome` standing-wiring callback rejected that run, the lane
 * tail swallowed it silently, and every later outcome's report was
 * suppressed — settled rejections must never vanish silently. The callback
 * is now guarded per outcome (logged, loop continues) and the floated
 * drain catches at the seam; direct `reclaimEffects()` calls still
 * propagate. Executor failures already land as dead-letter outcomes, so
 * the observer is the only float left on this path.
 */
import { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import { StreamReasoner } from '@senars/stream/reasoner';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import { PROPOSAL_SCHEMA_VERSION, type RuleProposal } from '@senars/schemas/proposal';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const ruleProposal = (id: string, egress: string[]): RuleProposal => ({
  proposalId: id,
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'rule',
  references: [],
  payload: {
    ruleId: 'test:effectful',
    name: 'an effectful reaction',
    pattern: { left: { op: 'inheritance' }, right: { op: 'inheritance' } },
    truthFn: 'deduction',
    priority: 0.5,
    body: 'nal:deduction',
  },
  effects: { writes: ['rule-table'], egress },
});

const makeProducer = (
  onEffectOutcome: ConstructorParameters<typeof LMProposalProducer>[2]['onEffectOutcome']
) =>
  new LMProposalProducer(
    new StreamReasoner({ gates: createGateRegistry() }),
    {} as never,
    {
      admitRule: { admit: () => {} },
      effectHandlers: {
        'engine.z3': async (effect) => ({ effectId: effect.id, ok: true }),
      },
      onEffectOutcome,
    }
  );

describe('producer effect outcome reporting (hermetic)', () => {
  it('a throwing outcome callback does not crash the host or strand the drain', async () => {
    let reports = 0;
    const producer = makeProducer(() => {
      reports++;
      throw new Error('outcome wiring boom');
    });
    producer.submitRule(ruleProposal('rp-boom', ['engine.z3']));
    producer.takeDerived();
    await producer.whenSettled();
    await sleep(50); // the floated drain settles here; pre-fix its rejection is unhandled

    expect(reports).toBe(1);
    expect(producer.effectRecords()[0]?.state).toBe('done');
  });

  it('one throwing callback does not suppress later outcome reports', async () => {
    const reported: string[] = [];
    const producer = makeProducer((outcome) => {
      reported.push(outcome.effectId);
      if (outcome.effectId.endsWith(':0')) throw new Error('first report boom');
    });
    producer.submitRule(ruleProposal('rp-two', ['engine.z3', 'engine.z3']));
    producer.takeDerived();
    await producer.whenSettled();
    await sleep(50);

    expect(reported).toEqual(['rp-two:0', 'rp-two:1']);
    expect(producer.effectRecords().every((r) => r.state === 'done')).toBe(true);
  });
});
