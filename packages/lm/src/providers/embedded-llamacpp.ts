import { existsSync } from 'node:fs';
import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3GenerateResult,
  LanguageModelV3StreamPart,
  LanguageModelV3StreamResult,
} from '@ai-sdk/provider';
import { envBool, envStr } from '@senars/config';
import type { LMTask } from '@senars/types/llm';
import { SerialQueue } from '@senars/util/async';
import { mapValues } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { extractLastUserMessage } from '@senars/util/prompt';
import type { LanguageModel } from 'ai';
import { MockLanguageModelV3, simulateReadableStream } from 'ai/test';
import {
  type ChatModelResponse,
  GeneralChatWrapper,
  getLlama,
  getLlamaGpuTypes,
  type Llama,
  type LlamaChatResponseChunk,
  LlamaChatSession,
  type LlamaGrammar,
} from 'node-llama-cpp';
import { SenarsError } from '@senars/errors/senars-error';
import { createLogger } from '@senars/util/logger';
import {
  createSequence,
  getChatWrapper,
  getContext,
  getLlamaInstance,
  isGpuBackend,
  isLoaded,
} from '../runtime/llama-runtime';
import { discoverLocalGguf } from '../env-config';
import {
  embeddedToolCallPart,
  embeddedToolCatalog,
  parseEmbeddedToolCall,
  renderEmbeddedToolPrompt,
  type EmbeddedToolCall,
} from './embedded-tools';
import { grammarScope } from './llamacpp';
import { getLMSettings } from './settings';

const logger = createLogger({ scope: 'lm:providers:embedded-llamacpp' });

/** Tool-call ids minted by the text protocol (unique per call, AI SDK requirement). */
let toolCallSeq = 0;

function extractSystemPrompt(prompt: LanguageModelV3CallOptions['prompt']): string | undefined {
  if (!prompt || prompt.length === 0) return undefined;
  const system = prompt.find((m) => m.role === 'system');
  if (!system) return undefined;
  const c = system.content as unknown;
  if (typeof c === 'string') return c;
  if (Array.isArray(c))
    return (c as Array<{ type?: string; text?: string }>)
      .map((p) => (p.type === 'text' ? p.text : ''))
      .join('');
  return undefined;
}

function defaultMaxTokens(task: LMTask): number {
  switch (task) {
    case 'quality':
      return 2048;
    case 'structured':
      return 1024;
    default:
      return 768;
  }
}

function defaultTemperature(task: LMTask): number {
  switch (task) {
    case 'structured':
      return 0.3;
    case 'quality':
      return 0.7;
    default:
      return 0.3;
  }
}

/** Filter thought/comment reasoning segments from a chat response. */
function visibleText(response: ChatModelResponse['response']): string {
  return response
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item.type === 'segment') {
        if (item.segmentType === 'thought' || item.segmentType === 'comment') return '';
        return item.text;
      }
      return '';
    })
    .join('')
    .trim();
}

/**
 * Force every top-level array to be non-empty. Small models collapse to
 * trivially-valid empty arrays under grammar constraints; the understanding
 * layer treats empty batches as failure, so make them unrepresentable.
 * Junk entries from non-extractive inputs are filtered downstream (firewall).
 */
function withNonEmptyArrays(schema: unknown): unknown {
  const props = (schema as { properties?: Record<string, { type?: string }> })?.properties;
  if (!props) return schema;
  const patched = mapValues(props, (v) => (v?.type === 'array' ? { ...v, minItems: 1 } : v));
  return { ...(schema as object), properties: patched };
}

/** Build a JSON-schema or GBNF grammar for the call, if requested. */
async function buildGrammar(
  options: LanguageModelV3CallOptions
): Promise<LlamaGrammar | undefined> {
  const llama = await getLlamaInstance();
  const gbnf = grammarScope.getStore();
  if (gbnf) return llama.createGrammar({ grammar: gbnf });
  if (options.responseFormat?.type === 'json' && options.responseFormat.schema) {
    try {
      return await llama.createGrammarForJsonSchema(
        withNonEmptyArrays(options.responseFormat.schema) as never
      );
    } catch {
      return undefined; // schema not grammar-compatible; rely on SDK JSON parsing
    }
  }
  return undefined;
}

/** Load the configured GGUF into the shared runtime if it is not resident yet.
 *  Shared by the chat path and the embedding generator so one deployment loads
 *  one model. */
