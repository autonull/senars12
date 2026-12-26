import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3GenerateResult,
  LanguageModelV3StreamPart,
  LanguageModelV3StreamResult,
  LanguageModelV3ToolCall,
} from '@ai-sdk/provider';
import { extractLastUserMessage } from '@senars/util/prompt';
import { MockLanguageModelV3, simulateReadableStream } from 'ai/test';

export interface MockToolCall {
  toolCallId?: string;
  toolName: string;
  input: Record<string, unknown>;
}

export interface MockModelOptions {
  provider?: string;
  modelId?: string;
  /** Prompt → response text; defaults to `defaultText(lastUserMessage)`. */
  generateTextFn?: (prompt: string) => string | Promise<string>;
  defaultText?: (lastUserMessage: string) => string;
  /** Wrap the generated text (e.g. force a JSON envelope for structured calls). */
  transformText?: (text: string, options: LanguageModelV3CallOptions) => string;
  /** Scripted unexecuted tool calls emitted as `tool-call` chunks. */
  toolCalls?: MockToolCall[];
  /** Emit tool calls as fragmented `tool-input-start`/`delta`/`end` + `tool-call` chunks. */
  fragmentToolCalls?: boolean;
  /** Optional reasoning text emitted as `reasoning-*` stream chunks. */
  reasoning?: string;
  /** Simulate a refusal/content-filter response. */
  refusal?: string;
  /** Delay before emitting the first chunk (watchdog test double). */
  delayMs?: number;
  /** Simulate a provider error. */
  fail?: Error;
}

const NO_CACHE_TOKENS = { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 } as const;

const textUsage = (text: string, reasoning = '') => ({
  inputTokens: NO_CACHE_TOKENS,
  outputTokens: {
    total: text.length + reasoning.length,
    text: text.length,
    reasoning: reasoning.length,
  },
});

const STOP = { unified: 'stop', raw: 'stop' } as const;

/**
 * The single mock `LanguageModelV3` shim: one `doGenerate`/`doStream` pair
 * shared by the mock LM service, the provider factory, and transport stubs.
 */
export function createMockModel({
  provider = 'mock',
  modelId = 'mock',
  generateTextFn,
  defaultText = (key) => `Mock response: ${key.slice(0, 50)}`,
  transformText,
  toolCalls = [],
  fragmentToolCalls = false,
  reasoning = '',
  refusal,
  delayMs = 0,
  fail,
}: MockModelOptions = {}): LanguageModelV3 {
  const TOOL_FINISH = { unified: 'tool-calls', raw: 'tool_calls' } as const;
  const FILTER_FINISH = { unified: 'content-filter', raw: 'content_filter' } as const;
  const callParts = (): LanguageModelV3ToolCall[] =>
    toolCalls.map((call, index) => ({
      type: 'tool-call',
      toolCallId: call.toolCallId ?? `call-${index}`,
      toolName: call.toolName,
      input: JSON.stringify(call.input),
    }));

  const respond = async (options: LanguageModelV3CallOptions): Promise<string> => {
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    if (fail) throw fail;
    if (refusal !== undefined) return refusal;
    const key = extractLastUserMessage(options.prompt ?? []);
    const text = generateTextFn ? await generateTextFn(key) : defaultText(key);
    return transformText ? transformText(text, options) : text;
  };

  const doGenerate: LanguageModelV3['doGenerate'] = async (options) => {
    const text = await respond(options);
    const result: LanguageModelV3GenerateResult = {
      content: [
        ...(text ? [{ type: 'text' as const, text }] : []),
        ...callParts(),
      ],
      finishReason: refusal !== undefined ? FILTER_FINISH : toolCalls.length ? TOOL_FINISH : STOP,
      usage: textUsage(text),
      warnings: [],
    };
    return result;
  };

  const fragmentParts = (): LanguageModelV3StreamPart[] =>
    toolCalls.flatMap((call, index) => {
      const id = call.toolCallId ?? `call-${index}`;
      const input = JSON.stringify(call.input);
      const step = Math.max(1, Math.ceil(input.length / 3));
      return [
        { type: 'tool-input-start' as const, id, toolName: call.toolName },
        ...Array.from({ length: Math.ceil(input.length / step) }, (_, i) => ({
          type: 'tool-input-delta' as const,
          id,
          delta: input.slice(i * step, (i + 1) * step),
        })),
        { type: 'tool-input-end' as const, id },
      ];
    });

  const doStream: LanguageModelV3['doStream'] = async (options) => {
    const text = await respond(options);
    const chunks: LanguageModelV3StreamPart[] = [
      ...(reasoning
        ? [
            { type: 'reasoning-start' as const, id: 'r' },
            { type: 'reasoning-delta' as const, id: 'r', delta: reasoning },
            { type: 'reasoning-end' as const, id: 'r' },
          ]
        : []),
      ...(text
        ? [
            { type: 'text-start' as const, id: '0' },
            { type: 'text-delta' as const, id: '0', delta: text },
            { type: 'text-end' as const, id: '0' },
          ]
        : []),
      ...(fragmentToolCalls ? fragmentParts() : []),
      ...callParts(),
      {
        type: 'finish',
        finishReason: refusal !== undefined ? FILTER_FINISH : toolCalls.length ? TOOL_FINISH : STOP,
        usage: textUsage(text, reasoning),
      },
    ];
    const result: LanguageModelV3StreamResult = { stream: simulateReadableStream({ chunks }) };
    return result;
  };

  return new MockLanguageModelV3({ provider, modelId, doGenerate, doStream });
}
