import { createStreamWatchdog, type WatchdogTimeouts } from '@senars/lm';

export interface AdaptiveToolCall {
  readonly name: string;
  readonly args: Record<string, unknown>;
  readonly id?: string;
}

export interface AdaptiveUsage {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly reasoningTokens?: number;
  readonly totalTokens?: number;
}

export interface AdaptiveModelTurn {
  readonly text?: string;
  readonly toolCalls?: readonly AdaptiveToolCall[];
  readonly finishReason?: string;
  readonly reasoning?: string;
  readonly usage?: AdaptiveUsage;
  readonly warnings?: readonly string[];
}

export type AdaptiveStreamChunk =
  | { readonly type: 'text-delta'; readonly delta?: string; readonly text?: string; readonly id?: string }
  | { readonly type: 'reasoning-delta'; readonly delta?: string; readonly text?: string; readonly id?: string }
  | { readonly type: 'tool-input-start'; readonly id?: string; readonly toolCallId?: string; readonly toolName: string }
  | { readonly type: 'tool-input-delta'; readonly id?: string; readonly toolCallId?: string; readonly delta?: string }
  | { readonly type: 'tool-input-end'; readonly id?: string; readonly toolCallId?: string }
  | {
      readonly type: 'tool-call';
      readonly id?: string;
      readonly toolCallId?: string;
      readonly toolName: string;
      readonly input?: string | Record<string, unknown>;
    }
  | {
      readonly type: 'finish';
      readonly finishReason?: string | { readonly unified?: string };
      readonly usage?: unknown;
    }
  | { readonly type: 'error'; readonly error: unknown };

export type AdaptiveGenerate<TRequest> = (
  request: TRequest & { readonly signal: AbortSignal }
) => Promise<AdaptiveModelTurn> | AsyncIterable<AdaptiveStreamChunk>;

interface PendingCall {
  readonly id?: string;
  readonly name: string;
  raw: string;
  args?: Record<string, unknown>;
  explicit: boolean;
  invalid: boolean;
  inputEnded: boolean;
}

const chunkKey = (chunk: { readonly id?: string; readonly toolCallId?: string }): string | undefined =>
  chunk.toolCallId ?? chunk.id;

const tokenCount = (value: unknown): number | undefined => {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && 'total' in value && typeof value.total === 'number') {
    return value.total;
  }
  return undefined;
};

const normalizeUsage = (value: unknown): AdaptiveUsage | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const output = raw.outputTokens;
  const reasoning = output && typeof output === 'object' && 'reasoning' in output
    ? (output as { reasoning?: unknown }).reasoning
    : raw.reasoningTokens;
  const inputTokens = tokenCount(raw.inputTokens);
  const outputTokens = tokenCount(output);
  const usage: AdaptiveUsage = {
    inputTokens,
    outputTokens,
    reasoningTokens: tokenCount(reasoning),
    totalTokens: inputTokens !== undefined && outputTokens !== undefined
      ? inputTokens + outputTokens
      : tokenCount(raw.totalTokens),
  };
  return Object.values(usage).some((v) => v !== undefined) ? usage : undefined;
};

const parseArgs = (
  input: string | Record<string, unknown> | undefined,
  warnings: string[],
  toolName: string
): Record<string, unknown> | undefined => {
  if (input === undefined || input === null || input === '') return {};
  if (typeof input === 'object') return input;
  try {
    const parsed: unknown = JSON.parse(input);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    warnings.push(`Invalid JSON args for tool '${toolName}'`);
  } catch {
    warnings.push(`Invalid JSON args for tool '${toolName}'`);
  }
  return undefined;
};

