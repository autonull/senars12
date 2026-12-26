// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADAPTIVE_TOOL_NAMES } from '@senars/agent/capabilities';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { AdaptiveRuntime, type AdaptiveModelTurn } from '../../src/server/backends/adaptive-runtime';
import { startUI } from '../../src/server/index';

const waitFor = async (predicate: () => boolean | Promise<boolean>, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!(await predicate())) {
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

describe('P6 F9 checkpoints, replay and state diff', () => {
  it('captures checkpoints, diffs state and restores loop state without replaying side effects', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p6-replay-'));
    let clock = 1000;
    const turns: AdaptiveModelTurn[] = [
      { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'First' } }] },
      { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] },
    ];
    const runtime = new AdaptiveRuntime({
      root,
      now: () => clock,
      sleep: async (ms) => { clock += ms; },
      config: { channels: { enabled: true, slowStepDelayMs: 10 }, timing: { initWaitMs: 1000, defaultDelayMs: 0, errorRecoveryMs: 10 } },
      generate: async () => turns.shift() ?? { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] },
    });
    try {
      await runtime.ready;
      const ops = runtime.replay();
      expect(ops).toBeDefined();
      expect((await ops!.checkpoints()).length).toBeGreaterThan(0);
      await mkdir(join(root, 'memory'), { recursive: true });
      await writeFile(join(root, 'memory', 'topic.md'), 'A note', 'utf8');
      await runtime.chat('Do work', () => {});
      await waitFor(async () => (await ops!.checkpoints()).length > 1);
      const list = await ops!.checkpoints();
      expect(list.length).toBeGreaterThanOrEqual(2);
      const first = list.at(-1)!;
      const result = await ops!.replay({ checkpointId: first.id });
      expect(result.checkpoint.id).toBe(first.id);
      expect(result.diff.some((d) => d.path === 'experienceCount')).toBe(true);
      expect(result.timeline.length).toBeGreaterThan(0);
      expect(await ops!.restore(first.id)).toBe(true);
      expect(await ops!.restore('missing')).toBe(false);
    } finally {
      runtime.dispose();
      await rm(root, { recursive: true, force: true });
    }
  }, 20000);

  it('serves checkpoint frames over WS and guards missing replay capability', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p6-replay-ws-'));
    const runtime = new AdaptiveRuntime({ root });
    const server = await startUI(undefined, { port: 0, backends: [runtime], activeBackendId: 'adaptive' });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'agent.checkpoints' }));
      ws.send(JSON.stringify({ type: 'agent.replay' }));
      await waitFor(() => frames.some((f) => f.type === 'agent.checkpointsListed'));
      const listed = frames.find((f) => f.type === 'agent.checkpointsListed') as { checkpoints: { id: string }[] };
      ws.send(JSON.stringify({ type: 'agent.replay', checkpointId: listed.checkpoints[0].id }));
      await waitFor(() => frames.some((f) => f.type === 'agent.replayed'));
      ws.send(JSON.stringify({ type: 'agent.checkpoint.restore', checkpointId: listed.checkpoints[0].id }));
      await waitFor(() => frames.some((f) => f.type === 'agent.checkpoint.restored'));
      expect(frames.find((f) => f.type === 'agent.checkpoint.restored')?.ok).toBe(true);
      ws.close();
    } finally {
      await server.close();
      await rm(root, { recursive: true, force: true });
    }

    const bare = await startUI(undefined, { port: 0, backends: [new AdaptiveRuntime()], activeBackendId: 'adaptive' });
    try {
      const { ws, frames } = await connect(bare.address().port);
      ws.send(JSON.stringify({ type: 'agent.checkpoints' }));
      ws.send(JSON.stringify({ type: 'agent.replay' }));
      ws.send(JSON.stringify({ type: 'agent.checkpoint.restore', checkpointId: 'cp-1' }));
      await waitFor(() => frames.filter((f) => f.type === 'server.error').length >= 3);
      expect(frames.filter((f) => f.type === 'server.error').every((f) => f.code === 'not_available')).toBe(true);
      ws.close();
    } finally {
      await bare.close();
    }
  }, 20000);
});
