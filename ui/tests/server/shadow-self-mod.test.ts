// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ApprovalService, InMemoryApprovalManager } from '@senars/agent/ApprovalService';
import { ShadowWorktreeManager, type TestRunResult } from '@senars/tools/adapters/shadow-worktree';
import { describe, expect, it } from 'vitest';
import {
  assertSourcePatch,
  createShadowCiRunner,
  MAX_PATCH_CHARS,
} from '../../src/server/backends/shadow-self-mod';

const passing: TestRunResult = {
  success: true, testPassed: true, typecheckPassed: true, lintPassed: true,
  passed: 5, failed: 0, total: 5,
};
const failing: TestRunResult = {
  success: false, testPassed: false, typecheckPassed: true, lintPassed: true,
  passed: 4, failed: 1, total: 5,
};

class LocalShadowManager extends ShadowWorktreeManager {
  readonly worktrees = new Map<string, string>();
  result: TestRunResult = passing;
  override async createWorktree(id: string): Promise<string> {
    const path = join(this.workspaceRoot, id);
    await import('node:fs/promises').then((fs) => fs.mkdir(path, { recursive: true }));
    this.worktrees.set(id, path);
    return path;
  }
  override getWorktreePath(id: string): string | undefined {
    return this.worktrees.get(id);
  }
  override async runTestsInWorktree(): Promise<TestRunResult> {
    return this.result;
  }
  override async getDiff(): Promise<string> {
    return '+export const x = 1;';
  }
  override async mergeWorktree(id: string): Promise<boolean> {
    return this.worktrees.has(id);
  }
  override async cleanupWorktree(id: string): Promise<void> {
    this.worktrees.delete(id);
  }
}

describe('bounded shadow-CI self-modification runner', () => {
  it('rejects paths outside allowed roots, traversal, non-TS files and oversized patches', () => {
    const allowed = ['packages/agent/src/capabilities/'];
    expect(assertSourcePatch({ file: 'packages/agent/src/capabilities/a.ts', contents: 'x' }, allowed)).toBeUndefined();
    expect(assertSourcePatch({ file: 'packages/agent/src/capabilities/../secret.ts', contents: 'x' }, allowed)).toMatch(/relative/);
    expect(assertSourcePatch({ file: '/etc/passwd.ts', contents: 'x' }, allowed)).toMatch(/relative/);
    expect(assertSourcePatch({ file: 'packages/agent/src/capabilities/a.js', contents: 'x' }, allowed)).toMatch(/TypeScript/);
    expect(assertSourcePatch({ file: 'packages/tools/src/adapters/a.ts', contents: 'x' }, allowed)).toMatch(/outside allowed roots/);
    expect(assertSourcePatch({ file: 'packages/agent/src/capabilities/a.ts', contents: 'x'.repeat(MAX_PATCH_CHARS + 1) }, allowed)).toMatch(/characters/);
  });

  it('validates in a shadow worktree, cleans up, reports diff and gates landing on approval + CI', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-shadow-ci-'));
    const manager = new LocalShadowManager(root);
    let verdict = true;
    const approvalManager = new InMemoryApprovalManager({
      onRequest: (request) => {
        request.resolve(verdict ? { approved: true } : { approved: false, reason: 'denied' });
      },
    });
    const approval = new ApprovalService({ approvalManager });
    const runner = createShadowCiRunner({ workspaceRoot: root, approval, manager });
    const patch = { file: 'packages/agent/src/capabilities/x.ts', contents: 'export const x = 1;\n' };
    try {
      const ok = await runner.validate(patch);
      expect(ok).toMatchObject({ ok: true, passed: 5, total: 5, diff: '+export const x = 1;' });
      expect(manager.worktrees.size).toBe(0);

      manager.result = failing;
      expect(await runner.land(patch)).toMatchObject({ ok: false, error: 'Shadow CI failed' });
      expect(manager.worktrees.size).toBe(0);

      manager.result = passing;
      expect(await runner.land(patch)).toMatchObject({ ok: true, passed: 5, total: 5 });
      expect(manager.worktrees.size).toBe(0);

      verdict = false;
      expect(await runner.land(patch)).toMatchObject({ ok: false, error: 'Approval denied' });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
