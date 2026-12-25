import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApprovalService, InMemoryApprovalManager, type ApprovalRequest } from '@senars/agent/ApprovalService';
import {
  ComponentWorkspace,
  createWorkspaceBridge,
  createWorkspaceExec,
} from '@senars/agent/capabilities';

const ECHO_V1 = `export const component = {
  name: 'echo',
  description: 'Echo text with a timestamp',
  parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false },
  capabilities: ['now'],
  run: async (input, ctx) => ({ text: input.text, at: await ctx.now() }),
};`;

const ECHO_V2 = `export const component = {
  name: 'echo',
  description: 'Echo text v2',
  parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false },
  run: async (input) => ({ text: input.text.toUpperCase() }),
};`;

describe('ComponentWorkspace (P2)', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'senars-ws-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('discovers, validates, compiles, activates and snapshots a tool', async () => {
    const ws = new ComponentWorkspace(root);
    await ws.write('tools', 'echo', ECHO_V1);
    const snapshot = await ws.scan();
    expect(snapshot.errors).toEqual([]);
    expect(snapshot.components).toHaveLength(1);
    expect(snapshot.components[0]).toMatchObject({
      id: 'tools/echo', enabled: true, version: 1, description: 'Echo text with a timestamp',
    });
    expect(snapshot.tools).toHaveLength(1);
    const result = await snapshot.tools[0]!.execute({ text: 'hi' });
    expect(result).toMatchObject({ text: 'hi', at: expect.any(Number) });
  });

  it('tracks version history, diffs, and rolls back', async () => {
    const ws = new ComponentWorkspace(root);
    await ws.write('tools', 'echo', ECHO_V1);
    await ws.write('tools', 'echo', ECHO_V2);
    const diff = await ws.diff('tools/echo');
    expect(diff.previous).toBe(ECHO_V1);
    expect(diff.current).toBe(ECHO_V2);
    expect((await ws.scan()).components[0]?.version).toBe(2);
    await ws.rollback('tools/echo', 1);
    expect(await readFile(join(root, 'tools', 'echo.ts'), 'utf8')).toBe(ECHO_V1);
    expect((await ws.scan()).components[0]?.error).toBeUndefined();
  });

  it('honors enable/disable and underscore exclusion', async () => {
    const ws = new ComponentWorkspace(root);
    await ws.write('tools', 'echo', ECHO_V1);
    await writeFile(join(root, 'tools', '_draft.ts'), 'export const component = {};');
    await ws.setEnabled('tools/echo', false);
    const snapshot = await ws.scan();
    expect(snapshot.components.map((c) => c.id)).toEqual(['tools/echo']);
    expect(snapshot.tools).toEqual([]);
    expect(await ws.test('tools/echo', { text: 'direct' })).toMatchObject({ value: { text: 'direct' } });
  });

  it('isolates broken components and denies undeclared capabilities', async () => {
    const ws = new ComponentWorkspace(root);
    await ws.write('tools', 'echo', ECHO_V1);
    await ws.write('tools', 'bad', `export const component = { description: 'x'.repeat(600), parameters: { type: 'object', properties: {} }, run: async () => 1 };`);
    await ws.write('tools', 'schema', `export const component = {
      description: 'Bad schema',
      parameters: { type: 'array' },
      run: async () => 1,
    };`);
    await ws.write('tools', 'escape', `export const component = {
      description: 'Attempts undeclared file read',
      parameters: { type: 'object', properties: {} },
      run: async (input, ctx) => ctx.readFile('secret.txt'),
    };`);
    const snapshot = await ws.scan();
    expect(snapshot.errors.map((e) => e.id)).toEqual(['tools/bad', 'tools/schema']);
    expect(snapshot.tools.map((t) => t.name).sort()).toEqual(['echo', 'escape']);
    await expect(ws.test('tools/escape')).rejects.toThrow(/not granted|readFile/);
  });

  it('contains bridge file operations inside the workspace root', async () => {
    const bridge = createWorkspaceBridge({ workspaceRoot: root });
    await bridge.writeFile?.('memory/note.md', 'remember');
    expect(await bridge.readFile?.('memory/note.md')).toBe('remember');
    await expect(bridge.readFile?.('../outside.txt')).rejects.toThrow(/not granted|path-escape/);
  });

  it('gates high-risk exec behind approval and denies when absent', async () => {
    let calls = 0;
    const exec = async () => { calls++; return 'ran'; };
    const closed = createWorkspaceBridge({ workspaceRoot: root, exec });
    await expect(closed.exec?.('node', ['-v'])).rejects.toThrow(/Capability 'exec' is not granted/);
    expect(calls).toBe(0);

    const seen: ApprovalRequest[] = [];
    let approve = false;
    const manager = new InMemoryApprovalManager({
      onRequest: (request) => {
        seen.push(request);
        manager.resolveApproval(request.id, approve, approve ? undefined : 'denied');
      },
    });
    const approval = new ApprovalService({ approvalManager: manager });
    const gated = createWorkspaceBridge({ workspaceRoot: root, exec, approval });
    await expect(gated.exec?.('node', ['-v'])).rejects.toThrow(/Capability 'exec' is not granted/);
    expect(calls).toBe(0);
    expect(seen[0]?.metadata).toMatchObject({ action: 'exec', risk: 'high' });
    expect(seen[0]?.request).toContain('node');

    approve = true;
    expect(await gated.exec?.('node', ['-v'])).toBe('ran');
    expect(calls).toBe(1);
  });

  it('executes workspace-scoped commands only after approval', async () => {
    const seen: ApprovalRequest[] = [];
    const manager = new InMemoryApprovalManager({
      onRequest: (request) => {
        seen.push(request);
        manager.resolveApproval(request.id, true);
      },
    });
    const bridge = createWorkspaceBridge({
      workspaceRoot: root,
      approval: new ApprovalService({ approvalManager: manager }),
      exec: createWorkspaceExec({ workspaceRoot: root }),
    });
    const output = await bridge.exec?.('node', ['-e', 'process.stdout.write("ok")']);
    expect(output).toBe('ok');
    expect(seen).toHaveLength(1);
    await expect(bridge.exec?.('/bin/sh', ['-c', 'echo bad'])).rejects.toThrow(/Capability 'exec' is not granted/);
  });
});
