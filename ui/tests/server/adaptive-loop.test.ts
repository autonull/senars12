// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADAPTIVE_MESSAGES, ADAPTIVE_TOOL_NAMES } from '@senars/agent/capabilities';
import { WebSocket } from 'ws';
import { describe, expect, it, vi } from 'vitest';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
import { AdaptiveRuntime, type AdaptiveModelTurn } from '../../src/server/backends/adaptive-runtime';
import { createNarBackend } from '../../src/server/backends/nar';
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

describe('P4 adaptive loop, waits, runs and approvals', () => {
  it('delivers via send, enters durable slow wait, and wakes on observation without user-task reset', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p4-loop-'));
    let clock = 1000;
    const turns: AdaptiveModelTurn[] = [
      { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'Hello' } }] },
      { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] },
      { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'Woke on tick' } }] },
      { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] },
    ];
    const prompts: string[][] = [];
    const sent: string[] = [];
    let receiveCalls = 0;
    let runtime: AdaptiveRuntime | undefined;
    try {
      runtime = new AdaptiveRuntime({
        root,
        now: () => clock,
        sleep: async (ms) => { clock += ms; },
        config: { channels: { enabled: true, slowStepDelayMs: 10 } },
        channels: [{
          name: 'alpha',
          description: 'test channel',
          receive: async () => (++receiveCalls >= 2 ? { message: 'tick', user_task: false } : null),
          send: async (message) => { sent.push(String(message.content)); return { ok: true }; },
        }],
        generate: async (request) => {
          prompts.push(request.messages.map((m) => String(m.content)));
          return turns.shift() ?? { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] };
        },
      });
      await runtime.ready;
      const emitted: string[] = [];
      runtime.onEmit((chunk) => emitted.push(chunk));
      const result = await runtime.chat('start', () => {});
      expect(result).toBe('Hello');
      expect(runtime.status().state).toBe('waiting');
      expect(runtime.runs()[0]?.status).toBe('waiting');
      expect(prompts[0]?.at(-1)).toBe(ADAPTIVE_MESSAGES.currentTaskContinuation);
      const initialLoopState = JSON.parse(await readFile(join(root, 'loop_state.json'), 'utf8')) as {
        post_task_mode: boolean;
        autonomous_steps: number;
        new_burst: boolean;
      };
      expect(initialLoopState).toMatchObject({ post_task_mode: true, autonomous_steps: 0, new_burst: true });

      await waitFor(() => sent.includes('Woke on tick'));
      expect(prompts[2]?.at(-1)).toBe(ADAPTIVE_MESSAGES.taskCompletedSelection);
      expect(emitted).toEqual(['Hello', 'Woke on tick']);
      const loopState = JSON.parse(await readFile(join(root, 'loop_state.json'), 'utf8')) as {
        post_task_mode: boolean;
      };
      expect(loopState.post_task_mode).toBe(true);
      const deadline = Date.now() + 5000;
      let hasTick = false;
      while (!hasTick && Date.now() < deadline) {
        const experience = JSON.parse(await readFile(join(root, 'experience.json'), 'utf8')) as { content: unknown }[];
        hasTick = experience.some((m) => m.content === 'tick');
        if (!hasTick) await new Promise((r) => setTimeout(r, 10));
      }
      expect(hasTick, await readFile(join(root, 'experience.json'), 'utf8')).toBe(true);
    } finally {
      runtime?.dispose();
      await rm(root, { recursive: true, force: true });
    }
  }, 15000);

  it('restores mode, pending input, memory and component state; never replays uncertain side effects', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p4-restart-'));
    let clock = 1000;
    try {
      await mkdir(join(root, 'tools'), { recursive: true });
      await mkdir(join(root, 'memory'), { recursive: true });
      await writeFile(join(root, 'memory', 'goal.md'), 'Remember the mission');
      await writeFile(
        join(root, 'tools', 'double.ts'),
        `export const component = { name: 'double', description: 'Double a number', parameters: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'], additionalProperties: false }, run: async (input) => ({ value: input.n * 2 }) };`
      );
      const first = new AdaptiveRuntime({
        root,
        now: () => clock,
        sleep: async () => {},
        config: { timing: { initWaitMs: 60_000, defaultDelayMs: 0, errorRecoveryMs: 1000 } },
        generate: async () => ({ toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] }),
      });
      await first.ready;
      await first.components()?.setEnabled('tools/double', false);
      await first.chat('mission start', () => {});
      await first.runControl(first.runs()[0]!.id, 'steer', 'follow-up');
      await writeFile(
        join(root, 'runs', 'run-interrupted.json'),
        JSON.stringify({ id: 'run-interrupted', title: 'Interrupted exec', status: 'running', createdAt: clock, updatedAt: clock, steps: 1 })
      );
      first.dispose();

      let generated = 0;
      const second = new AdaptiveRuntime({
        root,
        now: () => clock,
        sleep: async (ms) => { clock += ms; },
        config: { timing: { initWaitMs: 60_000, defaultDelayMs: 0, errorRecoveryMs: 1000 } },
        generate: async () => { generated++; return { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] }; },
      });
      try {
        await second.ready;
        expect(second.status().pendingInput).toContain('follow-up');
        expect(second.runs().find((r) => r.id === 'run-interrupted')).toMatchObject({
          status: 'waiting',
          uncertain: true,
        });
        expect((await second.memory()?.list())?.files.map((f) => f.path)).toContain('goal.md');
        expect((await second.components()?.list())?.components[0]?.enabled).toBe(false);
        expect(generated).toBe(0);
        expect(second.status().state).toBe('waiting');
      } finally {
        second.dispose();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 15000);

  it('truncates tool calls before execution and never delivers assistant text without a tool call', async () => {
    let clock = 1000;
    const prompts: string[][] = [];
    const emitted: string[] = [];
    let runtime: AdaptiveRuntime | undefined;
    try {
      runtime = new AdaptiveRuntime({
        now: () => clock,
        sleep: async (ms) => { clock += ms; },
        generate: async (request) => {
          prompts.push(request.messages.map((m) => String(m.content)));
          if (prompts.length === 1) {
            return {
              toolCalls: Array.from({ length: 12 }, (_, i) => ({
                name: ADAPTIVE_TOOL_NAMES.send,
                args: { message: `m${i}` },
              })),
            };
          }
          if (prompts.length === 2) return { text: 'undelivered-secret' };
          if (prompts.length === 3) return { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'visible' } }] };
          return { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] };
        },
      });
      await runtime.ready;
      runtime.onEmit((chunk) => emitted.push(chunk));
      await runtime.chat('start', () => {});
      expect(emitted).toHaveLength(11);
      expect(emitted.slice(0, 10)).toEqual(Array.from({ length: 10 }, (_, i) => `m${i}`));
      expect(emitted[10]).toBe('visible');
      expect(emitted.join('')).not.toContain('undelivered-secret');
      expect(prompts[2]?.at(-1)).toBe(ADAPTIVE_MESSAGES.noToolRetry);
      expect(runtime.activity().some((e) => e.message.includes('Truncated tool calls to 10'))).toBe(true);
    } finally {
      runtime?.dispose();
    }
  }, 15000);

  it('lists and resolves a real workspace exec approval over WS', async () => {
    vi.stubEnv('CI', '0');
    vi.stubEnv('SENARS_HEADLESS', '0');
    const root = await mkdtemp(join(tmpdir(), 'senars-p4-approval-'));
    try {
      await mkdir(join(root, 'tools'), { recursive: true });
      await writeFile(
        join(root, 'tools', 'run.ts'),
        `export const component = {
          name: 'run',
          description: 'Run a command',
          capabilities: ['exec'],
          parameters: { type: 'object', properties: {}, additionalProperties: false },
          run: async (input, ctx) => ({ out: await ctx.exec('node', ['-e', 'console.log("approved")']) }),
        };`
      );
      const backend = createAdaptiveBackend({ workspaceRoot: root });
      const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
      try {
        const { ws, frames } = await connect(server.address().port);
        ws.send(JSON.stringify({ type: 'components.test', id: 'tools/run', input: {} }));
        await waitFor(() => frames.some((f) => f.type === 'approvals.listed' &&
          (f.approvals as { action: string }[]).some((a) => a.action === 'exec')));
        const approval = (frames.filter((f) => f.type === 'approvals.listed').at(-1) as
          | { approvals: { id: string; action: string; risk?: string }[] }).approvals[0]!;
        expect(approval).toMatchObject({ action: 'exec', risk: 'high' });
        ws.send(JSON.stringify({ type: 'approvals.resolve', id: approval.id, approved: true }));
        await waitFor(() => frames.some((f) => f.type === 'components.testResult'));
        expect(frames.find((f) => f.type === 'components.testResult')).toMatchObject({
          ok: true,
          value: { out: 'approved\n' },
        });
        expect(frames.some((f) => f.type === 'approvals.resolved' && f.approved === true)).toBe(true);
        ws.close();
      } finally {
        await server.close();
      }
    } finally {
      vi.unstubAllEnvs();
      await rm(root, { recursive: true, force: true });
    }
  }, 20000);

  it('serves run control and approvals frames over WS and guards unsupported backends', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p4-ws-'));
    let clock = 1000;
    let calls = 0;
    try {
      const backend = createAdaptiveBackend({
        workspaceRoot: root,
        now: () => clock,
        sleep: async (ms) => { clock += ms; },
        config: { channels: { enabled: false, slowStepDelayMs: 10 } },
        generate: async () => {
          calls++;
          return calls === 1
            ? { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'step one' } }] }
            : { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] };
        },
      });
      const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
      try {
        const { ws, frames } = await connect(server.address().port);
        const sendFrame = (frame: Record<string, unknown>) => ws.send(JSON.stringify(frame));
        sendFrame({ type: 'chat.user', content: 'do work' });
        await waitFor(() => frames.some((f) => f.type === 'chat.agent.complete'));
        const runs = frames.filter((f) => f.type === 'agent.runs').at(-1) as
          | { runs: { id: string; status: string; pendingInput?: string[] }[] }
          | undefined;
        const runId = runs?.runs[0]?.id;
        expect(runId).toBeTruthy();

        sendFrame({ type: 'agent.run.control', id: runId, action: 'steer', input: 'adjust course' });
        await waitFor(() => frames.some((f) => f.type === 'agent.pending' && (f.pending as string[]).includes('adjust course')));

        sendFrame({ type: 'agent.run.control', id: runId, action: 'abort' });
        await waitFor(() => frames.some((f) => f.type === 'agent.runs' &&
          (f.runs as { id: string; status: string; uncertain?: boolean }[]).some((r) => r.id === runId && r.status === 'aborted' && r.uncertain)));

        sendFrame({ type: 'approvals.list' });
        await waitFor(() => frames.some((f) => f.type === 'approvals.listed'));
        sendFrame({ type: 'approvals.resolve', id: 'unknown', approved: true });
        await waitFor(() => frames.some((f) => f.type === 'server.error' && f.code === 'invalid_message'));
        ws.close();
      } finally {
        await server.close();
      }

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
      const narServer = await startUI(undefined, { port: 0, backends: [nar], activeBackendId: 'nar' });
      try {
        const { ws, frames } = await connect(narServer.address().port);
        ws.send(JSON.stringify({ type: 'approvals.list' }));
        ws.send(JSON.stringify({ type: 'agent.run.control', action: 'pause' }));
        await waitFor(() => frames.filter((f) => f.type === 'server.error').length >= 2);
        expect(frames.filter((f) => f.type === 'server.error').every((f) => f.code === 'not_available')).toBe(true);
        ws.close();
      } finally {
        await narServer.close();
        nar.dispose();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 20000);
});
