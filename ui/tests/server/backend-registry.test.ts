// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ApprovalService, InMemoryApprovalManager, type ApprovalRequest } from '@senars/agent/ApprovalService';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
import { createNarBackend } from '../../src/server/backends/nar';
import { BackendRegistry, BackendUnavailableError } from '../../src/server/backends/registry';
import { startUI } from '../../src/server/index';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';

describe('AgentBackend registry (G1)', () => {
  it('reports capability differences between NAR and Adaptive backends', () => {
    const nar = createNarBackend(
      {
        capabilities: () => ({
          engine: 'nar',
          supports: { chat: true, beliefs: true, drives: false, skills: false, ltm: false, rlfp: false, selfReasoning: false, autonomyLoop: false },
        }),
        on: () => () => {},
      } as unknown as Parameters<typeof createNarBackend>[0],
      () => undefined
    );
    const adaptive = createAdaptiveBackend();
    const registry = new BackendRegistry([nar, adaptive], 'adaptive');

    expect(registry.has('beliefs', nar)).toBe(true);
    expect(registry.has('projection', nar)).toBe(true);
    expect(registry.has('adaptiveStatus', adaptive)).toBe(true);
    expect(registry.has('beliefs', adaptive)).toBe(false);
    expect(registry.has('projection', adaptive)).toBe(false);
    expect(() => registry.require('beliefs', adaptive)).toThrow(BackendUnavailableError);
    expect(registry.guardFrame('reasoning.ask')?.code).toBe('not_available');
    expect(registry.guardFrame('agent.status')).toBeUndefined();
    expect(registry.select('nar').id).toBe('nar');
    expect(registry.active()?.id).toBe('nar');
    nar.dispose();
  });

  it('serves Adaptive chat/status/activity over WS without NAR projection', async () => {
    const backend = createAdaptiveBackend();
    const server = await startUI(undefined, {
      port: 0,
      backends: [backend],
      activeBackendId: 'adaptive',
    });
    const ws = new WebSocket(`ws://localhost:${server.address().port}`);
    const frames: Record<string, unknown>[] = [];
    ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    ws.send(JSON.stringify({ type: 'agent.select', id: 'adaptive' }));
    ws.send(JSON.stringify({ type: 'chat.user', content: 'hello adaptive' }));
    ws.send(JSON.stringify({ type: 'cycle.step', seqId: 1 }));

    await new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('timed out waiting for frames')), 10000);
      const check = setInterval(() => {
        if (frames.some((f) => f.type === 'chat.agent.complete') && frames.some((f) => f.type === 'server.error')) {
          clearInterval(check);
          clearTimeout(deadline);
          resolve();
        }
      }, 20);
    });
    ws.close();
    await server.close();

    const status = frames.find((f) => f.type === 'agent.status') as
      | { status: { engine: string; state: string } }
      | undefined;
    expect(status?.status.engine).toBe('adaptive');
    expect(frames.some((f) => f.type === 'agent.activity')).toBe(true);
    expect(frames.some((f) => f.type === 'agent.runs')).toBe(true);
    expect(frames.some((f) => f.type === 'chat.agent.stream')).toBe(true);
    const complete = frames.find((f) => f.type === 'chat.agent.complete') as
      | { content: string }
      | undefined;
    expect(complete?.content).toBe('[adaptive skeleton] hello adaptive');
    const error = frames.find((f) => f.type === 'server.error') as
      | { code: string; context?: { capability?: string } }
      | undefined;
    expect(error?.code).toBe('not_available');
    expect(error?.context?.capability).toBe('control');
  }, 20000);

  it('serves components list, sandbox test, enable/disable and rollback over WS', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-ui-ws-'));
    try {
      const source = `export const component = {
        name: 'double',
        description: 'Double a number',
        parameters: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'], additionalProperties: false },
        run: async (input) => ({ value: input.n * 2 }),
      };`;
      await mkdir(join(root, 'tools'), { recursive: true });
      await writeFile(join(root, 'tools', 'double.ts'), source);
      const backend = createAdaptiveBackend({ workspaceRoot: root });
      const server = await startUI(undefined, {
        port: 0,
        backends: [backend],
        activeBackendId: 'adaptive',
      });
      const ws = new WebSocket(`ws://localhost:${server.address().port}`);
      const frames: Record<string, unknown>[] = [];
      ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
      await new Promise<void>((resolve, reject) => {
        ws.once('open', () => resolve());
        ws.once('error', reject);
      });

      const waitFor = (predicate: () => boolean): Promise<void> =>
        new Promise<void>((resolve, reject) => {
          const deadline = setTimeout(() => reject(new Error('timed out waiting for components frames')), 10000);
          const check = setInterval(() => {
            if (predicate()) {
              clearInterval(check);
              clearTimeout(deadline);
              resolve();
            }
          }, 20);
        });

      ws.send(JSON.stringify({ type: 'agent.select', id: 'adaptive' }));
      await waitFor(() => frames.some((f) => f.type === 'components.listed'));
      const listed = frames.find((f) => f.type === 'components.listed') as
        | { components: { id: string; enabled: boolean; version: number }[] }
        | undefined;
      expect(listed?.components[0]).toMatchObject({ id: 'tools/double', enabled: true, version: 0 });

      ws.send(JSON.stringify({ type: 'components.test', id: 'tools/double', input: { n: 21 } }));
      await waitFor(() => frames.some((f) => f.type === 'components.testResult'));
      const tested = frames.find((f) => f.type === 'components.testResult') as
        | { ok: boolean; value: unknown }
        | undefined;
      expect(tested).toMatchObject({ ok: true, value: { value: 42 } });

      ws.send(JSON.stringify({ type: 'components.setEnabled', id: 'tools/double', enabled: false }));
      await waitFor(() =>
        frames.some((f) =>
          f.type === 'components.listed' &&
          (f.components as { enabled: boolean }[] | undefined)?.[0]?.enabled === false
        )
      );
      ws.close();
      await server.close();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 20000);

  it('gates workspace exec capability behind ApprovalService', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-ui-exec-'));
    try {
      await mkdir(join(root, 'tools'), { recursive: true });
      await writeFile(
        join(root, 'tools', 'run.ts'),
        `export const component = {
          name: 'run',
          description: 'Run a command',
          capabilities: ['exec'],
          parameters: { type: 'object', properties: {}, additionalProperties: false },
          run: async (input, ctx) => ({ out: await ctx.exec('node', ['-e', 'console.log("ok")']) }),
        };`
      );
      const seen: ApprovalRequest[] = [];
      let approve = false;
      const manager = new InMemoryApprovalManager({
        onRequest: (request) => {
          seen.push(request);
          manager.resolveApproval(request.id, approve);
        },
      });
      const backend = createAdaptiveBackend({
        workspaceRoot: root,
        approval: new ApprovalService({ approvalManager: manager }),
      });
      const ops = backend.components();
      expect(ops).toBeDefined();
      expect(await ops?.test('tools/run', {})).toMatchObject({ ok: false });
      expect(seen[0]?.metadata).toMatchObject({ action: 'exec', risk: 'high' });
      approve = true;
      expect(await ops?.test('tools/run', {})).toMatchObject({ ok: true, value: { out: 'ok\n' } });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 20000);
});
