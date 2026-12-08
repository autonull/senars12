import { describe, expect, it } from 'vitest';
import { ProposalLifecycle } from '../../../src/proposal/lifecycle';
import type { ContentProposal } from '../../../src/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '../../../src/schemas/proposal';

/**
 * Stage-1 mutation-class wiring (TODO15 §1.2/S2c): a declared class must
 * exist in the loaded table, and its declared effects must stay inside
 * that row's allowed ports. Undeclared proposals keep the pre-S2c path.
 */
const content = (overrides: Partial<ContentProposal> = {}): ContentProposal => ({
  proposalId: 'stage1-probe',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'content',
  references: [],
  payload: { taskType: 'belief', term: '(cat --> animal)' },
  ...overrides,
});

describe('proposal stage-1 effect check', () => {
  it('refuses effects outside the declared class row', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(
      content({
        mutationClass: 'belief',
        effects: { writes: ['policy-weights'], egress: [] },
      })
    );
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('effect-barred');
  });

  it('refuses unknown mutation classes', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(content({ mutationClass: 'teleport' }));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('unknown-mutation-class');
  });

  it('admits declared belief writes and undeclared proposals', () => {
    const lifecycle = new ProposalLifecycle();
    expect(
      lifecycle.judge(
        content({
          mutationClass: 'belief',
          effects: { writes: ['truth-frequency'], egress: [] },
        })
      ).admitted
    ).toBe(true);
    expect(lifecycle.judge(content()).admitted).toBe(true);
  });
});