/** Reconstructs complete assistant text, reasoning, usage and tool calls from fragmented chunks. */
export function createStreamAccumulator() {
  const text: string[] = [];
  const reasoning: string[] = [];
  const pending: PendingCall[] = [];
  const warnings: string[] = [];
  let finishReason: string | undefined;
  let usage: AdaptiveUsage | undefined;

  const find = (key: string | undefined): PendingCall | undefined =>
    key === undefined ? undefined : pending.find((call) => call.id === key);

  return {
    push(chunk: AdaptiveStreamChunk): void {
      switch (chunk.type) {
        case 'text-delta':
          text.push(chunk.delta ?? chunk.text ?? '');
          break;
        case 'reasoning-delta':
          reasoning.push(chunk.delta ?? chunk.text ?? '');
          break;
        case 'tool-input-start': {
          const key = chunkKey(chunk);
          pending.push({
            id: key,
            name: chunk.toolName,
            raw: '',
            explicit: false,
            invalid: false,
            inputEnded: false,
          });
          break;
        }
        case 'tool-input-delta': {
          const call = find(chunkKey(chunk));
          if (call) call.raw += chunk.delta ?? '';
          else warnings.push(`Tool input delta for unknown call '${chunkKey(chunk) ?? ''}'`);
          break;
        }
        case 'tool-input-end': {
          const call = find(chunkKey(chunk));
          if (call) call.inputEnded = true;
          break;
        }
        case 'tool-call': {
          const key = chunkKey(chunk);
          const args = parseArgs(chunk.input, warnings, chunk.toolName);
          const call = find(key);
          if (call) {
            call.args = args;
            call.explicit = true;
            call.invalid = args === undefined;
          } else {
            pending.push({
              id: key,
              name: chunk.toolName,
              raw: '',
              args,
              explicit: true,
              invalid: args === undefined,
              inputEnded: true,
            });
          }
          break;
        }
        case 'finish':
          finishReason = typeof chunk.finishReason === 'string'
            ? chunk.finishReason
            : chunk.finishReason?.unified;
          usage = normalizeUsage(chunk.usage) ?? usage;
          break;
        case 'error':
          warnings.push(chunk.error instanceof Error ? chunk.error.message : String(chunk.error));
          break;
      }
    },
    turn(): AdaptiveModelTurn {
      const toolCalls: AdaptiveToolCall[] = [];
      for (const call of pending) {
        if (call.invalid) continue;
        if (!call.explicit && !call.inputEnded) {
          warnings.push(`Incomplete tool call '${call.name}' dropped`);
          continue;
        }
        const args = call.args ?? parseArgs(call.raw, warnings, call.name);
        if (!args) continue;
        toolCalls.push({ name: call.name, args, ...(call.id ? { id: call.id } : {}) });
      }
      return {
        text: text.join('') || undefined,
        reasoning: reasoning.join('') || undefined,
        toolCalls,
        finishReason,
        usage,
        warnings: warnings.length ? warnings : undefined,
      };
    },
  };
}

export const accumulateStreamChunks = (
  chunks: Iterable<AdaptiveStreamChunk>
): AdaptiveModelTurn => {
  const accumulator = createStreamAccumulator();
  for (const chunk of chunks) accumulator.push(chunk);
  return accumulator.turn();
};

const isAsyncIterable = (value: unknown): value is AsyncIterable<AdaptiveStreamChunk> =>
  Boolean(value && typeof value === 'object' && Symbol.asyncIterator in value);

/** Bound a promise or chunk stream with independent first-token, stall and total watchdogs. */
export async function callModelWithWatchdog<TRequest>(
  generate: AdaptiveGenerate<TRequest>,
  request: TRequest & { readonly signal: AbortSignal },
  timeouts: WatchdogTimeouts = {}
): Promise<AdaptiveModelTurn> {
  const watchdog = createStreamWatchdog({ ...timeouts, signal: request.signal });
  const aborted = new Promise<never>((_, reject) => {
    watchdog.signal.addEventListener('abort', () => reject(watchdog.signal.reason), { once: true });
  });
  const run = async (): Promise<AdaptiveModelTurn> => {
    const output = generate({ ...request, signal: watchdog.signal });
    if (!isAsyncIterable(output)) return output;
    const accumulator = createStreamAccumulator();
    for await (const chunk of output) {
      if (watchdog.signal.aborted) throw watchdog.signal.reason;
      watchdog.observe();
      accumulator.push(chunk);
    }
    return accumulator.turn();
  };
  try {
    return await Promise.race([run(), aborted]);
  } finally {
    watchdog.close();
  }
}
