import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApprovalService } from '@senars/agent/ApprovalService';
import { ToolManager } from '@senars/tools/impls/tool-registry';
import { ShadowWorktreeManager, type TestRunResult } from '@senars/tools/adapters/shadow-worktree';
import { registerToolTool } from '@senars/tools/adapters/self/register-tool';

class LocalShadowWorktreeManager extends ShadowWorktreeManager {
  readonly #worktrees = new Map<string, string>();
  constructor(private readonly root: string) {
    super(root);
  }
  override async createWorktree(id: string): Promise<string> {
    const dir = join(this.root, '.shadow', id);
    this.#worktrees.set(id, dir);
    return dir;
  }
  override getWorktreePath(id: string): string | undefined {
    return this.#worktrees.get(id);
  }
  override async cleanupWorktree(id: string): Promise<void> {
    this.#worktrees.delete(id);
  }
  override async runTestsInWorktree(): Promise<TestRunResult> {
    return { success: true, testPassed: true, typecheckPassed: true, lintPassed: true, passed: 1, failed: 0, total: 1 };
  }
  override async getDiff(): Promise<string> {
    return '+ tool code';
  }
}

const DOUBLE_CODE = `export const component = {
  name: 'double',
  description: 'Double a number in the bounded sandbox',
  parameters: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'], additionalProperties: false },
  run: async (input) => ({ value: input.n * 2 }),
};`;

describe('register_tool compiles and activates (P2)', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'senars-shadow-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('compiles shadow-validated code and registers an executable tool', async () => {
    const toolManager = new ToolManager();
    const registered = registerToolTool({
      deps: { nar: { getExecution: () => undefined }, toolManager },
      shadowManager: new LocalShadowWorktreeManager(root),
      worktreeId: 'session',
    });
    const outcome = await registered.execute!(
      { toolName: 'double', toolCode: DOUBLE_CODE, schema: {}, description: 'Double a number' },
      { toolCallId: 'call-1', messages: [] } as never
    );
    expect(outcome).toMatchObject({ success: true, registered: true, toolName: 'double' });
    expect(toolManager.get('double')).toBeDefined();
    const result = await toolManager.execute('double', { n: 21 });
    expect(result).toMatchObject({ success: true, content: { value: 42 } });
  });

  it('refuses invalid code and leaves the registry unchanged', async () => {
    const toolManager = new ToolManager();
    const registered = registerToolTool({
      deps: { nar: { getExecution: () => undefined }, toolManager },
      shadowManager: new LocalShadowWorktreeManager(root),
      worktreeId: 'session',
    });
    const outcome = await registered.execute!(
      { toolName: 'bad', toolCode: 'export const component = { parameters: { type: "array" } };', schema: {}, description: 'Bad' },
      { toolCallId: 'call-2', messages: [] } as never
    );
    expect(outcome).toMatchObject({ success: false });
    expect(toolManager.get('bad')).toBeUndefined();
  });

  it('requires approval when an ApprovalService is wired', async () => {
    const previous = process.env.SENARS_HEADLESS;
    process.env.SENARS_HEADLESS = '1';
    try {
      const toolManager = new ToolManager();
      const approval = new ApprovalService();
      const registered = registerToolTool({
        deps: { nar: { getExecution: () => undefined }, toolManager, approval },
        shadowManager: new LocalShadowWorktreeManager(root),
        worktreeId: 'session',
      });
      const outcome = await registered.execute!(
        { toolName: 'double', toolCode: DOUBLE_CODE, schema: {}, description: 'Double a number' },
        { toolCallId: 'call-3', messages: [] } as never
      );
      expect(outcome.success).toBe(false);
      expect(toolManager.get('double')).toBeUndefined();
    } finally {
      if (previous === undefined) delete process.env.SENARS_HEADLESS;
      else process.env.SENARS_HEADLESS = previous;
    }
  });
});
