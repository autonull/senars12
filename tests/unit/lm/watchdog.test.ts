import { streamText, stepCountIs, tool } from 'ai';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  BackupError,
  classifyRefusal,
  createMockModel,
  createStreamWatchdog,
  LMWatchdogError,
  runWithBackup,
  withStreamWatchdog,
  withWatchdog,
} from '@senars/lm';

describe('provider watchdog & backup (G3)', () => {
  it('returns unexecuted tool calls from a streamed model', async () => {
    const result = streamText({
      prompt: 'Echo hello',
      model: createMockModel({
        toolCalls: [{ toolCallId: 'call-1', toolName: 'echo', input: { query: 'hello' } }],
      }),
      tools: {
        echo: tool({
          description: 'Echo input',
          inputSchema: z.object({ query: z.string() }),
        }),
      },
      stopWhen: stepCountIs(1),
    });
    const calls = await result.toolCalls;
    expect(calls).toHaveLength(1);
    expect(calls[0]?.toolName).toBe('echo');
    expect(calls[0]?.input).toEqual({ query: 'hello' });
  });

  it('aborts on first-token, stall, and total timeouts independently', async () => {
    const firstToken = createStreamWatchdog({ firstTokenMs: 20, stallMs: 200, totalMs: 500 });
    const firstReason = await new Promise<unknown>((resolve) => {
      firstToken.signal.addEventListener('abort', () => resolve(firstToken.signal.reason), { once: true });
    });
    expect(firstReason).toBeInstanceOf(LMWatchdogError);
    expect((firstReason as LMWatchdogError).phase).toBe('first-token');
    firstToken.close();

    const stall = createStreamWatchdog({ firstTokenMs: 20, stallMs: 30, totalMs: 500 });
    stall.observe();
    await new Promise((r) => setTimeout(r, 10));
    stall.observe();
    const stallReason = await new Promise<unknown>((resolve) => {
      stall.signal.addEventListener('abort', () => resolve(stall.signal.reason), { once: true });
    });
    expect((stallReason as LMWatchdogError).phase).toBe('stall');
    stall.close();

    const total = createStreamWatchdog({ firstTokenMs: 0, stallMs: 0, totalMs: 20 });
    total.observe();
    const totalReason = await new Promise<unknown>((resolve) => {
      total.signal.addEventListener('abort', () => resolve(total.signal.reason), { once: true });
    });
    expect((totalReason as LMWatchdogError).phase).toBe('total');
    total.close();
  });

  it('cancels a stalled stream through the watchdog', async () => {
    const stream = withStreamWatchdog(
      new ReadableStream<string>({ start() {} }),
      { firstTokenMs: 20, stallMs: 10, totalMs: 200 }
    );
    const reader = stream.getReader();
    await expect(reader.read()).rejects.toBeInstanceOf(LMWatchdogError);
  });

  it('bounds a promise-based generation and propagates the watchdog phase', async () => {
    await expect(
      withWatchdog(
        () => new Promise<string>(() => {}),
        { firstTokenMs: 20, stallMs: 100, totalMs: 500 }
      )
    ).rejects.toMatchObject({ name: 'LMWatchdogError', phase: 'first-token' });
    await expect(
      withWatchdog(
        async () => 'ok',
        { firstTokenMs: 100, stallMs: 100, totalMs: 500 }
      )
    ).resolves.toBe('ok');
  });

  it('classifies refusals, content filters, and empty responses', () => {
    expect(classifyRefusal({ text: "I'm sorry, I can't help with that" })).toBe('refusal');
    expect(classifyRefusal({ text: '', finishReason: 'content-filter' })).toBe('content-filter');
    expect(classifyRefusal({ text: '   ' })).toBe('empty');
    expect(classifyRefusal({ text: 'Hello', toolCalls: [] })).toBeUndefined();
  });

  it('routes one refusal to backup and keeps primary error on double failure', async () => {
    const ok = await runWithBackup(
      async () => ({ text: "I'm sorry, I cannot assist" }),
      async () => ({ text: 'backup answer' })
    );
    expect(ok).toMatchObject({ value: { text: 'backup answer' }, usedBackup: true, reason: 'refusal' });

    const primaryError = new Error('primary down');
    const recovered = await runWithBackup(
      async () => {
        throw primaryError;
      },
      async () => ({ text: 'backup answer' })
    );
    expect(recovered.usedBackup).toBe(true);
    expect(recovered.reason).toBe('error');

    await expect(
      runWithBackup(
        async () => {
          throw primaryError;
        },
        async () => {
          throw new Error('backup down');
        }
      )
    ).rejects.toMatchObject({ cause: primaryError, name: 'BackupError' });

    await expect(
      runWithBackup(
        async () => ({ text: '' }),
        async () => {
          throw new Error('backup down');
        }
      )
    ).rejects.toBeInstanceOf(BackupError);
  });
});
