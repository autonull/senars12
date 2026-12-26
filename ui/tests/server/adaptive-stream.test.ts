// @vitest-environment node
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADAPTIVE_TOOL_NAMES } from '@senars/agent/capabilities';
import { createMockModel } from '@senars/lm';
import { jsonSchema, streamText } from 'ai';
import { describe, expect, it } from 'vitest';
import {
  accumulateStreamChunks,
  callModelWithWatchdog,
  type AdaptiveStreamChunk,
} from '../../src/server/backends/adaptive-stream';
import { AdaptiveRuntime } from '../../src/server/backends/adaptive-runtime';

const fragmentedSend = (message: string): AdaptiveStreamChunk[] => {
  const input = JSON.stringify({ message });
  return [
    { type: 'text-delta', delta: 'Thinking ' },
    { type: 'text-delta', delta: 'out loud' },
    { type: 'reasoning-delta', delta: 'first ' },
    { type: 'reasoning-delta', delta: 'step' },
    { type: 'tool-input-start', id: 'call-1', toolName: ADAPTIVE_TOOL_NAMES.send },
    { type: 'tool-input-delta', id: 'call-1', delta: input.slice(0, 10) },
    { type: 'tool-input-delta', id: 'call-1', delta: input.slice(10) },
    { type: 'tool-input-end', id: 'call-1' },
    {
      type: 'finish',
      finishReason: { unified: 'tool-calls' },
      usage: { inputTokens: { total: 11 }, outputTokens: { total: 7, text: 5, reasoning: 2 } },
    },
  ];
};

describe('adaptive stream reconstruction', () => {
  it('reassembles fragmented tool calls, text, reasoning and usage', () => {
    const turn = accumulateStreamChunks(fragmentedSend('Fragmented hello'));
    expect(turn).toEqual({
      text: 'Thinking out loud',
      reasoning: 'first step',
      toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'Fragmented hello' }, id: 'call-1' }],
      finishReason: 'tool-calls',
      usage: { inputTokens: 11, outputTokens: 7, reasoningTokens: 2, totalTokens: 18 },
      warnings: undefined,
    });
  });

  it('deduplicates explicit tool-call chunks and drops incomplete or malformed calls', () => {
    const turn = accumulateStreamChunks([
      { type: 'tool-input-start', id: 'a', toolName: 'good' },
      { type: 'tool-input-delta', id: 'a', delta: '{"x":1}' },
      { type: 'tool-input-end', id: 'a' },
      { type: 'tool-call', id: 'a', toolName: 'good', input: '{"x":1}' },
      { type: 'tool-input-start', id: 'b', toolName: 'partial' },
      { type: 'tool-input-delta', id: 'b', delta: '{"x":' },
      { type: 'tool-call', toolCallId: 'c', toolName: 'bad', input: '{not-json' },
    ]);
    expect(turn.toolCalls).toEqual([{ name: 'good', args: { x: 1 }, id: 'a' }]);
    expect(turn.warnings).toEqual([
      "Invalid JSON args for tool 'bad'",
      "Incomplete tool call 'partial' dropped",
    ]);
  });

  it('resets the stall watchdog on each chunk', async () => {
    const chunks = fragmentedSend('Tick by tick');
    const turn = await callModelWithWatchdog(
      async function* () {
        for (const chunk of chunks) {
          await new Promise((r) => setTimeout(r, 15));
          yield chunk;
        }
      },
      { signal: new AbortController().signal },
      { firstTokenMs: 40, stallMs: 30, totalMs: 1000 }
    );
    expect(turn.toolCalls?.[0]?.args).toEqual({ message: 'Tick by tick' });
  });

  it('reconstructs fragmented parts from AI SDK fullStream', async () => {
    const model = createMockModel({
      fragmentToolCalls: true,
      reasoning: 'plan step',
      toolCalls: [{ toolName: ADAPTIVE_TOOL_NAMES.send, input: { message: 'via SDK' } }],
    });
    const stream = streamText({
      model,
      prompt: 'hi',
      tools: {
        send: {
          description: 'send',
          inputSchema: jsonSchema<{ message: string }>({
            type: 'object',
            properties: { message: { type: 'string' } },
            required: ['message'],
          }),
        },
      },
    });
    const chunks: AdaptiveStreamChunk[] = [];
    for await (const part of stream.fullStream) chunks.push(part as AdaptiveStreamChunk);
    const turn = accumulateStreamChunks(chunks);
    expect(turn.toolCalls).toEqual([
      { name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'via SDK' }, id: 'call-0' },
    ]);
    expect(turn.reasoning).toBe('plan step');
    expect(turn.finishReason).toBe('tool-calls');
  });

  it('executes reconstructed tool calls and preserves reasoning as configured', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-stream-'));
    try {
      for (const keepReasoning of [true, false]) {
        let calls = 0;
        const runtime = new AdaptiveRuntime({
          root: join(root, `keep-${keepReasoning}`),
          config: { experience: { keepReasoning } },
          generate: async function* () {
            if (calls++ === 0) yield* fragmentedSend(`Hello ${keepReasoning}`);
            else {
              yield {
                type: 'tool-call',
                toolCallId: 'nop',
                toolName: ADAPTIVE_TOOL_NAMES.nop,
                input: '{}',
              };
            }
          },
        });
        await runtime.ready;
        expect(await runtime.chat('start', () => {})).toBe(`Hello ${keepReasoning}`);
        const experience = JSON.parse(
          await readFile(join(root, `keep-${keepReasoning}`, 'experience.json'), 'utf8')
        ) as Record<string, unknown>[];
        const assistant = experience.find((m) => m.role === 'assistant');
        expect(assistant?.usage).toEqual({
          inputTokens: 11,
          outputTokens: 7,
          reasoningTokens: 2,
          totalTokens: 18,
        });
        expect(assistant?.reasoning).toBe(keepReasoning ? 'first step' : undefined);
        runtime.dispose();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
