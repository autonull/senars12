import { describe, expect, it } from 'vitest';
import { ProposalLifecycle, type ProposalBoundary } from '../../../src/proposal/lifecycle';
import { createRootStamp, StampStore } from '../../../src/kernel/stamp';
import type { ContentProposal } from '../../../src/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '../../../src/schemas/proposal';

/**
 * Stage-3 trust floor (TODO15 §1.2/§1.4, S2c step a): at boundaries that bind
 * the StampStore port, a declared class's row is checked against the computed
 * trust profile of the proposal's `stampRefs` — required evidence kinds must
 * be present and the collapsed ceiling must clear `minTrust`. Unbound
 * boundaries keep the pre-S2c path (stage 1 only).
 *
 * The `rule` row: minTrust 0.4, requiredEvidenceKinds ['shadow'].
 */
const ruleProposal = (stampRefs: readonly string[]): ContentProposal => ({
  proposalId: 'trust-floor-probe',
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

const storeWith = (kind: string) => {
  const store = new StampStore();
  const stamp = createRootStamp({ evidenceRefs: [{ kind, originId: `${kind}-run` }] });
  store.add(stamp);
  return { store, stamp };
};

const bound = (store: StampStore, trustTable: Record<string, number>): ProposalBoundary => ({
  resolves: () => true,
  resolveStamp: (id) => store.get(id),
  trustTable,
});

describe('proposal stage-3 trust floor', () => {
  it('admits when the computed ceiling clears the row floor and kind is present', () => {
    const { store, stamp } = storeWith('shadow');
    const lifecycle = new ProposalLifecycle();
    expect(
      lifecycle.judge(ruleProposal([stamp.id]), bound(store, { shadow: 0.5 })).admitted
    ).toBe(true);
  });

  it('refuses when the ceiling falls below minTrust', () => {
    const { store, stamp } = storeWith('shadow');
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(ruleProposal([stamp.id]), bound(store, { shadow: 0.3 }));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('trust-floor');
  });

  it('refuses when a required evidence kind is missing', () => {
    const { store, stamp } = storeWith('field');
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(
      ruleProposal([stamp.id]),
      bound(store, { shadow: 0.9, field: 0.9 })
    );
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('trust-floor');
  });

  it('refuses unresolvable stamp refs at a bound boundary (fail-closed)', () => {
    const { store } = storeWith('shadow');
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(ruleProposal(['no-such-stamp']), bound(store, { shadow: 0.9 }));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('trust-floor');
  });

  it('keeps the pre-S2c path at unbound boundaries', () => {
    const lifecycle = new ProposalLifecycle();
    expect(lifecycle.judge(ruleProposal([])).admitted).toBe(true);
  });
});
