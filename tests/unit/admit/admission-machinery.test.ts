import { describe, expect, it } from 'vitest';
import { DefaultExternalRunner, type AdmissionProposal } from '@senars/admit/admission-machinery';
import type { Clock } from '@senars/kernel/env';
import type { ShadowWorktreeManager, TestRunResult } from '@senars/tools/adapters/shadow-worktree';

/** External-runner history (TODO16 §7 session 10): validate() records verdicts. */
const proposal = (id: string, worktreeId: string): AdmissionProposal => ({
  id,
  kind: 'code',
  title: 't',
  description: 'd',
  worktreeId,
  diff: '',
  testResult: {
    success: true,
    testPassed: true,
    typecheckPassed: true,
    lintPassed: true,
    passed: 1,
    failed: 0,
    total: 1,
  },
  status: 'pending',
  createdAt: 0,
});

const fakeManager = (result: TestRunResult | null): ShadowWorktreeManager =>
  ({
    getWorktreePath: (id: string) => (result ? `/wt/${id}` : undefined),
    runTestsInWorktree: async () => result,
  }) as unknown as ShadowWorktreeManager;

const clock = { now: () => 42 } as unknown as Clock;

describe('DefaultExternalRunner history', () => {
  it('records a passed validation and reports it via getHistory', async () => {
    const runner = new DefaultExternalRunner(
      fakeManager({
        success: true,
        testPassed: true,
        typecheckPassed: true,
        lintPassed: true,
        passed: 3,
        failed: 0,
        total: 3,
      }),
      clock
    );
    const verdict = await runner.validate(proposal('p1', 'wt1'));
    expect(verdict.passed).toBe(true);
    expect(await runner.getHistory('p1')).toEqual([
      { passed: true, reason: 'All tests passed', timestamp: 42 },
    ]);
    expect(await runner.getHistory('unknown')).toEqual([]);
  });

  it('records worktree-not-found refusals instead of faking empty history', async () => {
    const runner = new DefaultExternalRunner(fakeManager(null), clock);
    const verdict = await runner.validate(proposal('p2', 'missing'));
    expect(verdict.passed).toBe(false);
    expect(verdict.reason).toBe('Worktree not found');
    expect(await runner.getHistory('p2')).toEqual([
      { passed: false, reason: 'Worktree not found', timestamp: 42 },
    ]);
  });
});
