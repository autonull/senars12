import type { TermTruth } from '@senars/terms/truth';
import { formatTruth } from '@senars/terms/truth';
import { BoundedRing } from '@senars/util/collections';
import { degrade } from '@senars/util/error';
import { createLogger } from '@senars/util/logger';
import { clamp01 } from '@senars/util/numeric';
import { TermTruthSchema } from '@senars/util/truth-schema';
import { type ZodSchema, z } from 'zod';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { Memory } from '@senars/memory';
import type { Term } from '@senars/terms';
import { TermMap } from '@senars/terms';
import { Truth } from '@senars/kernel/truth';
import { createTask, type Task } from '@senars/types';
import { admitTasks } from './admit';
import { topBeliefTasks } from './context';
import { parseEnrichmentResponse } from './enrichment';

import type { LMService } from './lm-service';
import { lmTaskWeight } from './task-weights';

/** Drop-oldest bound on the pattern history kept for later LM context. */
const RECENT_PATTERN_LIMIT = 20;

const ValidationSchema = z.object({
  verdict: z.enum(['valid', 'invalid', 'uncertain']),
  novelty: z.number().optional(),
  utility: z.number().optional(),
  explanation: z.string().optional(),
  revisedTruth: TermTruthSchema.optional(),
});

const ContradictionSchema = z.object({
  explanation: z.string().optional(),
  resolution: z.enum(['merge', 'reject-one', 'keep-both', 'revise']),
  revisedNarsese: z.string().optional(),
  revisedTruth: TermTruthSchema.optional(),
});

const PatternsSchema = z.object({
  patterns: z.array(
    z.object({
      pattern: z.string(),
      type: z.string(),
      confidence: z.number().optional(),
      examples: z.array(z.string()).optional(),
    })
  ),
});

export interface FeedbackConfig {
  enableBidirectionalFeedback: boolean;
  enableValidation: boolean;
  enableContextEnrichment: boolean;
  enableContradictionExplanation: boolean;
  enablePatternExtraction: boolean;
  maxContextConcepts: number;
  minConfidenceForFeedback: number;
  maxContradictionAttempts: number;
}

export interface ValidationFeedback {
  originalHypothesis: Task;
  validationResult: 'confirmed' | 'contradicted' | 'inconclusive';
  evidence: Task[];
  revisedTruth?: Truth;
  derivationChain: string[];
  explanation?: string;
  novelty?: number;
  utility?: number;
}

export interface ContradictionExplanation {
  beliefA: Task;
  beliefB: Task;
  explanation: string;
  revisedBelief?: Task;
  resolutionStrategy: 'merge' | 'reject-one' | 'keep-both' | 'revise';
}

export interface ExtractedPattern {
  pattern: string;
  confidence: number;
  examples: string[];
  type: string;
}

export class BidirectionalFeedbackLoop {
  private readonly memory: Memory;
  private readonly lmService: LMService;
  private readonly config: FeedbackConfig;
  private readonly logger: ReturnType<typeof createLogger>;
  private pendingValidations: TermMap<ValidationFeedback> = new TermMap();
  private readonly recentPatterns = new BoundedRing<ExtractedPattern>(RECENT_PATTERN_LIMIT);

  private recordPatterns(patterns: ExtractedPattern[]): void {
    for (const pattern of patterns) this.recentPatterns.push(pattern);
  }

  constructor(
    memory: Memory,
    lmService: LMService,
    private readonly gates: GateRegistry,
    config: Partial<FeedbackConfig> = {}
  ) {
    this.memory = memory;
    this.lmService = lmService;
    this.logger = createLogger({ scope: 'lm:feedback' });
    this.config = {
      enableBidirectionalFeedback: true,
      enableValidation: true,
      enableContextEnrichment: true,
      enableContradictionExplanation: true,
      enablePatternExtraction: true,
      maxContextConcepts: 5,
      minConfidenceForFeedback: 0.6,
      maxContradictionAttempts: 3,
      ...config,
    };
  }

  /**
   * The one structured-output ladder, which is why each site below says only
   * `generateObject`: `LMService.generateObject` already retries structured
   * output as a JSON-mode text round trip when a provider's native path fails,
   * so the `catch → generateText → reparse` arm each of these three sites
   * spelled out was a third layer over it — a weaker parser, and an extra
   * provider call on every failure. What is left to express is the last resort
   * only validation has: reading a verdict out of prose.
   *
   * The try covers the call and nothing else. Before, a throw from a local
   * transform on the way out was caught here and answered with a second LM call
   * through a different parser.
   */
  private async structured<T>(
    prompt: string,
    schema: ZodSchema<T>,
    onFailure: string
  ): Promise<T | null> {
    return degrade(
      this.logger,
      onFailure,
      () => this.lmService.generateObject(prompt, schema, { task: 'structured' }),
      () => null
    );
  }