export async function ensureRuntimeLoaded(): Promise<void> {
  if (isLoaded()) return;
  const settings = getLMSettings();
  const modelPath = settings.llamacppModelPath ?? discoverLocalGguf();
  if (!modelPath) {
    throw new SenarsError(
      'LM_LLAMACPP_MODEL not set and no GGUF discovered in .models/. Run `senars setup` first.',
      'OPERATION_ERROR'
    );
  }
  const { loadModel } = await import('../runtime/llama-runtime');
  await loadModel({
    modelPath,
    gpu: settings.llamacppGpu,
    gpuLayers: settings.llamacppGpuLayers,
    contextSize: settings.llamacppContextSize,
    batchSize: settings.llamacppBatchSize,
    sequences: settings.llamacppSequences,
    flashAttention: settings.llamacppFlashAttention,
  });
}

/** Calls serialize process-wide: one shared llama context backs all task
 *  model instances — concurrent generations contend for its sequences and
 *  race the native runtime (intermittent SIGSEGV). A single chain also makes
 *  per-call latency honest. */
const callChain = new SerialQueue();

const finishReasonFor = (
  stop:
    | 'customStopTrigger'
    | 'abort'
    | 'maxTokens'
    | 'eogToken'
    | 'stopGenerationTrigger'
    | 'functionCalls'
    | undefined
): LanguageModelV3GenerateResult['finishReason'] =>
  stop === 'maxTokens'
    ? { unified: 'length', raw: 'max-tokens' }
    : { unified: 'stop', raw: stop ?? 'stop' };

