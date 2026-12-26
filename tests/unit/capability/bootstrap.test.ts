import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApprovalService, InMemoryApprovalManager } from '@senars/agent/ApprovalService';
import {
  bootstrapWorkspace,
  ComponentWorkspace,
} from '@senars/agent/capabilities';

describe('self-bootstrap (P6)', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'senars-bootstrap-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('regenerates send/nop/shell components and executes all three with explicit capabilities', async () => {
    const sent: string[] = [];
    const executed: string[][] = [];
    const manager = new InMemoryApprovalManager({
      onRequest: (request) => manager.resolveApproval(request.id, true),
    });
    const ws = new ComponentWorkspace(root, {
      bridge: {
        workspaceRoot: root,
        approval: new ApprovalService({ approvalManager: manager }),
        send: async (message) => { sent.push(message); return { ok: true }; },
        exec: async (command, args) => { executed.push([command, ...args]); return 'ok'; },
      },
    });

    const result = await bootstrapWorkspace(ws);
    expect(result.generated).toEqual(['tools/send', 'tools/nop', 'tools/shell']);
    expect(result.errors).toEqual([]);
    expect(result.executed).toEqual(['tools/send', 'tools/nop', 'tools/shell']);
    expect(sent).toEqual(['bootstrap']);
    expect(executed[0]?.[0]).toBe('node');

    const snapshot = await ws.scan();
    expect(snapshot.errors).toEqual([]);
    expect(snapshot.components.map((c) => c.id)).toEqual(['tools/nop', 'tools/send', 'tools/shell']);
    expect(snapshot.components.find((c) => c.name === 'shell')?.declaredCapabilities).toEqual(['exec']);
    expect(snapshot.components.find((c) => c.name === 'nop')?.declaredCapabilities).toEqual([]);
  });

  it('reports unapproved exec as an execution error without breaking other tools', async () => {
    const ws = new ComponentWorkspace(root, {
      bridge: { workspaceRoot: root, send: async () => ({ ok: true }) },
    });
    const result = await bootstrapWorkspace(ws);
    expect(result.executed).toEqual(['tools/send', 'tools/nop']);
    expect(result.errors.some((e) => e.includes('tools/shell'))).toBe(true);
    expect(result.results['tools/shell']?.ok).toBe(false);
  });
});