  /** The prose last resort: read a verdict out of a reply that ignored the schema. */
  private async legacyValidation(
    prompt: string,
    hypothesis: Task,
    context: Task[]
  ): Promise<ValidationFeedback | null> {
    const response = await degrade(
      this.logger,
      'Failed to validate hypothesis (degraded)',
      () => this.lmService.generateText(prompt),
      () => null
    );
    return response === null ? null : this.parseLegacyValidation(response, hypothesis, context);
  }

  async processHypothesis(hypothesis: Task): Promise<ValidationFeedback | null> {
    if (!this.config.enableBidirectionalFeedback || !this.config.enableValidation) {
      return null;
    }

    const context = this.getContextBeliefs();
    const validationPrompt = this.buildStructuredValidationPrompt(hypothesis, context);

    const obj = await this.structured(
      validationPrompt,
      ValidationSchema,
      'Failed to validate hypothesis'
    );
    const validation = obj
      ? this.applyValidation(obj, hypothesis, context)
      : await this.legacyValidation(validationPrompt, hypothesis, context);
    if (validation) {
      await this.injectValidationResult(validation);
      this.pendingValidations.set(hypothesis.term, validation);
    }
    return validation;
  }

  private applyValidation(
    obj: z.infer<typeof ValidationSchema>,
    hypothesis: Task,
    context: Task[]
  ): ValidationFeedback | null {
    let result: 'confirmed' | 'contradicted' | 'inconclusive' = 'inconclusive';
    if (obj.verdict === 'valid') result = 'confirmed';
    else if (obj.verdict === 'invalid') result = 'contradicted';

    return {
      originalHypothesis: hypothesis,
      validationResult: result,
      evidence: context,
      revisedTruth: this.reviseTruth(obj.revisedTruth, hypothesis.truth, result),
      derivationChain: [hypothesis.term.toString()],
      explanation: obj.explanation,
      novelty: obj.novelty,
      utility: obj.utility,
    };
  }

  private reviseTruth(
    revised: TermTruth | undefined,
    current: Truth | undefined,
    result: 'confirmed' | 'contradicted' | 'inconclusive'
  ): Truth | undefined {
    if (revised) return Truth.normalize(revised.f, revised.c);
    if (!current) return undefined;
    if (result === 'confirmed') return Truth.reinforce(current);
    if (result === 'contradicted') return Truth.contradict(current);
    return undefined;
  }

  async explainContradiction(
    beliefA: Task,
    beliefB: Task
  ): Promise<ContradictionExplanation | null> {
    if (!this.config.enableContradictionExplanation) return null;

    const prompt = `Two beliefs in memory appear contradictory. Analyze and explain.

Belief A: ${beliefA.term.toString()} ${beliefA.truth ? formatTruth(beliefA.truth) : ''}
Belief B: ${beliefB.term.toString()} ${beliefB.truth ? formatTruth(beliefB.truth) : ''}

Provide a JSON response:
{
  "explanation": "Why these contradict and which is more likely correct",
  "resolution": "merge|reject-one|keep-both|revise",
  "revisedNarsese": "If revision needed, the revised Narsese statement",
  "revisedTruth": {"f": 0.8, "c": 0.7}
}`;

    const obj = await this.structured(
      prompt,
      ContradictionSchema,
      'Failed to explain contradiction'
    );
    return obj ? this.applyContradiction(obj, beliefA, beliefB) : null;
  }

  private applyContradiction(
    obj: z.infer<typeof ContradictionSchema>,
    beliefA: Task,
    beliefB: Task
  ): ContradictionExplanation | null {
    let revisedBelief: Task | undefined;
    if (obj.revisedNarsese && obj.revisedTruth) {
      revisedBelief = createTask(
        { kind: 'atom' as const, symbol: obj.revisedNarsese } as Term,
        'belief',
        Truth.create(obj.revisedTruth.f, obj.revisedTruth.c),
        lmTaskWeight('revision')
      );
    }

    return {
      beliefA,
      beliefB,
      explanation: obj.explanation ?? 'Contradiction analyzed',
      revisedBelief,
      resolutionStrategy: obj.resolution,
    };
  }

  async extractPatterns(derivations: Task[]): Promise<ExtractedPattern[]> {
    if (!this.config.enablePatternExtraction || derivations.length < 3) return [];

    const chainStr = derivations.map((d) => d.term.toString()).join(' → ');
    const prompt = `Analyze this derivation chain and extract reusable reasoning patterns.

Chain: ${chainStr}

Identify 1-3 patterns that could be applied to similar problems.
Respond with JSON:
{
  "patterns": [
    {
      "pattern": "description of the pattern",
      "type": "transitivity|analogy|causal|induction|deduction",
      "confidence": 0.8,
      "examples": ["example application"]
    }
  ]
}`;

    const obj = await this.structured(prompt, PatternsSchema, 'Failed to extract patterns');
    if (!obj) return [];
    const patterns = this.applyPatterns(obj.patterns);
    this.recordPatterns(patterns);
    return patterns;
  }

