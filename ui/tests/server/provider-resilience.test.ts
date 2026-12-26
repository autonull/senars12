// @vitest-environment node
import { BackupError, LMWatchdogError } from '@senars/lm';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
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
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames };
};

describe('P5 provider resilience integration', () => {
  it('routes watchdog timeout and refusal to backup, reporting backup status', async () => {
    let backupCalls = 0;
    const emitted: string[] = [];
    const runtime = new AdaptiveRuntime({
      config: { channels: { enabled: false, slowStepDelayMs: 10_000 } },
      maxLoopIterations: 2,
      generate: async () => new Promise(() => {}),
      resilience: {
        backupProvider: 'mock-backup',
        backupModel: 'backup-1',
        timeouts: { firstTokenMs: 20, stallMs: 50, totalMs: 500 },
        backup: async () => ({
          toolCalls: [{ name: ++backupCalls === 1 ? 'send' : 'nop', args: { message: 'from backup' } }],
        }),
      },
    });
    runtime.onEmit((chunk) => emitted.push(chunk));
    try {
      await runtime.chat('start', () => {});
      expect(emitted).toEqual(['from backup']);
      expect(runtime.status().resilience).toMatchObject({
        backupConfigured: true,
        usedBackup: true,
        lastBackupReason: 'error',
        toolChoice: 'required',
      });
      expect(runtime.activity().some((e) => e.message === 'Backup model used: error')).toBe(true);
    } finally {
      runtime.dispose();
    }
  }, 15000);

  it('classifies refusal to backup and preserves primary error on double failure', async () => {
    let refusalCalls = 0;
    const refusal = new AdaptiveRuntime({
      config: { channels: { enabled: false, slowStepDelayMs: 10_000 } },
      maxLoopIterations: 2,
      generate: async () => ({ text: "I'm sorry, I can't help with that" }),
      resilience: {
        backup: async () => ({
          toolCalls: [{ name: ++refusalCalls === 1 ? 'send' : 'nop', args: { message: 'backup answer' } }],
        }),
      },
    });
    const emitted: string[] = [];
    refusal.onEmit((chunk) => emitted.push(chunk));
    try {
      await refusal.chat('start', () => {});
      expect(emitted).toEqual(['backup answer']);
      expect(refusal.status().resilience).toMatchObject({ usedBackup: true, lastBackupReason: 'refusal' });
    } finally {
      refusal.dispose();
    }

    const primaryError = new Error('primary down');
    const double = new AdaptiveRuntime({
      generate: async () => { throw primaryError; },
      resilience: {
        backup: async () => { throw new Error('backup down'); },
      },
    });
    try {
      await expect(double.chat('start', () => {})).rejects.toMatchObject({
        name: 'BackupError',
        primaryError,
      });
    } finally {
      double.dispose();
    }
  }, 15000);

  it('publishes and validates lm resilience config over WS', async () => {
    const backend = createAdaptiveBackend();
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames } = await connect(server.address().port);
      const initial = frames.find((f) => f.type === 'config.schema') as
        | { data: Record<string, { value: unknown; category?: string }> }
        | undefined;
      expect(initial?.data['lm.backupModel']).toMatchObject({ value: '', category: 'llm' });
      expect(initial?.data['lm.timeouts.firstTokenMs']).toMatchObject({ value: 30_000 });
      expect(initial?.data['lm.toolChoice']).toMatchObject({ value: 'required' });

      ws.send(JSON.stringify({ type: 'config.set', key: 'lm.backupModel', value: 'backup-model-1' }));
      ws.send(JSON.stringify({ type: 'config.set', key: 'lm.toolChoice', value: 'auto' }));
      await waitFor(() => {
        const updates = frames.filter((f) => f.type === 'config.schema') as
          | { data: Record<string, { value: unknown }> }[];
        return updates.some((u) => u.data['lm.backupModel']?.value === 'backup-model-1') &&
          updates.some((u) => u.data['lm.toolChoice']?.value === 'auto');
      });

      ws.send(JSON.stringify({ type: 'config.set', key: 'lm.toolChoice', value: 'invalid' }));
      await waitFor(() => frames.some((f) => f.type === 'server.error' && f.code === 'invalid_message'));
      expect(frames.find((f) => f.type === 'server.error')).toMatchObject({
        code: 'invalid_message',
        context: { key: 'lm.toolChoice' },
      });
      ws.close();
    } finally {
      await server.close();
    }
  }, 15000);

  it('exports watchdog and backup primitives from @senars/lm', () => {
    expect(LMWatchdogError).toBeTypeOf('function');
    expect(BackupError).toBeTypeOf('function');
  });
});
