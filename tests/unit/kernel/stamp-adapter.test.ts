import { describe, expect, it } from 'vitest';
import { kernelStampFromPublicStamp, PUBLIC_SOURCE_TRUST, StampStore } from '@senars/kernel/stamp';
import { reviseEvidenceVector } from '@senars/kernel/trust';
import { computeTrustProfile } from '@senars/kernel/trust';
import { ProposalLifecycle, type ProposalBoundary } from '@senars/proposal/lifecycle';
import { PROPOSAL_SCHEMA_VERSION, type ContentProposal } from '@senars/schemas/proposal';
import { Stamp } from '@senars/terms/impls/Stamp';

/**
 * Stamp-world adapter (S2c production binding): public-Term task stamps gain
 * kernel lineage at the admission boundary so the stage-3 trust floor can
 * judge them. The adapted stamp carries the public source as its evidence
 * kind and every recorded ancestor as a DERIVED ref — weakest link wins.
 */
describe('kernelStampFromPublicStamp', () => {
  it('adapts an input stamp to a root kernel stamp with its source as evidence kind', () => {
    const pub = Stamp.createInput('in-1');
    const adapted = kernelStampFromPublicStamp(pub);
    expect(adapted.parents).toEqual([]);
    expect(adapted.height).toBe(0);
    expect(adapted.evidenceRefs).toEqual([{ kind: 'INPUT', originId: 'in-1' }]);
    const profile = computeTrustProfile(adapted.evidenceRefs, PUBLIC_SOURCE_TRUST);
    expect(profile.ceiling).toBeCloseTo(PUBLIC_SOURCE_TRUST['INPUT']!);
  });

  it('is deterministic — same public stamp, same kernel identity', () => {
    const pub = Stamp.createWithSource('LM');
    expect(kernelStampFromPublicStamp(pub).id).toBe(kernelStampFromPublicStamp(pub).id);
  });

  it('carries ancestors as DERIVED refs so the ceiling is the weakest link', () => {
    const root = Stamp.createInput('root-1');
    const derived = Stamp.derive([root], 'DERIVED')!;
    const adapted = kernelStampFromPublicStamp(derived);
    expect(adapted.evidenceRefs).toContainEqual({ kind: 'DERIVED', originId: derived.id });
    expect(adapted.evidenceRefs).toContainEqual({ kind: 'DERIVED', originId: 'root-1' });
    const profile = computeTrustProfile(adapted.evidenceRefs, PUBLIC_SOURCE_TRUST);
    expect(profile.ceiling).toBeCloseTo(PUBLIC_SOURCE_TRUST['DERIVED']!);
  });

  it('covers every public source vocabulary in the trust table', () => {
    for (const source of ['INPUT', 'DERIVED', 'CONSTITUTION', 'LM', 'EXTERNAL_MCP'] as const) {
      expect(PUBLIC_SOURCE_TRUST[source]).toBeGreaterThan(0);
    }
  });
});

const beliefProposal = (stampRefs: readonly string[]): ContentProposal => ({
  proposalId: 'adapted-probe',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'content',
  references: [],
  mutationClass: 'belief',
  effects: { writes: ['truth-frequency', 'truth-confidence'], egress: [] },
  stampRefs: [...stampRefs],
  payload: { taskType: 'belief', term: '(cat --> animal)', truth: { frequency: 0.8, confidence: 0.9 } },
});

const boundOver = (store: StampStore): ProposalBoundary => ({
  resolves: () => true,
  resolveStamp: (id) => store.get(id),
  trustTable: PUBLIC_SOURCE_TRUST,
});

describe('adapted stamps at the stage-3 trust floor', () => {
  it('admits a belief proposal whose adapted stamp resolves and clears floor 0', () => {
    const pub = Stamp.derive([Stamp.createInput('root-7')], 'DERIVED')!;
    const adapted = kernelStampFromPublicStamp(pub);
    const store = new StampStore();
    store.add(adapted);
    const lifecycle = new ProposalLifecycle();
    expect(lifecycle.judge(beliefProposal([adapted.id]), boundOver(store)).admitted).toBe(true);
  });

  it('refuses a rule proposal: adapted kinds do not fake the required shadow evidence', () => {
    const pub = Stamp.createInput('in-9');
    const adapted = kernelStampFromPublicStamp(pub);
    const store = new StampStore();
    store.add(adapted);
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(
      { ...beliefProposal([adapted.id]), mutationClass: 'rule', effects: { writes: ['rule-table'], egress: [] } },
      boundOver(store)
    );
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('trust-floor');
  });

  it('refuses when the adapted stamp is not in the store (unresolvable, never salvaged)', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(beliefProposal(['missing-id']), boundOver(new StampStore()));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('trust-floor');
  });
});

describe('evidence adoption at admission (S2b)', () => {
  it('adopts per-kind observations from adapted stamps onto the verdict', () => {
    const pub = Stamp.createInput('in-adopt');
    const adapted = kernelStampFromPublicStamp(pub);
    const store = new StampStore();
    store.add(adapted);
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(beliefProposal([adapted.id]), boundOver(store));
    expect(verdict.admitted).toBe(true);
    if (verdict.admitted) {
      expect(verdict.evidenceVector).toEqual({ INPUT: { f: 0.8, c: 0.9 } });
    }
  });

  it('revises within kinds only when the same claim is admitted again', () => {
    const pub = Stamp.createInput('in-adopt-2');
    const adapted = kernelStampFromPublicStamp(pub);
    const store = new StampStore();
    store.add(adapted);
    const lifecycle = new ProposalLifecycle();
    const first = lifecycle.judge(beliefProposal([adapted.id]), boundOver(store));
    expect(first.admitted).toBe(true);
    if (first.admitted) lifecycle.commit(first);
    const second = lifecycle.judge(
      {
        ...beliefProposal([adapted.id]),
        proposalId: 'adapted-probe-2',
        baseRevision: 1,
        payload: {
          taskType: 'belief',
          term: '(cat --> animal)',
          truth: { frequency: 0.6, confidence: 0.5 },
        },
      },
      boundOver(store)
    );
    expect(second.admitted).toBe(true);
    if (second.admitted) {
      expect(second.evidenceVector?.['INPUT']).toEqual(
        reviseEvidenceVector({ INPUT: { f: 0.8, c: 0.9 } }, 'INPUT', { f: 0.6, c: 0.5 })['INPUT']
      );
    }
  });

  it('records no vector at unbound boundaries (pre-S2c path)', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(beliefProposal([]), { resolves: () => true });
    expect(verdict.admitted).toBe(true);
    if (verdict.admitted) expect(verdict.evidenceVector).toBeUndefined();
  });
});
