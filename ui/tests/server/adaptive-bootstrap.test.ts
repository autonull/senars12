// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { ApprovalService, InMemoryApprovalManager } from '@senars/agent/ApprovalService';
import { AdaptiveRuntime } from '../../src/server/backends/adaptive-runtime';
import { startUI } from '../../src/server/index';

const waitFor = async (predicate: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 10));
  }
};

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, any>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames };
};

describe('P6 self-bootstrap over WS', () => {
  it('regenerates and executes send/nop/shell via agent.bootstrap', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p6-bootstrap-'));
    const manager = new InMemoryApprovalManager({
      onRequest: (request) => manager.resolveApproval(request.id, true),
    });
    const runtime = new AdaptiveRuntime({
      root,
      approval: new ApprovalService({ approvalManager: manager }),
      exec: async () => 'ok',
    });
    const server = await startUI(undefined, { port: 0, backends: [runtime], activeBackendId: 'adaptive' });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'agent.bootstrap' }));
      await waitFor(() => frames.some((f) => f.type === 'agent.bootstrapped'));
      const result = frames.find((f) => f.type === 'agent.bootstrapped')?.result;
      expect(result.generated).toEqual(['tools/send', 'tools/nop', 'tools/shell']);
      expect(result.executed).toEqual(['tools/send', 'tools/nop', 'tools/shell']);
      expect(result.errors).toEqual([]);
      expect(frames.some((f) => f.type === 'components.listed')).toBe(true);
      ws.close();
    } finally {
      await server.close();
      await rm(root, { recursive: true, force: true });
    }
  }, 20000);
});
