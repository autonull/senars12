// @vitest-environment node
import { ADAPTIVE_TOOL_NAMES } from '@senars/agent/capabilities';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { AdaptiveRuntime } from '../../src/server/backends/adaptive-runtime';
import { startUI } from '../../src/server/index';

const waitFor = async (predicate: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 10));
  }
};

describe('F7 provider spend telemetry', () => {
  it('accumulates calls, tokens, latency and backup attribution across model turns', async () => {
    let clock = 1_000;
    const runtime = new AdaptiveRuntime({
      now: () => clock,
      provider: 'mock-primary',
      model: 'mock-1',
      maxLoopIterations: 1,
      config: { channels: { enabled: false, slowStepDelayMs: 10_000 } },
      generate: async (request) => {
        clock += 40;
        if (request.messages.some((m) => String(m.content).includes('refuse me'))) {
          return { text: "I'm sorry, I can't help with that" };
        }
        return {
          usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
          toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }],
        };
      },
      resilience: {
        backupProvider: 'mock-backup',
        backupModel: 'backup-1',
        backup: async () => {
          clock += 25;
          return {
            usage: { inputTokens: 5, outputTokens: 3, totalTokens: 8 },
            toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'backup answer' } }],
          };
        },
      },
    });
    try {
      await runtime.chat('refuse me', () => {});
      expect(runtime.status().spend).toMatchObject({
        calls: 2, tokens: 8, inputTokens: 5, outputTokens: 3,
        latencyMs: 65, lastLatencyMs: 25, backupCalls: 1, failures: 0,
        provider: 'mock-backup', model: 'backup-1',
      });

      const failing = new AdaptiveRuntime({
        now: () => clock,
        generate: async () => { throw new Error('offline'); },
      });
      try {
        await expect(failing.chat('hello', () => {})).rejects.toThrow('offline');
        expect(failing.status().spend).toMatchObject({ calls: 1, failures: 1, provider: 'primary' });
      } finally {
        failing.dispose();
      }
    } finally {
      runtime.dispose();
    }
  });

  it('publishes spend on agent.status over WS', async () => {
    const runtime = new AdaptiveRuntime({
      provider: 'scripted',
      model: 'scripted-1',
      generate: async () => ({
        usage: { inputTokens: 3, outputTokens: 4, totalTokens: 7 },
        toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }],
      }),
    });
    const server = await startUI(undefined, { port: 0, backends: [runtime], activeBackendId: 'adaptive' });
    try {
      const ws = new WebSocket(`ws://localhost:${server.address().port}`);
      const frames: Record<string, unknown>[] = [];
      ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
      await new Promise<void>((resolve, reject) => {
        ws.once('open', () => resolve());
        ws.once('error', reject);
      });
      ws.send(JSON.stringify({ type: 'chat.user', content: 'hello' }));
      await waitFor(() => frames.some((f) => f.type === 'agent.status' &&
        (f.status as { spend?: { calls?: number } } | undefined)?.spend?.calls === 1));
      const status = frames.filter((f) => f.type === 'agent.status').at(-1)?.status as
        { spend: { calls: number; tokens: number; provider: string; model: string } };
      expect(status.spend).toMatchObject({ calls: 1, tokens: 7, provider: 'scripted', model: 'scripted-1' });
      ws.close();
    } finally {
      await server.close();
      runtime.dispose();
    }
  });
});
