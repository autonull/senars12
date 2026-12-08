import { describe, expect, it } from 'vitest';
import { ProposalLifecycle, type ProposalBoundary } from '../../../src/proposal/lifecycle';
import {
  AutonomyDial,
  autonomyTierCeiling,
  dialTierAdjustment,
} from '../../../src/admit/autonomy-dial';
import type { ContentProposal } from '../../../src/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '../../../src/schemas/proposal';

/**
 * Dynamic tiering (TODO15 §1.2/S4.2, C18): effective tier = min(row tier,
 * instance AutonomyMode ceiling), then dial adjustment clamped to never
 * exceed the descriptor row. REJECT never loosens.
 */
const proposal = (overrides: Partial<ContentProposal> = {}): ContentProposal => ({
  proposalId: 'tier-probe',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'content',
  references: [],
  payload: { taskType: 'belief', term: '(cat --> animal)' },
  ...overrides,
});

const belief = (source: string) =>
  proposal({
    source,
    mutationClass: 'belief',
    effects: { writes: ['truth-frequency'], egress: [] },
  });

describe('dynamic tiering', () => {
  it('instance ceiling clamps AUTO_MERGE row tier down to pending cosign', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(belief('faculty:perception'), {
      resolves: () => true,
      autonomyCeiling: 'CREATE_PR',
    });
    expect(verdict.admitted).toBe(true);
    if (!verdict.admitted || !('pendingCosign' in verdict)) throw new Error('expected pendingCosign');
  });

  it('ceiling never loosens a REJECT row', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(
      proposal({
        source: 'peer:abc',
        mutationClass: 'attention',
        effects: { writes: ['attention-priority'], egress: [] },
      }),
      { resolves: () => true, autonomyCeiling: 'AUTO_MERGE' }
    );
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('policy');
  });

  it('dial adjustment is clamped to the descriptor row bound', () => {
    const lifecycle = new ProposalLifecycle();
    // belief row for peer is CREATE_PR; adjustment to AUTO_MERGE must clamp back.
    const verdict = lifecycle.judge(belief('peer:abc'), {
      resolves: () => true,
      adjustTier: () => 'AUTO_MERGE',
    });
    expect(verdict.admitted).toBe(true);
    if (!verdict.admitted || !('pendingCosign' in verdict)) throw new Error('expected clamped pendingCosign');
  });

  it('autonomy dial drives the ceiling live as track record qualifies', () => {
    const dial = new AutonomyDial();
    const lifecycle = new ProposalLifecycle();
    const boundary = (): ProposalBoundary => ({
      resolves: () => true,
      autonomyCeiling: autonomyTierCeiling(dial.getCurrentLevel()),
      adjustTier: dialTierAdjustment(dial),
    });

    const held = lifecycle.judge(belief('faculty:perception'), boundary());
    expect(held.admitted && 'pendingCosign' in held).toBe(true);

    dial.updateTrackRecord({
      admittedArtifacts: 60,
      successRate: 0.8,
      cyclesWithoutCriticalVeto: 600,
      governanceCompliance: 0.95,
      ece: 0.2,
      certificates: ['basic-safety', 'skill-reliability'],
    });
    expect(dial.getCurrentLevel()).toBe('semi-autonomous');

    const admitted = lifecycle.judge(belief('faculty:perception'), boundary());
    expect(admitted.admitted).toBe(true);
    if (admitted.admitted) expect('pendingCosign' in admitted).toBe(false);
  });
});
