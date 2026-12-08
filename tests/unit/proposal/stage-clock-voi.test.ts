import { describe, expect, it } from 'vitest';
import { ProposalLifecycle, type ProposalBoundary } from '../../../src/proposal/lifecycle';
import { createRootStamp, StampStore } from '../../../src/kernel/stamp';
import type { MutationClassDescriptor } from '../../../src/kernel/admission';
import type { ContentProposal } from '../../../src/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '../../../src/schemas/proposal';

/**
 * Stage-4 validation clocks + VOI queue ordering (TODO15 §1.2/S4.4): evidence
 * stamps older than their class row's clock window refuse `validation`;
 * `voiOf` orders each queue highest-first with id tie-break.
 */
const NOW = 1_700_000_000_000;

const ruleProposal = (stampRefs: readonly string[]): ContentProposal => ({
  proposalId: 'clock-probe',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'content',
  references: [],
  mutationClass: 'rule',
  effects: { writes: ['rule-table'], egress: [] },
  stampRefs: [...stampRefs],
  payload: { taskType: 'belief', term: '(cat --> animal)' },
});

const shadowAt = (ts: number) => {
  const store = new StampStore();
  const stamp = createRootStamp({
    ts: ts as never,
    evidenceRefs: [{ kind: 'shadow', originId: 'run-1' }],
  });
  store.add(stamp);
  return { store, stamp };
};

const bound = (store: StampStore): ProposalBoundary => ({
  resolves: () => true,
  resolveStamp: (id) => store.get(id),
  trustTable: { shadow: 0.9 },
  now: () => NOW,
});

describe('stage-4 evidence freshness', () => {
  it('admits evidence inside the row clock window (rule = days)', () => {
    const { store, stamp } = shadowAt(NOW - 3_600_000); // 1h old
    const lifecycle = new ProposalLifecycle();
    expect(lifecycle.judge(ruleProposal([stamp.id]), bound(store)).admitted).toBe(true);
  });

  it('refuses evidence older than the row clock window', () => {
    const { store, stamp } = shadowAt(NOW - 2 * 86_400_000); // 2 days old
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(ruleProposal([stamp.id]), bound(store));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('validation');
  });

  it('refuses unknown clock vocabulary fail-closed', () => {
    const { store, stamp } = shadowAt(NOW);
    const row: MutationClassDescriptor = {
      id: 'odd',
      allowedPorts: ['rule-table'],
      barredFrom: [],
      protected: false,
      reversible: true,
      clock: 'fortnight',
      tierBySource: { faculty: 'AUTO_MERGE' },
      minTrust: 0,
      collapseRule: 'min',
      requiredEvidenceKinds: ['shadow'],
      evidenceKinds: [],
      budgetDims: ['derivation'],
      queuePolicy: 'refuse-newest',
      maxEffectAttempts: 1,
      pendingTtlMs: 1000,
    };
    const lifecycle = new ProposalLifecycle(undefined, () => {}, { classTable: [row] });
    const verdict = lifecycle.judge(
      { ...ruleProposal([stamp.id]), mutationClass: 'odd' },
      bound(store)
    );
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('validation');
  });
});

describe('VOI queue ordering', () => {
  const probe = (id: string): ContentProposal => ({
    proposalId: id,
    schemaVersion: PROPOSAL_SCHEMA_VERSION,
    baseRevision: 0,
    cyclesPerProposal: 1,
    issuedAtCycle: 0,
    kind: 'content',
    references: [],
    payload: { taskType: 'belief', term: '(cat --> animal)' },
  });

  it('drains highest VOI first when voiOf is bound', () => {
    const lifecycle = new ProposalLifecycle();
    lifecycle.submit(probe('p-low'));
    lifecycle.submit(probe('p-high'));
    lifecycle.submit(probe('p-mid'));
    const scores: Record<string, number> = { 'p-low': 0.1, 'p-high': 0.9, 'p-mid': 0.5 };
    const verdicts = lifecycle.admit({ resolves: () => true, voiOf: (p) => scores[p.proposalId]! });
    expect(verdicts.map((v) => v.proposal.proposalId)).toEqual(['p-high', 'p-mid', 'p-low']);
  });

  it('keeps FIFO order when voiOf is unbound', () => {
    const lifecycle = new ProposalLifecycle();
    lifecycle.submit(probe('p-low'));
    lifecycle.submit(probe('p-high'));
    const verdicts = lifecycle.admit({ resolves: () => true });
    expect(verdicts.map((v) => v.proposal.proposalId)).toEqual(['p-low', 'p-high']);
  });
});
