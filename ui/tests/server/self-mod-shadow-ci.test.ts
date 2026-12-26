// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { AdaptiveRuntime } from '../../src/server/backends/adaptive-runtime';
import type { ShadowCiRunner } from '../../src/server/backends/shadow-self-mod';
import { startUI } from '../../src/server/index';

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames, send: (frame: Record<string, unknown>) => ws.send(JSON.stringify(frame)) };
};

const waitFor = async (predicate: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 10));
  }
};

describe('Stage C shadow-CI self-modification', () => {
  it('guards selfmod frames when the capability is off', async () => {
    const backend = new AdaptiveRuntime();
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames, send } = await connect(server.address().port);
      send({ type: 'selfmod.status' });
      send({ type: 'selfmod.propose', patch: { file: 'packages/agent/src/capabilities/x.ts', contents: 'export const x = 1;' } });
      await waitFor(() => frames.filter((f) => f.type === 'server.error').length >= 2);
      expect(frames.filter((f) => f.type === 'server.error').map((f) => f.code)).toEqual(['not_available', 'not_available']);
      expect(backend.capabilities.supports.selfMod).toBeFalsy();
      ws.close();
    } finally {
      await server.close();
      backend.dispose();
    }
  });

  it('validates patches in shadow CI and lands only approved passing proposals', async () => {
    const validated: string[] = [];
    const landed: string[] = [];
    let pass = true;
    const runner: ShadowCiRunner = {
      allowedPaths: ['packages/agent/src/capabilities/'],
      validate: async (patch) => {
        validated.push(patch.file);
        return { ok: pass, passed: pass ? 3 : 2, total: 3, diff: `+${patch.contents}`, ...(pass ? {} : { error: 'Shadow CI failed' }) };
      },
      land: async (patch) => {
        landed.push(patch.file);
        return { ok: pass, passed: pass ? 3 : 2, total: 3, diff: `+${patch.contents}`, ...(pass ? {} : { error: 'Shadow CI failed' }) };
      },
    };
    const backend = new AdaptiveRuntime({
      config: { learning: { enabled: true } },
      shadowCi: runner,
    });
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames, send } = await connect(server.address().port);
      send({ type: 'selfmod.status' });
      await waitFor(() => frames.some((f) => f.type === 'selfmod.statusListed'));
      expect(frames.find((f) => f.type === 'selfmod.statusListed')).toMatchObject({
        enabled: true, allowedPaths: ['packages/agent/src/capabilities/'],
      });

      const patch = { file: 'packages/agent/src/capabilities/patch.ts', contents: 'export const patch = 1;\n' };
      send({ type: 'selfmod.propose', patch, rationale: 'bounded improvement' });
      await waitFor(() => frames.some((f) => f.type === 'selfmod.proposed'));
      const proposal = (frames.find((f) => f.type === 'selfmod.proposed') as { proposal: { id: string; shadow: { ok: boolean }; patch: unknown } }).proposal;
      expect(validated).toEqual([patch.file]);
      expect(proposal.shadow.ok).toBe(true);
      expect(proposal.patch).toEqual(patch);

      pass = false;
      send({ type: 'learning.decide', id: proposal.id, decision: 'apply' });
      await waitFor(() => frames.some((f) => f.type === 'learning.decided'));
      expect(landed).toEqual([patch.file]);
      expect((frames.filter((f) => f.type === 'learning.decided').at(-1) as { proposal: { status: string; shadow: { ok: boolean } } }).proposal)
        .toMatchObject({ status: 'proposed', shadow: { ok: false } });
      expect(backend.activity().some((e) => e.message.includes('Shadow CI rejected'))).toBe(true);

      pass = true;
      send({ type: 'learning.decide', id: proposal.id, decision: 'apply' });
      await waitFor(() => frames.filter((f) => f.type === 'learning.decided').some((f) =>
        (f as { proposal?: { status?: string } }).proposal?.status === 'applied'));
      expect(landed).toEqual([patch.file, patch.file]);
      ws.close();
    } finally {
      await server.close();
      backend.dispose();
    }
  });
});
