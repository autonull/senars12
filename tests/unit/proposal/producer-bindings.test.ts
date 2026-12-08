import { describe, expect, it } from 'vitest';
import { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import { StreamReasoner } from '@senars/stream/reasoner';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import { KernelBudgetGate } from '@senars/governance/gates/KernelBudgetGate';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import { PUBLIC_SOURCE_TRUST, SHADOW_EVIDENCE_TRUST } from '@senars/kernel/stamp';
import { Stamp } from '@senars/terms/impls/Stamp';
import { TermBuilder } from '@senars/terms/impls/factory';
import { Truth } from '@senars/terms/impls/Truth';
import { createTask } from '@senars/types';
import { PROPOSAL_SCHEMA_VERSION, type RuleProposal } from '@senars/schemas/proposal';

/**
 * S2c production bindings: the NAR composition root binds its budget gate
 * into the LM producer, so stage-2 quote/reserve is live on the production
 * path — an exhausted budget refuses at the quote (recorded), never silently.
 * The stage-3 trust floor binds the same way over kernel stamps adapted
 * from task stamps at the producer boundary (kernelStampFromPublicStamp).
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

describe('producer trust binding', () => {
  it('carries adapted stampRefs and admits through the trust floor', () => {
    const events: CognitiveEvent[] = [];
    const pub = Stamp.derive([Stamp.createInput('root-9')], 'DERIVED')!;
    const task = createTask(TermBuilder.atom('cat'), 'belief', Truth.create(0.8, 0.9), undefined, {
      stamp: pub,
    });
    const producer = new LMProposalProducer(
      { takeDerived: () => [task] } as never,
      {} as never,
      {
        record: (e) => events.push(e),
        trustTable: PUBLIC_SOURCE_TRUST,
        resolves: () => true,
      }
    );
    expect(producer.takeDerived()).toEqual([task]);
    expect(producer.lifecycleStats().admitted).toBe(1);
    const refused = events.find(
      (e) => e.type === 'proposal.rejected' && e.payload.reason === 'trust-floor'
    );
    expect(refused).toBeUndefined();
  });

  it('rule proposals refuse at the trust floor until they carry shadow evidence', () => {
    // The rule row requires the `shadow` kind; without a shadow port the
    // producer mints no receipt, so a bound boundary refuses fail-closed.
    const events: CognitiveEvent[] = [];
    const admitted: string[] = [];
    const producer = new LMProposalProducer(new StreamReasoner({ gates: createGateRegistry() }), {} as never, {
      record: (e) => events.push(e),
      trustTable: PUBLIC_SOURCE_TRUST,
      admitRule: {
        admit: (_d, at) => admitted.push(at.proposalId),
      },
    });
    producer.submitRule(ruleProposal());
    producer.takeDerived();
    expect(admitted).toEqual([]);
    const rejection = events.find((e) => e.type === 'proposal.rejected');
    expect(rejection?.type === 'proposal.rejected' && rejection.payload.reason).toBe('trust-floor');
  });
});

describe('producer shadow tier (S4.2)', () => {
  const shadowTable = { ...PUBLIC_SOURCE_TRUST, shadow: SHADOW_EVIDENCE_TRUST };

  it('a passing shadow verdict mints the receipt and the rule clears the floor', () => {
    const events: CognitiveEvent[] = [];
    const admitted: string[] = [];
    const producer = new LMProposalProducer(
      new StreamReasoner({ gates: createGateRegistry() }),
      {} as never,
      {
        record: (e) => events.push(e),
        trustTable: shadowTable,
        shadowValidate: (c) => c.kind === 'rule',
        admitRule: {
          admit: (_d, at) => admitted.push(at.proposalId),
        },
      }
    );
    producer.submitRule(ruleProposal());
    producer.takeDerived();
    expect(admitted).toEqual(['rp-bind']);
    expect(events.find((e) => e.type === 'proposal.rejected')).toBeUndefined();
  });

  it('a failing shadow verdict mints nothing and the rule refuses at the floor', () => {
    const events: CognitiveEvent[] = [];
    const admitted: string[] = [];
    const producer = new LMProposalProducer(
      new StreamReasoner({ gates: createGateRegistry() }),
      {} as never,
      {
        record: (e) => events.push(e),
        trustTable: shadowTable,
        shadowValidate: () => false,
        admitRule: {
          admit: (_d, at) => admitted.push(at.proposalId),
        },
      }
    );
    producer.submitRule(ruleProposal());
    producer.takeDerived();
    expect(admitted).toEqual([]);
    const rejection = events.find((e) => e.type === 'proposal.rejected');
    expect(rejection?.type === 'proposal.rejected' && rejection.payload.reason).toBe('trust-floor');
  });

  it('content candidates are shadow-checked at the boundary and still admit on the belief row', () => {
    const events: CognitiveEvent[] = [];
    const pub = Stamp.derive([Stamp.createInput('root-9')], 'DERIVED')!;
    const task = createTask(TermBuilder.atom('cat'), 'belief', Truth.create(0.8, 0.9), undefined, {
      stamp: pub,
    });
    const seen: string[] = [];
    const producer = new LMProposalProducer(
      { takeDerived: () => [task] } as never,
      {} as never,
      {
        record: (e) => events.push(e),
        trustTable: shadowTable,
        shadowValidate: (c) => {
          seen.push(c.kind);
          return c.kind === 'content';
        },
        resolves: () => true,
      }
    );
    expect(producer.takeDerived()).toEqual([task]);
    expect(seen).toEqual(['content']);
    expect(events.find((e) => e.type === 'proposal.rejected')).toBeUndefined();
  });
});
