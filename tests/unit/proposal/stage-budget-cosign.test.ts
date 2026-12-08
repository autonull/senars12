import { describe, expect, it } from 'vitest';
import { ProposalLifecycle, type ProposalBoundary } from '../../../src/proposal/lifecycle';
import { KernelBudgetGate } from '../../../src/governance/gates/KernelBudgetGate';
import type { CognitiveEvent } from '../../../src/schemas/cognitive-events';
import type { ContentProposal } from '../../../src/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '../../../src/schemas/proposal';

/**
 * Stage-2 quote / commit reserve and stage-6 pendingCosign (TODO15 §1.2/S2c
 * step b): the quote is advisory arithmetic (charges nothing); the reserve
 * charges at commit and refuses loudly; review-tier sources are held pending
 * cosignature with lazy TTL expiry at the next boundary.
 *
 * Rows used: `belief` (dims ['cycles'], peer CREATE_PR, pendingTtlMs 60000),
 * `attention` (peer REJECT).
 */
const belief = (overrides: Partial<ContentProposal> = {}): ContentProposal => ({
  proposalId: 'stage2-probe',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 2,
  issuedAtCycle: 0,
  kind: 'content',
  references: [],
  mutationClass: 'belief',
  effects: { writes: ['truth-frequency'], egress: [] },
  payload: { taskType: 'belief', term: '(cat --> animal)' },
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

describe('proposal stage-2 budget quote + commit reserve', () => {
  it('quote refuses before trust work when the remaining budget cannot cover the price', () => {
    const gate = gateWith(5);
    gate.check({ operation: 'derivation', estimatedCost: 4 }); // remaining cycles: 1 < price 2
    const lifecycle = new ProposalLifecycle(undefined, () => {}, { budget: gate });
    const verdict = lifecycle.judge(belief());
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('budget');
  });

  it('quote charges nothing; commit reserves through the gate', () => {
    const gate = gateWith(100);
    const events: CognitiveEvent[] = [];
    const lifecycle = new ProposalLifecycle(undefined, (e) => events.push(e), { budget: gate });
    const verdict = lifecycle.judge(belief());
    expect(verdict.admitted).toBe(true);
    expect(gate.getBudget().consumed.cycles).toBe(0); // advisory only
    if (!verdict.admitted) return;
    expect(lifecycle.commit(verdict)).toBe(1);
    expect(gate.getBudget().consumed.cycles).toBe(2);
    expect(events.map((e) => e.type)).toEqual(['proposal.admitted']);
  });

  it('reserve refusal at commit is recorded and advances nothing', () => {
    const gate = gateWith(5);
    const events: CognitiveEvent[] = [];
    const lifecycle = new ProposalLifecycle(undefined, (e) => events.push(e), { budget: gate });
    const verdict = lifecycle.judge(belief());
    if (!verdict.admitted) throw new Error('expected admitted verdict');
    gate.check({ operation: 'derivation', estimatedCost: 4 }); // drain after the quote
    expect(lifecycle.commit(verdict)).toBe(-1);
    expect(lifecycle.stats()).toMatchObject({ revision: 0, admitted: 0, cosignPending: 0 });
    expect(lifecycle.rejectionCounts().get('budget')).toBe(1);
    expect(events.map((e) => e.type)).toEqual(['proposal.rejected']);
  });

  it('unbound budget keeps the pre-S2c path', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(belief({ cyclesPerProposal: 10_000 }));
    expect(verdict.admitted).toBe(true);
    if (verdict.admitted) expect(lifecycle.commit(verdict)).toBe(1);
  });
});

describe('proposal stage-6 pendingCosign', () => {
  const T0 = 1_000_000;

  it('holds review-tier proposals, records the request, and commits after cosignature', () => {
    const events: CognitiveEvent[] = [];
    const lifecycle = new ProposalLifecycle(undefined, (e) => events.push(e));
    lifecycle.submit(belief({ source: 'peer:abc' }));
    const boundary: ProposalBoundary = { resolves: () => true, now: () => T0 };
    const [verdict] = lifecycle.admit(boundary);
    expect(verdict?.admitted).toBe(true);
    if (!verdict || !('pendingCosign' in verdict)) throw new Error('expected pendingCosign verdict');
    expect(verdict.pendingCosign).toEqual({ requestedFrom: 'human', expiresAt: T0 + 60_000 });
    expect(lifecycle.stats().cosignPending).toBe(1);
    expect(lifecycle.commit(verdict)).toBe(-1); // held, never committed directly
    expect(events.map((e) => e.type)).toEqual(['proposal.cosign-requested']);

    const approved = lifecycle.cosign('stage2-probe');
    expect(approved?.admitted).toBe(true);
    if (!approved) return;
    expect(lifecycle.commit(approved)).toBe(1);
    expect(lifecycle.stats().cosignPending).toBe(0);
  });

  it('expires holds lazily at the next admit() boundary', () => {
    const events: CognitiveEvent[] = [];
    const lifecycle = new ProposalLifecycle(undefined, (e) => events.push(e));
    lifecycle.submit(belief({ source: 'peer:abc' }));
    lifecycle.admit({ resolves: () => true, now: () => T0 });
    expect(lifecycle.stats().cosignPending).toBe(1);

    lifecycle.admit({ resolves: () => true, now: () => T0 + 60_000 }); // TTL reached
    expect(lifecycle.stats().cosignPending).toBe(0);
    expect(lifecycle.rejectionCounts().get('cosign-expired')).toBe(1);
    expect(events.map((e) => e.type)).toEqual([
      'proposal.cosign-requested',
      'proposal.rejected',
    ]);
    expect(lifecycle.cosign('stage2-probe')).toBeUndefined();
  });

  it('refuses REJECT-tier sources outright, admits AUTO_MERGE sources normally', () => {
    const lifecycle = new ProposalLifecycle();
    const rejected = lifecycle.judge(
      belief({
        mutationClass: 'attention',
        effects: { writes: ['attention-priority'], egress: [] },
        source: 'peer:abc',
      })
    );
    expect(rejected.admitted).toBe(false);
    if (!rejected.admitted) expect(rejected.reason).toBe('policy');

    const auto = lifecycle.judge(belief({ source: 'faculty:perception' }));
    expect(auto.admitted).toBe(true);
    if (auto.admitted) expect('pendingCosign' in auto).toBe(false);
  });
});