export function createEmbeddedLlamaCppLanguageModel(task: LMTask): LanguageModel {
  const runSerial = async (
    options: LanguageModelV3CallOptions,
    onDelta?: (text: string) => void
  ): Promise<{
    text: string;
    stopReason: Parameters<typeof finishReasonFor>[0];
    inputTokens: number;
    outputTokens: number;
    toolCall?: EmbeddedToolCall;
  }> => {
    await ensureRuntimeLoaded();
    const _context = await getContext();
    const sequence = await createSequence();
    const baseSystemPrompt = extractSystemPrompt(options.prompt);

    // Grammar-constrained output must bypass thinking-model wrappers: their
    // auto-opened thinking segments swallow the entire constrained JSON, so
    // both visibleText and responseText come back empty. A non-segmenting
    // wrapper emits the raw constrained text as-is.
    const grammar = await buildGrammar(options);
    // Tool mode (Batch 9): the session cannot emit native tool calls, so
    // offer the catalogue in the system prompt and parse one strict JSON
    // call out of the reply. Grammar/JSON-response calls stay text-only.
    const functionTools = (options.tools ?? []).filter((tool) => tool.type === 'function');
    const toolMode = functionTools.length > 0 && !grammar;
    const toolNames = new Set(functionTools.map((tool) => tool.name));
    const systemPrompt = toolMode
      ? [baseSystemPrompt, embeddedToolCatalog(functionTools)].filter(Boolean).join('\n\n')
      : baseSystemPrompt;
    const temperature = options.temperature ?? defaultTemperature(task);
    const maxTokens = options.maxOutputTokens ?? defaultMaxTokens(task);

    let rawChunks = '';
    const session = new LlamaChatSession({
      contextSequence: sequence,
      chatWrapper: grammar ? new GeneralChatWrapper() : (getChatWrapper() ?? 'auto'),
      ...(systemPrompt ? { systemPrompt } : {}),
    });

    let inputTokens = 0;
    let outputTokens = 0;
    let result: Awaited<ReturnType<typeof session.promptWithMeta>>;
    try {
      result = await session.promptWithMeta(
        toolMode
          ? renderEmbeddedToolPrompt(options.prompt)
          : extractLastUserMessage(options.prompt),
        {
        grammar,
        temperature,
        topK: options.topK ?? 40,
        topP: options.topP ?? 0.95,
        maxTokens,
        signal: options.abortSignal,
        stopOnAbortSignal: true,
        repeatPenalty: { lastTokens: 64, penalty: task === 'structured' ? 1.2 : 1.1 },
        // Cap reasoning so hybrid-thinking models (e.g. Qwen3.5) answer within budget
        // instead of spending every token inside a thinking block.
        ...(grammar ? {} : { budgets: { thoughtTokens: task === 'quality' ? 512 : 128 } }),
        ...(onDelta || grammar
          ? {
              onResponseChunk(chunk: LlamaChatResponseChunk) {
                if (
                  !grammar &&
                  chunk.type === 'segment' &&
                  (chunk.segmentType === 'thought' || chunk.segmentType === 'comment')
                )
                  return;
                rawChunks += chunk.text;
                onDelta?.(chunk.text);
              },
            }
          : {}),
      });
    } finally {
      inputTokens = sequence.tokenMeter.usedInputTokens;
      outputTokens = sequence.tokenMeter.usedOutputTokens;
      session.dispose({ disposeSequence: true });
    }
    if (envBool('LM_LLAMACPP_DEBUG')) {
      const seg = (i: ChatModelResponse['response'][number]) =>
        typeof i === 'string'
          ? `str(${i.length})`
          : `${i.type}:${'segmentType' in i ? i.segmentType : ''}(${('text' in i ? i.text : '').length})`;
      logger.info('[embedded-llamacpp] grammar', {
        grammar: grammar ? 'active' : 'none',
        stopReason: result.stopReason,
        segments: result.response.map(seg).join(' | '),
      });
    }
    const text = (
      grammar ? result.responseText || rawChunks : visibleText(result.response) || rawChunks
    ).trim();
    const toolCall = toolMode ? (parseEmbeddedToolCall(text, toolNames) ?? undefined) : undefined;
    return { text, stopReason: result.stopReason, inputTokens, outputTokens, toolCall };
  };

  const run = (
    options: LanguageModelV3CallOptions,
    onDelta?: (text: string) => void
  ): ReturnType<typeof runSerial> => {
    return callChain.run(async () => runSerial(options, onDelta));
  };

  const doGenerate: LanguageModelV3['doGenerate'] = async (
    options: LanguageModelV3CallOptions
  ): Promise<LanguageModelV3GenerateResult> => {
    const { text, stopReason, inputTokens, outputTokens, toolCall } = await run(options);
    return {
      content: toolCall
        ? [embeddedToolCallPart(toolCall, `embedded-tool-${++toolCallSeq}`)]
        : [{ type: 'text', text }],
      finishReason: toolCall
        ? { unified: 'tool-calls', raw: 'tool-calls' }
        : finishReasonFor(stopReason),
      usage: {
        inputTokens: { total: inputTokens, noCache: inputTokens, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: outputTokens, text: outputTokens, reasoning: 0 },
      },
      warnings: [],
    };
  };

  const doStream: LanguageModelV3['doStream'] = async (
    options: LanguageModelV3CallOptions
  ): Promise<LanguageModelV3StreamResult> => {
    const chunks: LanguageModelV3StreamPart[] = [{ type: 'text-start', id: '0' }];
    // Tool mode buffers the reply: streaming the raw JSON protocol to the
    // user would leak it, so deltas are suppressed and the parsed call (or
    // the plain answer) is emitted whole at the end.
    const toolMode =
      (options.tools?.some((tool) => tool.type === 'function') ?? false) &&
      options.responseFormat?.type !== 'json';
    const { text, stopReason, inputTokens, outputTokens, toolCall } = await run(
      options,
      toolMode
        ? undefined
        : (delta) => {
            chunks.push({ type: 'text-delta', id: '0', delta });
          }
    );
    if (toolCall) {
      chunks.push({
        type: 'tool-call',
        toolCallId: `embedded-tool-${++toolCallSeq}`,
        toolName: toolCall.toolName,
        input: JSON.stringify(toolCall.args),
      });
    } else if (toolMode && text) {
      chunks.push({ type: 'text-delta', id: '0', delta: text });
    }
    chunks.push({ type: 'text-end', id: '0' });
    chunks.push({
      type: 'finish',
      finishReason: toolCall
        ? { unified: 'tool-calls', raw: 'tool-calls' }
        : finishReasonFor(stopReason),
      usage: {
        inputTokens: { total: inputTokens, noCache: inputTokens, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: outputTokens, text: outputTokens, reasoning: 0 },
      },
    });
    return { stream: simulateReadableStream({ chunks }) };
  };

  const model = new MockLanguageModelV3({
    provider: 'llamacpp-embedded',
    modelId: `llamacpp-embedded:${task}`,
    doGenerate,
    doStream,
  }) as unknown as LanguageModel;
  return model;
}

export async function probeEmbeddedLlama(): Promise<{ available: boolean; detail: string }> {
  const modelPath = getLMSettings().llamacppModelPath ?? discoverLocalGguf();
  if (!modelPath)
    return {
      available: false,
      detail: 'no GGUF configured or discovered in .models/',
    };
  if (!existsSync(modelPath)) return { available: false, detail: `Model not found: ${modelPath}` };
  try {
    const gpuTypes = await getLlamaGpuTypes('supported');
    const llama: Llama = await getLlama({ gpu: 'auto' });
    await llama.dispose();
    const available = gpuTypes.filter(isGpuBackend);
    return {
      available: true,
      detail: `Model found, GPU backends: ${available.length ? available.join(', ') : 'CPU only'}`,
    };
  } catch (e) {
    return { available: false, detail: `Load failed: ${errMsg(e)}` };
  }
}
