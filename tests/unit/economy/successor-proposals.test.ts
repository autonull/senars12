import { describe, expect, it } from 'vitest';
import {
  proposeSuccessors,
  successorProposals,
} from '../../../src/economy/learning/successor-proposals';
import type { GeneratedSuccessor } from '../../../src/economy/learning/successor-generation';
import { ProposalLifecycle } from '../../../src/proposal/lifecycle';
import { Truth } from '../../../src/kernel/truth';
import { termParser } from '../../../src/terms';
import type { EconomyTask } from '../../../src/economy/types';

/**
 * Successor producer → proposal judge (TODO15 §1.2/S4.2): generated economy
 * successors become class-declared content proposals; tiers apply (faculty
 * successors hold pending cosign), utility ordering is producer-side.
 */
const task = (kind: EconomyTask['kind'], symbol: string): EconomyTask =>
  ({
    id: `t-${symbol}`,
    kind,
    term: termParser.parse(symbol) as never,
    truth: Truth.create(0.8, 0.6),
    type: kind === 'goal' ? 'goal' : 'belief',
  }) as unknown as EconomyTask;

const successor = (
  operation: string,
  kind: EconomyTask['kind'],
  utilityDelta: number
): GeneratedSuccessor => ({
  tasks: [task(kind, operation)],
  probability: 0.5,
  utilityDelta,
  source: 'internal',
  operation,
  args: {},
});

describe('successorProposals', () => {
  it('maps kinds to classes and orders by utility delta desc', () => {
    const proposals = successorProposals(
      [successor('lowop', 'belief', 0.1), successor('highop', 'goal', 0.9)],
      0
    );
    expect(proposals.map((p) => p.proposalId)).toEqual(['succ:highop:0', 'succ:lowop:1']);
    expect(proposals[0]!.mutationClass).toBe('goal');
    expect(proposals[0]!.effects).toEqual({ writes: ['goal-state'], egress: [] });
    expect(proposals[1]!.mutationClass).toBe('belief');
    expect(proposals[1]!.payload.term).toContain('lowop');
  });

  it('undeclared kinds stay undeclared (no invented class row)', () => {
    const [proposal] = successorProposals([successor('skillop', 'skill', 0.5)], 0);
    expect(proposal!.mutationClass).toBeUndefined();
  });
});

describe('proposeSuccessors through the judge', () => {
  it('belief/goal successors admit plainly; faculty successors hold for cosign', () => {
    const lifecycle = new ProposalLifecycle();
    const verdicts = proposeSuccessors(
      [
        successor('goalop', 'goal', 0.9),
        successor('facultyop', 'faculty', 0.8),
        successor('beliefop', 'belief', 0.7),
      ],
      lifecycle
    );
    expect(verdicts).toHaveLength(3);
    const byId = new Map(verdicts.map((v) => [v.proposal.proposalId, v]));
    const faculty = byId.get('succ:facultyop:1')!;
    expect(faculty.admitted && 'pendingCosign' in faculty).toBe(true);
    const goal = byId.get('succ:goalop:0')!;
    expect(goal.admitted && !('pendingCosign' in goal)).toBe(true);
    if (goal.admitted) expect(lifecycle.commit(goal)).toBe(1);
  });
});
