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
  /** Simulate a refusal/content-filter response. */
  refusal?: string;
  /** Delay before emitting the first chunk (watchdog test double). */
  delayMs?: number;
  /** Simulate a provider error. */
  fail?: Error;
}

const NO_CACHE_TOKENS = { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 } as const;

const textUsage = (text: string) => ({
  inputTokens: NO_CACHE_TOKENS,
  outputTokens: { total: text.length, text: text.length, reasoning: 0 },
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

  const doStream: LanguageModelV3['doStream'] = async (options) => {
    const text = await respond(options);
    const chunks: LanguageModelV3StreamPart[] = [
      ...(text
        ? [
            { type: 'text-start' as const, id: '0' },
            { type: 'text-delta' as const, id: '0', delta: text },
            { type: 'text-end' as const, id: '0' },
          ]
        : []),
      ...callParts(),
      {
        type: 'finish',
        finishReason: refusal !== undefined ? FILTER_FINISH : toolCalls.length ? TOOL_FINISH : STOP,
        usage: textUsage(text),
      },
    ];
    const result: LanguageModelV3StreamResult = { stream: simulateReadableStream({ chunks }) };
    return result;
  };

  return new MockLanguageModelV3({ provider, modelId, doGenerate, doStream });
}
