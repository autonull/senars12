import type { ReasoningBudget } from '@senars/schemas';
import { collectUpTo, takeFirst } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { createLogger } from '@senars/util/logger';
import { splitLines } from '@senars/util/text';
import type { LMService } from '../lm-service';
import type {
  CognitiveContext,
  CortexHealth,
  GenerativeCortex,
  SynthesisProposition,
  SynthesisQuery,
} from './types';
import { NO_COST, nextCandidateSlot, synthesisCandidateCount } from './types';

const logger = createLogger({ scope: 'lm:system-one:cortex' });

export interface LMServiceCortexConfig {
  lmService: LMService;
  grammar?: string;
  temperature?: number;
  /** H2/X16: explicit model id binding (e.g. 'cloud:quality') for all Cortex calls. */
  model?: string;
}

export class LMServiceCortex implements GenerativeCortex {
  readonly #lmService: LMService;
  #defaultGrammar: string;
  readonly #temperature: number;
  #model?: string;

  constructor(config: LMServiceCortexConfig) {
    this.#lmService = config.lmService;
    this.#defaultGrammar = config.grammar ?? 'narsese-term';
    this.#temperature = config.temperature ?? 0;
    this.#model = config.model;
  }

  /** Diagnostic introspection (Phase F, audit M4) — replaces private-name `?.` chains. */
  describe(): { grammar: string; temperature: number; model?: string } {
    return { grammar: this.#defaultGrammar, temperature: this.#temperature, model: this.#model };
  }

  /** Runtime tuning for the `.cortex model|grammar` CLI commands (audit M4). */
  setRuntimeTuning(tuning: { grammar?: string; model?: string }): void {
    if (tuning.grammar !== undefined) this.#defaultGrammar = tuning.grammar;
    if (tuning.model !== undefined) this.#model = tuning.model;
  }

  async *synthesize(
    context: CognitiveContext,
    query: SynthesisQuery,
    _budget: ReasoningBudget
  ): AsyncGenerator<SynthesisProposition> {
    const maxCandidates = synthesisCandidateCount(query);
    const grammar = query.grammar ?? this.#defaultGrammar;

    const prompt =
      query.promptOverride ?? this.buildPrompt(context, query.instruction, maxCandidates);

    try {
      const text = await this.#lmService.generateText(prompt, {
        temperature: this.#temperature,
        grammar,
        model: this.#model,
      });

      const candidates = this.parseCandidates(text, maxCandidates);

      yield {
        kind: 'synthesize',
        candidates,
        cost: NO_COST,
      };
    } catch (error) {
      // A failed generation proposes nothing. Placeholder candidate slots
      // must never enter judgment/admission as if the LM had proposed them.
      logger.warn('Cortex generation failed; synthesizing no candidates', { error: errMsg(error) });
      return;
    }
  }

  health(): CortexHealth {
    return { provider: 'lm-service', breakerOpen: false };
  }

  private buildPrompt(
    context: CognitiveContext,
    instruction: string,
    maxCandidates: number
  ): string {
    const beliefs = takeFirst(context.topBeliefs, 5).join('\n');
    const goals = takeFirst(context.topGoals, 3).join('\n');
    const wm = takeFirst(context.workingMemory, 3).join('\n');

    return `Top Beliefs:
${beliefs || '(none)'}

Top Goals:
${goals || '(none)'}

Working Memory:
${wm || '(none)'}

Instruction: ${instruction}

Generate up to ${maxCandidates} Narsese candidates. One per line, no extra text.`;
  }

  private parseCandidates(text: string, maxCandidates: number): string[] {
    const lines = splitLines(text).filter((l) => !l.startsWith('#') && !l.startsWith('//'));

    // Strip potential markdown code fences
    const candidates = collectUpTo(lines, maxCandidates, (line) => {
      const cleaned = line
        .replace(/^```\w*\n?/, '')
        .replace(/\n?```$/, '')
        .trim();
      return cleaned || undefined;
    });

    while (candidates.length < maxCandidates) {
      candidates.push(nextCandidateSlot(candidates.length));
    }

    return candidates.slice(0, maxCandidates);
  }
}

export function createLMServiceCortex(config: LMServiceCortexConfig): GenerativeCortex {
  return new LMServiceCortex(config);
}
