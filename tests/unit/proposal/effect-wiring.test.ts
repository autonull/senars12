/**
 * Effect execution wiring (TODO16 §1.3/P5): admitted proposals' declared
 * egress becomes pending effects at commit; the producer's executor
 * performs them post-commit through kind handlers (with the admitted
 * proposal as context), retries retryable failures, dead-letters the
 * rest, and reports every outcome to `onEffectOutcome` (standing wiring).
 */
import { describe, expect, it } from 'vitest';
import { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import { StreamReasoner } from '@senars/stream/reasoner';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import { PROPOSAL_SCHEMA_VERSION, type RuleProposal } from '@senars/schemas/proposal';
import type { EffectOutcome } from '@senars/kernel/effect-executor';

const ruleProposal = (overrides: Partial<RuleProposal> = {}): RuleProposal => ({
  proposalId: 'rp-effects',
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
  ...overrides,
});

const makeProducer = (
  options: ConstructorParameters<typeof LMProposalProducer>[2]
) =>
  new LMProposalProducer(new StreamReasoner({ gates: createGateRegistry() }), {} as never, options);

describe('producer effect execution', () => {
  it('performs admitted egress effects post-commit with proposal context', async () => {
    const calls: Array<{ kind: string; ruleId: unknown }> = [];
    const outcomes: EffectOutcome[] = [];
    const admitted: string[] = [];
    const producer = makeProducer({
      admitRule: { admit: (_d, at) => admitted.push(at.proposalId) },
      effectHandlers: {
        'engine.z3': async (effect, proposal) => {
          calls.push({
            kind: effect.kind,
            ruleId: (proposal.payload as { ruleId?: unknown }).ruleId,
          });
          return { effectId: effect.id, ok: true };
        },
      },
      onEffectOutcome: (outcome) => outcomes.push(outcome),
    });
    producer.submitRule(
      ruleProposal({ effects: { writes: ['rule-table'], egress: ['engine.z3'] } })
    );
    producer.takeDerived();
    await producer.whenSettled();

    expect(admitted).toEqual(['rp-effects']);
    expect(calls).toEqual([{ kind: 'engine.z3', ruleId: 'test:effectful' }]);
    expect(outcomes).toEqual([{ effectId: 'rp-effects:0', ok: true }]);
    expect(producer.effectRecords()[0]?.state).toBe('done');
  });

  it('dead-letters unknown egress kinds and reports the failure outcome', async () => {
    const outcomes: EffectOutcome[] = [];
    const producer = makeProducer({
      admitRule: { admit: () => {} },
      onEffectOutcome: (outcome) => outcomes.push(outcome),
    });
    producer.submitRule(
      ruleProposal({ effects: { writes: ['rule-table'], egress: ['http.send'] } })
    );
    producer.takeDerived();
    await producer.whenSettled();

    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]?.ok).toBe(false);
    expect(outcomes[0]?.detail).toContain('http.send');
    expect(producer.effectRecords()[0]?.state).toBe('dead');
  });

  it('retries retryable handler failures before succeeding', async () => {
    let attempts = 0;
    const outcomes: EffectOutcome[] = [];
    const producer = makeProducer({
      admitRule: { admit: () => {} },
      effectHandlers: {
        'engine.z3': async (effect) => {
          attempts++;
          if (attempts === 1) throw new Error('transient engine hiccup');
          return { effectId: effect.id, ok: true };
        },
      },
      effectIsRetryable: () => true,
      onEffectOutcome: (outcome) => outcomes.push(outcome),
    });
    producer.submitRule(
      ruleProposal({ effects: { writes: ['rule-table'], egress: ['engine.z3'] } })
    );
    producer.takeDerived();
    await producer.whenSettled();

    expect(attempts).toBe(2);
    expect(outcomes).toEqual([{ effectId: 'rp-effects:0', ok: true }]);
    expect(producer.effectRecords()[0]?.state).toBe('done');
  });

  it('proposals without egress perform nothing', async () => {
    const outcomes: EffectOutcome[] = [];
    const producer = makeProducer({
      admitRule: { admit: () => {} },
      onEffectOutcome: (outcome) => outcomes.push(outcome),
    });
    producer.submitRule(ruleProposal());
    producer.takeDerived();
    await producer.whenSettled();
    expect(outcomes).toEqual([]);
    expect(producer.effectRecords()).toEqual([]);
  });
});
