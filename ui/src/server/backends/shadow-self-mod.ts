import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import type { ApprovalService } from '@senars/agent/ApprovalService';
import type { ShadowCiResult, SourcePatch } from '@senars/protocol/index';
import {
  shadowChange,
  withShadowWorktree,
  type SelfToolsContext,
} from '@senars/tools/adapters/self/context';
import {
  ShadowWorktreeManager,
  type TestRunResult,
} from '@senars/tools/adapters/shadow-worktree';
import { errMsg } from '@senars/util/error';

export const DEFAULT_ALLOWED_SOURCE_PATHS = [
  'packages/agent/src/capabilities/',
  'packages/tools/src/adapters/',
] as const;
export const MAX_PATCH_CHARS = 4000;

export interface ShadowCiRunner {
  readonly allowedPaths: readonly string[];
  validate(patch: SourcePatch): Promise<ShadowCiResult>;
  land(patch: SourcePatch): Promise<ShadowCiResult>;
}

export interface ShadowCiRunnerOptions {
  readonly workspaceRoot: string;
  readonly approval?: ApprovalService;
  readonly allowedPaths?: readonly string[];
  readonly manager?: ShadowWorktreeManager;
}

export function assertSourcePatch(
  patch: SourcePatch,
  allowedPaths: readonly string[] = DEFAULT_ALLOWED_SOURCE_PATHS
): string | undefined {
  const { file, contents } = patch;
  if (!file || file.startsWith('/') || file.includes('\\') || file.split('/').includes('..')) {
    return `Patch path must be relative and contained: ${file}`;
  }
  if (!file.endsWith('.ts')) return 'Only TypeScript source patches are allowed';
  if (!allowedPaths.some((prefix) => file.startsWith(prefix))) {
    return `Patch path outside allowed roots: ${file}`;
  }
  if (contents.length > MAX_PATCH_CHARS) {
    return `Patch exceeds ${MAX_PATCH_CHARS} characters`;
  }
  return undefined;
}

const ciResult = (result: TestRunResult, error?: string): ShadowCiResult => ({
  ok: result.success && !error,
  passed: result.passed,
  failed: result.failed,
  total: result.total,
  typecheckPassed: result.typecheckPassed,
  lintPassed: result.lintPassed,
  ...(error || result.success ? {} : { error: 'Shadow CI failed' }),
  ...(error ? { error } : {}),
});

/** Bounded source-level self-modification through the existing shadow worktree + CI boundary. */
export function createShadowCiRunner(options: ShadowCiRunnerOptions): ShadowCiRunner {
  const manager = options.manager ?? new ShadowWorktreeManager(options.workspaceRoot);
  const allowedPaths = [...(options.allowedPaths ?? DEFAULT_ALLOWED_SOURCE_PATHS)];
  const ctx: SelfToolsContext = {
    deps: { workspaceRoot: options.workspaceRoot, approval: options.approval },
    shadowManager: manager,
    worktreeId: 'selfmod',
  };
  const writePatch = (patch: SourcePatch) => async (session: { readonly path: string }) => {
    const target = resolve(session.path, patch.file);
    if (relative(session.path, target).split(sep).includes('..')) {
      return { ok: false as const, error: `Patch path escaped worktree: ${patch.file}` };
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, patch.contents, 'utf8');
    return { ok: true as const, value: undefined };
  };

  return {
    allowedPaths,
    async validate(patch) {
      const invalid = assertSourcePatch(patch, allowedPaths);
      if (invalid) return { ok: false, error: invalid };
      try {
        const outcome = await withShadowWorktree<ShadowCiResult>(ctx, 'validate', undefined, async (session) => {
          const applied = await writePatch(patch)(session);
          if (!applied.ok) return { ok: false, error: applied.error };
          const testResult = await manager.runTestsInWorktree(session.path);
          const diff = await manager.getDiff(session.path);
          return { ...ciResult(testResult), diff };
        });
        return outcome.ok ? outcome.value : { ok: false, error: outcome.error };
      } catch (error) {
        return { ok: false, error: errMsg(error) };
      }
    },
    async land(patch) {
      const invalid = assertSourcePatch(patch, allowedPaths);
      if (invalid) return { ok: false, error: invalid };
      if (!options.approval) return { ok: false, error: 'selfmod.apply: no approval gate configured' };
      const outcome = await shadowChange(ctx, 'land', undefined, {
        ...patch,
        apply: writePatch(patch),
        validationError: 'Shadow CI failed',
        approval: 'selfmod.apply',
        merge: true,
      });
      return outcome.success
        ? { ...ciResult(outcome.testResult), ok: true, diff: outcome.diff }
        : {
            ...ciResult(outcome.testResult ?? ({} as TestRunResult)),
            ok: false,
            error: outcome.error,
          };
    },
  };
}
