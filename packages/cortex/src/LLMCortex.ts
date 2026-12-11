import { formatTruth } from '@senars/terms/truth';
import { estimateTokens } from '@senars/util/numeric';
import { appendTextDelta, collectText } from '@senars/util/text';
import type { ChatStreamEvent } from '@senars/agent/chat';
import type {
  ComposedRequest,
  ModelEvent,
  ModelRunner,
  ModelTier,
  ToolSet,
} from '@senars/agent/ModelRunner';
import type { CognitiveStimulus, Context, Derivation } from '@senars/engine/Engine';
import { verbalizeDerivations } from '@senars/types/cognitive';

export interface CortexSynthesizeRequest {
  stimulus: CognitiveStimulus;
  context: Context;
  derivations: Derivation[];
  systemPrompt?: string;
  tools?: ToolSet;
  tier?: ModelTier;
  maxTokens?: number;
}

export interface CortexSynthesizeResponse {
  text: string;
  events: ChatStreamEvent[];
}

export interface PromptBuilder {
  build(req: CortexSynthesizeRequest & { workingMemory: unknown[] }): string;
}

export const contextEntryText = (entry: unknown): string => {
  if (typeof entry === 'string') return entry.slice(0, 240);
  if (entry && typeof entry === 'object') {
    const e = entry as {
      payload?: { text?: unknown; conclusion?: unknown; term?: unknown };
      text?: unknown;
      term?: unknown;
    };
    const conclusion = e.payload?.conclusion;
    const conclusionText =
      typeof conclusion === 'string'
        ? conclusion
        : (conclusion as { term?: unknown } | null)?.term;
    const text = e.payload?.text ?? conclusionText ?? e.payload?.term ?? e.term ?? e.text;
    if (typeof text === 'string') return text.slice(0, 240);
    return JSON.stringify(entry).slice(0, 240);
  }
  return String(entry).slice(0, 240);
};

const contextSection = (title: string, entries: readonly unknown[]): string =>
  entries.length > 0
    ? `${title}:\n${entries.slice(-10).map((e) => `- ${contextEntryText(e)}`).join('\n')}`
    : '';

export class LLMCortex {
  #runner: ModelRunner;
  #promptBuilder?: PromptBuilder;

  constructor(runner: ModelRunner, promptBuilder?: PromptBuilder) {
    this.#runner = runner;
    this.#promptBuilder = promptBuilder;
  }

  setPromptBuilder(builder: PromptBuilder): void {
    this.#promptBuilder = builder;
  }

  async *synthesizeStream(
    req: CortexSynthesizeRequest,
    signal?: AbortSignal
  ): AsyncGenerator<ChatStreamEvent, string> {
    const composed = this.#compose(req);
    let text = '';
    for await (const ev of this.#runner.run(composed, signal)) {
      yield this.#toChatEvent(ev);
      text = appendTextDelta(text, ev);
    }
    const finalText = text || this.#fallbackResponse(req);
    if (!text) yield { kind: 'text-delta', text: finalText };
    return finalText;
  }

  async synthesize(req: CortexSynthesizeRequest): Promise<CortexSynthesizeResponse> {
    const events: ChatStreamEvent[] = [];
    const text = await collectText(this.#runner.run(this.#compose(req)), (ev) =>
      events.push(this.#toChatEvent(ev))
    );
    return { text: text || this.#fallbackResponse(req), events };
  }

  #compose(req: CortexSynthesizeRequest): ComposedRequest {
    const systemPrompt = req.systemPrompt ?? this.#buildDefaultPrompt(req);
    const historyText = req.context.working.map((e: unknown) => JSON.stringify(e)).join('\n');
    const systemTokens = estimateTokens(systemPrompt);
    const historyTokens = estimateTokens(historyText) + estimateTokens(req.stimulus.text);
    return {
      system: systemPrompt,
      messages: [{ role: 'user' as const, content: req.stimulus.text }],
      tools: req.tools ?? ({} as ToolSet),
      tier: req.tier,
      ctxHash: String(Date.now()),
      snapshot: null,
      budget: {
        systemTokens,
        historyTokens,
        snapshotTokens: 0,
        total: systemTokens + historyTokens,
        maxTokens: req.maxTokens ?? 0,
      },
    };
  }

  #toChatEvent(ev: ModelEvent): ChatStreamEvent {
    switch (ev.kind) {
      case 'text-delta':
        return { kind: 'text-delta', text: ev.text };
      case 'tool-call':
        return { kind: 'tool-call', toolName: ev.call.toolName, toolArgs: ev.call.args };
      case 'tool-result':
        return {
          kind: 'tool-result',
          toolName: ev.call.toolName,
          toolArgs: ev.call.args,
          toolResult: ev.result,
        };
      case 'finish':
        return { kind: 'finish', text: ev.text };
      case 'tool-error':
        return { kind: 'error', error: ev.error };
    }
  }

  #buildDefaultPrompt(req: CortexSynthesizeRequest): string {
    const derivations = req.derivations
      .map((d) => `- ${d.term}${d.truth ? ` ${formatTruth(d.truth)}` : ''}`)
      .join('\n');

    return [
      'You are a cognitive agent with access to symbolic reasoning engines.',
      'Synthesize a natural language response based on the input and any derivations.',
      '',
      derivations ? `Relevant derivations:\n${derivations}` : '',
      '',
      // Recalled context (TODO20 memory class): phases.recall gathers
      // episodic/semantic tiers per turn; they must reach the prompt or the
      // LM genuinely cannot answer from them. Working memory stays with the
      // prompt builder when one is configured (its declared input).
      contextSection('Recalled conversation (episodic memory)', req.context.episodic),
      contextSection('Recalled knowledge (semantic memory)', req.context.semantic),
      this.#promptBuilder
        ? this.#promptBuilder.build({
            ...req,
            workingMemory: req.context.working,
          })
        : contextSection('Working memory', req.context.working),
    ]
      .filter(Boolean)
      .join('\n');
  }

  #fallbackResponse(req: CortexSynthesizeRequest): string {
    return verbalizeDerivations(req.derivations);
  }
}