  private applyPatterns(
    patterns: Array<{ pattern: string; type: string; confidence?: number; examples?: string[] }>
  ): ExtractedPattern[] {
    return patterns
      .filter((p) => typeof p.pattern === 'string' && typeof p.type === 'string')
      .map((p) => ({
        pattern: p.pattern,
        type: p.type,
        confidence: clamp01(p.confidence ?? 0.5),
        examples: p.examples ?? [],
      }));
  }

  async enrichContextWithDerivations(derivations: Task[]): Promise<void> {
    if (!this.config.enableContextEnrichment || derivations.length === 0) {
      return;
    }

    for (const derivation of derivations.slice(0, this.config.maxContextConcepts)) {
      const concept = this.memory.getConcept(derivation.term);
      if (!concept) continue;
      const connectionCount =
        concept.beliefBag.size + concept.questionBag.size + concept.goalBag.size;
      if (connectionCount >= 3) continue;

      const enrichmentPrompt = this.buildEnrichmentPrompt(derivation.term, derivations);
      const response = await degrade(
        this.logger,
        `Failed to enrich context for concept: ${derivation.term}`,
        () => this.lmService.generateText(enrichmentPrompt, { task: 'structured' }),
        () => null
      );
      if (response === null) continue;

      await admitTasks(
        this.memory,
        parseEnrichmentResponse(response).hypotheses,
        'llm',
        this.gates
      );
    }
  }

  getPendingValidations(): ValidationFeedback[] {
    return Array.from(this.pendingValidations.values());
  }

  getRecentPatterns(): ExtractedPattern[] {
    return this.recentPatterns.toArray();
  }

  clearPendingValidations(): void {
    this.pendingValidations.clear();
  }

  private getContextBeliefs(): Task[] {
    return topBeliefTasks(this.memory, {
      limit: this.config.maxContextConcepts,
      minConfidence: this.config.minConfidenceForFeedback,
    });
  }

  private buildStructuredValidationPrompt(hypothesis: Task, context: Task[]): string {
    const contextStr = context
      .map((t) => `${t.term.toString()}: ${formatTruth(t.truth)}`)
      .join('\n');

    return `You are validating a hypothesis against known context.

Context beliefs:
${contextStr}

Hypothesis: ${hypothesis.term.toString()} ${hypothesis.truth ? formatTruth(hypothesis.truth) : ''}

Evaluate on three dimensions:
1. Validity: Is it consistent with context?
2. Novelty: Does it provide new information beyond existing beliefs?
3. Utility: Is it useful for reasoning?

Respond with JSON:
{
  "verdict": "valid|invalid|uncertain",
  "novelty": 0.7,
  "utility": 0.8,
  "explanation": "Brief explanation",
  "revisedTruth": {"f": 0.85, "c": 0.75}
}`;
  }

  private parseLegacyValidation(
    response: string,
    hypothesis: Task,
    context: Task[]
  ): ValidationFeedback | null {
    const normalized = response.trim().toUpperCase();
    const result: 'confirmed' | 'contradicted' | 'inconclusive' = normalized.startsWith('VALID')
      ? 'confirmed'
      : normalized.startsWith('INVALID')
        ? 'contradicted'
        : 'inconclusive';

    return {
      originalHypothesis: hypothesis,
      validationResult: result,
      evidence: context,
      revisedTruth: this.reviseTruth(undefined, hypothesis.truth, result),
      derivationChain: [hypothesis.term.toString()],
    };
  }

  private async injectValidationResult(validation: ValidationFeedback): Promise<void> {
    if (validation.revisedTruth && validation.originalHypothesis.truth) {
      const revisedTask = createTask(
        validation.originalHypothesis.term,
        'belief',
        validation.revisedTruth,
        lmTaskWeight('revision')
      );
      await admitTasks(this.memory, [revisedTask], 'llm', this.gates);
    }
  }

  private buildEnrichmentPrompt(term: Term, derivations: Task[]): string {
    const derivationStr = derivations.map((d) => d.term.toString()).join(', ');

    return `Given the concept "${term.toString()}" and related derivations: ${derivationStr}

Suggest 1-3 bridging hypotheses that could connect this concept to other concepts in the system.
Respond in Narsese format, one per line.`;
  }
}

export const createBidirectionalFeedbackLoop = (
  memory: Memory,
  lmService: LMService,
  gates: GateRegistry,
  config?: Partial<FeedbackConfig>
): BidirectionalFeedbackLoop => {
  return new BidirectionalFeedbackLoop(memory, lmService, gates, config);
};
