/**
 * Cascade supports() semantics (TODO16 A10) — term-level equality/subterm
 * replaces the string-inclusion heuristic. Bench-gated change: the
 * legacy string heuristic misjudges (substring false positives, e.g.
 * "cat" inside "catalog"); the measurable delta is asserted here —
 * a proposal supported by a real belief subterm scores, a merely
 * string-containing one does not. Candidates are injected via a fixed
 * `candidates` stage so the evidence-support stage runs deterministically.
 */

import { describe, expect, it } from 'vitest';
import {
  createJudgmentCascade,
  type JudgmentCandidate,
  type JudgmentContext,
} from '@senars/faculties/judgment/cascade';
import { termInterner } from '@senars/terms/kernel-terms/intern';
import type { Task } from '@senars/kernel/types';

const taskOf = (term: ReturnType<typeof termInterner.constant>): Task =>
  ({ term } as unknown as Task);

const contextWith = (beliefs: Task[]): JudgmentContext =>
  ({
    situation: termInterner.constant('s'),
    goals: [],
    beliefs,
    budget: 1,
    urgency: 0.5,
    riskTolerance: 0.5,
  }) as JudgmentContext;

const judgeWith = async (proposal: JudgmentCandidate['proposal'], beliefs: Task[]) => {
  const cascade = createJudgmentCascade({ enableCalibration: false, vetoRules: [] });
  cascade.registerStage('candidates', async () => [
    {
      id: 'p1',
      proposal,
      sourceFaculty: 'test',
      confidence: 0.8,
      evidence: [],
      stageReached: 'candidates' as const,
    },
  ]);
  const result = await cascade.judge(contextWith(beliefs));
  return result.candidates[0]!;
};

describe('cascade evidence support — term-level semantics', () => {
  it('credits a proposal that contains the belief term as a subterm', async () => {
    const beliefTerm = termInterner.inheritance(
      termInterner.constant('cat'),
      termInterner.constant('animal')
    );
    const proposal = termInterner.conjunction(beliefTerm, termInterner.constant('mortal'));
    const candidate = await judgeWith(proposal, [taskOf(beliefTerm)]);
    expect(candidate.evidenceSupport ?? 0).toBeGreaterThan(0);
    expect(candidate.evidence.some((e) => e.description.startsWith('Supported by belief'))).toBe(true);
  });

  it('does not credit a merely string-containing proposal (bench delta)', async () => {
    // "catalog" contains "cat" as a substring: the legacy heuristic
    // credited it; term-level semantics must not.
    const beliefTerm = termInterner.constant('cat');
    const proposal = termInterner.constant('catalog');
    const candidate = await judgeWith(proposal, [taskOf(beliefTerm)]);
    expect(candidate.evidence.some((e) => e.description.startsWith('Supported by belief'))).toBe(false);
  });
});
