import { describe, expect, it } from 'vitest';
import { LMProposalProducer } from '../../../src/proposal/lm-rule-producer';
import { StreamReasoner } from '../../../src/stream/reasoner';
import { createGateRegistry } from '../../../src/governance/gates/GateRegistry';
import { KernelBudgetGate } from '../../../src/governance/gates/KernelBudgetGate';
import type { CognitiveEvent } from '../../../src/schemas/cognitive-events';
import { PROPOSAL_SCHEMA_VERSION, type RuleProposal } from '../../../src/schemas/proposal';

/**
 * S2c production bindings: the NAR composition root binds its budget gate
 * into the LM producer, so stage-2 quote/reserve is live on the production
 * path — an exhausted budget refuses at the quote (recorded), never silently.
 * (Stamp-port binding stays opt-in: task stamps are the public-Term twin
 * without evidenceRefs until stamp worlds unify.)
 */
const ruleProposal = (overrides: Partial<RuleProposal> = {}): RuleProposal => ({
  proposalId: 'rp-bind',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'rule',
  references: [],
  payload: {
    ruleId: 'test:learned',
    name: 'a learned reaction',
    pattern: { left: { op: 'inheritance' }, right: { op: 'inheritance' } },
    truthFn: 'deduction',
    priority: 0.5,
    body: 'nal:deduction',
  },
  ...overrides,
});

const gateWith = (maxCycles: number) =>
  new KernelBudgetGate({
    defaultBudget: {
      maxCycles,
      maxDepth: 10,
      maxMemoryOps: 1000,
      maxLMCalls: 10,
      consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
    },
  });

describe('producer budget binding', () => {
  it('exhausted budget refuses at the quote and never reaches the rule table', () => {
    const events: CognitiveEvent[] = [];
    const admitted: string[] = [];
    const exhausted = gateWith(5);
    exhausted.check({ operation: 'derivation', estimatedCost: 5 }); // drain the budget
    const producer = new LMProposalProducer(
      new StreamReasoner({ gates: createGateRegistry() }),
      {} as never,
      {
        record: (e) => events.push(e),
        budgetPort: exhausted,
        admitRule: {
          admit: (_d, at) => admitted.push(at.proposalId),
        },
      }
    );
    producer.submitRule(ruleProposal());
    expect(producer.takeDerived()).toEqual([]);
    expect(admitted).toEqual([]);
    const rejection = events.find((e) => e.type === 'proposal.rejected');
    expect(rejection?.type === 'proposal.rejected' && rejection.payload.reason).toBe('budget');
  });

  it('ample budget admits and reserves at commit', () => {
    const gate = gateWith(100);
    const admitted: string[] = [];
    const producer = new LMProposalProducer(
      new StreamReasoner({ gates: createGateRegistry() }),
      {} as never,
      {
        budgetPort: gate,
        admitRule: {
          admit: (_d, at) => admitted.push(at.proposalId),
        },
      }
    );
    producer.submitRule(ruleProposal());
    producer.takeDerived();
    expect(admitted).toEqual(['rp-bind']);
    expect(gate.getBudget().consumed.cycles).toBeGreaterThan(0);
  });
});
