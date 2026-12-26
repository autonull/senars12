// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADAPTIVE_TOOL_NAMES } from '@senars/agent/capabilities';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { AdaptiveRuntime } from '../../src/server/backends/adaptive-runtime';
import { startUI } from '../../src/server/index';

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  const send = (frame: Record<string, unknown>) => ws.send(JSON.stringify(frame));
  return { ws, frames, send };
};

const waitFor = async (predicate: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 10));
  }
};

const p7Frames = [
  'learning.feedback',
  'learning.proposals',
  'learning.decide',
  'delegation.roles',
  'delegation.list',
  'delegation.dispatch',
  'cognition.metta.eval',
  'cognition.nal.transform',
  'governance.budget',
  'governance.decisions',
];

describe('P7 exceedance frames and independent capability guards', () => {
  it('guards all P7 frames when capabilities are off', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p7-off-'));
    const backend = new AdaptiveRuntime({ root });
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames, send } = await connect(server.address().port);
      const payloads: Record<string, Record<string, unknown>> = {
        'learning.feedback': { rating: 'down' },
        'learning.decide': { id: 'prop-1', decision: 'reject' },
        'delegation.dispatch': { role: 'researcher', task: 'check' },
        'cognition.metta.eval': { query: '(+ 2 3)' },
        'cognition.nal.transform': { premises: ['<a --> b>', '<b --> c>'] },
      };
      for (const type of p7Frames) send({ type, ...payloads[type] });
      await waitFor(() => frames.filter((f) => f.type === 'server.error').length >= p7Frames.length);
      const errors = frames.filter((f) => f.type === 'server.error');
      expect(errors.length).toBe(p7Frames.length);
      expect(errors.map((f) => f.code), JSON.stringify(errors)).toEqual(p7Frames.map(() => 'not_available'));
      expect(backend.capabilities.supports).toMatchObject({
        learning: false, delegation: false, cognition: false, governance: false,
      });
      ws.close();
    } finally {
      await server.close();
      backend.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });

  it('serves learning, delegation, cognition and governance with bounded side effects', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p7-on-'));
    const backend = new AdaptiveRuntime({
      root,
      config: {
        learning: { enabled: true },
        delegation: { enabled: true, maxStepsPerChild: 2 },
        cognition: { enabled: true, mettaTool: true, nalTransformation: true },
        governance: { enabled: true, maxTokensPerRun: 10, maxStepsPerRun: 5 },
      },
      evaluateMetta: async (query) => (query === '(+ 2 3)' ? '5' : 'unknown'),
      generate: async (request) => {
        const isChild = request.messages.some((m) => String(m.content).includes('[RESEARCHER DELEGATION]'));
        if (isChild) {
          return {
            toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'delegated evidence' } }],
            text: 'child done',
          };
        }
        if (request.messages.some((m) => String(m.content).includes('delegated evidence'))) {
          return { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] };
        }
        return {
          toolCalls: [{ name: 'delegate', args: { role: 'researcher', task: 'collect evidence' } }],
          text: 'delegating',
        };
      },
    });
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames, send } = await connect(server.address().port);
      send({ type: 'learning.feedback', rating: 'down', note: 'timeout config is too short' });
      await waitFor(() => frames.some((f) => f.type === 'learning.feedbackRecorded'));
      const recorded = frames.find((f) => f.type === 'learning.feedbackRecorded') as {
        proposal?: { id: string; kind: string };
      };
      expect(recorded.proposal).toMatchObject({ kind: 'config' });
      send({ type: 'learning.decide', id: recorded.proposal!.id, decision: 'reject' });
      await waitFor(() => frames.some((f) => f.type === 'learning.decided'));
      expect((frames.find((f) => f.type === 'learning.decided') as { proposal: { status: string } }).proposal.status)
        .toBe('rejected');

      send({ type: 'cognition.metta.eval', query: '(+ 2 3)' });
      send({ type: 'cognition.nal.transform', premises: ['<bird --> animal> (0.9, 0.8)', '<animal --> living> (0.8, 0.9)'] });
      await waitFor(() => frames.some((f) => f.type === 'cognition.mettaEvaluated') &&
        frames.some((f) => f.type === 'cognition.nalTransformed'));
      expect(frames.find((f) => f.type === 'cognition.mettaEvaluated')).toMatchObject({ result: '5' });
      expect(frames.find((f) => f.type === 'cognition.nalTransformed')).toMatchObject({
        result: { derived: '<bird-->living>', rule: 'deduce' },
      });

      send({ type: 'cognition.nal.transform', premises: ['bad', 'also bad'] });
      await waitFor(() => frames.some((f) => f.type === 'server.error' && f.code === 'invalid_message'));
      send({ type: 'cognition.metta.eval', query: '(+ 2 3)' });
      await waitFor(() => frames.filter((f) => f.type === 'cognition.mettaEvaluated').length === 2);

      send({ type: 'chat.user', content: 'start mission' });
      await waitFor(() => frames.some((f) => f.type === 'agent.runs' &&
        (f.runs as { parentId?: string; role?: string }[]).some((r) => r.parentId && r.role === 'researcher')));
      const runs = (frames.filter((f) => f.type === 'agent.runs').at(-1) as {
        runs: { id: string; parentId?: string; children?: string[]; role?: string; budget?: { usedSteps: number } }[];
      }).runs;
      const child = runs.find((r) => r.parentId)!;
      const parent = runs.find((r) => r.children?.includes(child.id))!;
      expect(child.role).toBe('researcher');
      expect(parent.children).toContain(child.id);
      expect(child.budget?.usedSteps).toBeGreaterThan(0);

      send({ type: 'delegation.list' });
      await waitFor(() => frames.some((f) => f.type === 'delegation.listed'));
      expect((frames.find((f) => f.type === 'delegation.listed') as { delegations: unknown[] }).delegations.length)
        .toBeGreaterThan(0);

      send({ type: 'governance.budget', runId: child.id });
      await waitFor(() => frames.some((f) => f.type === 'governance.budgeted'));
      expect(frames.find((f) => f.type === 'governance.budgeted')).toMatchObject({ runId: child.id });
      send({ type: 'governance.decisions' });
      await waitFor(() => frames.some((f) => f.type === 'governance.decisionsListed'));
      expect(Array.isArray((frames.find((f) => f.type === 'governance.decisionsListed') as { decisions: unknown[] }).decisions))
        .toBe(true);
      ws.close();
    } finally {
      await server.close();
      backend.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });
});
