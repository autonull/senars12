import { SenarsError } from '@senars/errors';
import { createLMStats, type LMExecutionStats, recordLMCall } from '@senars/types/llm';
import { stopwatch } from '@senars/util/async';
import { CircuitBreaker } from '@senars/util/circuit-breaker';
import { errMsg } from '@senars/util/error';
import { parseJsonOr } from '@senars/util/fs';
import type { ZodSchema } from 'zod';
import type { Term } from '@senars/terms';
import type { Task, TaskType } from '@senars/types';
import { type NAREventMap, type NarEventBus } from '@senars/types';
import type { LMRuleConfig, LMService, ModelRuleStats } from '../lm-service';
import {
  generateTasks,
  generateTasksFromStructured,
  parseStructuredResponse,
  processResponse,
  validateStructured,
  resolveSystemOneMethod,
  type ConstitutionContext,
  type SystemOneAdapter,
} from './task-generation';
import { DEFAULT_CALL_TIMEOUT_MS, LmCallTimeout } from './call-timeout';
import { executeLMCall, executeStructuredCall, type BoundedCallOptions } from './execution';
import { buildLMContext as buildLMContextFrom } from './prompt';
import { generatePrompt as generatePromptFrom } from './prompt';
import { selectV2PromptFn } from './prompt';
import { LMResponseParser } from './response-parser';
import { type LMContext, type ValidationResult } from './types';
import type { LMRuleConfigV2 } from './types-v2';

export { DEFAULT_CALL_TIMEOUT_MS, LmCallTimeout } from './call-timeout';

/**
 * Conformance with the core's contract is structural and is checked where it is
 * relied on: `RuleProcessor.registerModelRule` takes a `ModelRule` and this
 * class is what the layer hands it (`facade/index.ts` `initializeLMRules`), so a
 * member added to `ModelRule` and not provided here fails the build at that
 * call rather than at runtime (TODO29.a §5.2).
 */

export type { ParsedLMResponse, StructuredLMOutput } from './response-parser';
export { LMResponseParser } from './response-parser';
export type { LMContext, ValidationResult } from './types';
export type { LMRuleConfigV2 } from './types-v2';

export class LMRule {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly priority: number;
  readonly sync = false as const;
  readonly taskType: TaskType;
  readonly condition: Term; // NEW: real term for RuleGraph matching

  private enabled: boolean;
  private readonly lm: LMService | null;
  private readonly baseConfig: LMRuleConfig;
  /** Whether this rule declares a symbolic body — a model call that fails still derives. */
  readonly hasSymbolicFallback: boolean;
  private readonly v2Config: LMRuleConfigV2;
  private readonly circuitBreaker: CircuitBreaker;
  private readonly callTimeoutMs: number;
  private eventBus: NarEventBus | null;
  private stats: LMExecutionStats = createLMStats();
  private toolDispatcher?: (tool: string, args: Record<string, unknown>) => Promise<unknown>;
  private readonly enableTools: boolean;
  private readonly constitutionAware: boolean;
  private nar?: {
    checkConstitutionViolation(task: Task): boolean;
    getConstitution(): Task[];
    getSystemOneDispatcher?():
      | {
          proposeAndJudge(
            context: any,
            synthesisQuery: any,
            judgmentQueries: readonly any[],
            budget: any
          ): Promise<any>;
        }
      | undefined;
  };
  private systemOneAdapter?: SystemOneAdapter;
  private readonly outputSchema?: ZodSchema;
  private readonly inputSchema?: ZodSchema;
  private readonly validateFn?: (output: unknown) => ValidationResult;
  private readonly v2PromptFn?: (input: unknown, context: LMContext) => string;

  constructor(id: string, lm: LMService | null, config: LMRuleConfig | LMRuleConfigV2 = {}) {
    const v2 = config as LMRuleConfigV2;
    this.id = id;
    this.name = config.name ?? id;
    this.description = config.description ?? 'LM-based inference rule';
    this.category = config.category ?? 'general';
    this.priority = config.priority ?? 1.0;
    this.taskType = v2.taskType ?? 'belief';
    // NEW: condition term for RuleGraph matching — synthesize from name for backward compat
    this.condition = v2.condition ?? ({ kind: 'atom', symbol: this.name } as Term);
    this.enabled = config.enabled ?? true;
    this.lm = lm;
    this.v2Config = v2;
    this.baseConfig = config as LMRuleConfig;
    this.hasSymbolicFallback = typeof this.baseConfig.fallback === 'function';
    this.outputSchema = v2.outputSchema;
    this.inputSchema = v2.inputSchema;
    this.validateFn = v2.validate as ((output: unknown) => ValidationResult) | undefined;
    this.constitutionAware = v2.constitutionAware ?? false;
    this.v2PromptFn = selectV2PromptFn(config, v2);
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: 5,
      resetTimeoutMs: 60000,
      successThreshold: 1,
      quiet: true,
    });
    this.callTimeoutMs = (config as LMRuleConfig).callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS;
    this.eventBus = null;
    this.enableTools = v2.enableTools ?? false;
  }

  setEventBus(eventBus: NarEventBus): void {
    this.eventBus = eventBus;
  }

  setNAR(nar: {
    checkConstitutionViolation(task: Task): boolean;
    getConstitution(): Task[];
  }): void {
    this.nar = nar;
  }

  setToolDispatcher(
    dispatcher: (tool: string, args: Record<string, unknown>) => Promise<unknown>
  ): void {
    this.toolDispatcher = dispatcher;
  }

  setSystemOneAdapter(adapter: SystemOneAdapter): void {
    this.systemOneAdapter = adapter;
  }

  canApply(primary: Term, secondary?: Term, context?: Record<string, unknown>): boolean {
    return !this.getSkipReason(primary, secondary, context);
  }

  async apply(
    primary: Term,
    secondary?: Term,
    context?: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<Task[]> {
    const skipReason = this.getSkipReason(primary, secondary, context);
    if (skipReason || signal?.aborted) {
      if (skipReason)
        this.emitSystemEvent('system:lm.rule:skipped', {
          ruleId: this.id,
          ruleName: this.name,
          reason: skipReason,
          timestamp: Date.now(),
        });
      return [];
    }

    // System One adapter fast path (§8 dispositions). Translation falls through
    // to the generative LM on empty; REPLACE rules (meta-reasoning,
    // uncertainty-calibration) never reach the generative path.
    const systemOneMethod = resolveSystemOneMethod(this.id, this.systemOneAdapter);
    if (systemOneMethod) {
      try {
        const tasks = await systemOneMethod(primary, context);
        if (tasks.length > 0 || this.id !== 'lm-narsese-translation') {
          this.emitSystemEvent('system:lm.rule:applied', {
            ruleId: this.id,
            ruleName: this.name,
            primaryTerm: primary.toString(),
            secondaryTerm: secondary?.toString(),
            tasksProduced: tasks.length,
            durationMs: 0,
            timestamp: Date.now(),
            schema: 'system-one',
          });
          return tasks;
        }
      } catch (e) {
        this.emitEvent('lm.failure', {
          ruleId: this.id,
          error: `System One adapter failed: ${e}`,
          duration: 0,
          timestamp: Date.now(),
        });
        // REPLACE rules never reach the generative path — degrade to the
        // symbolic fallback ([] when none). Translation falls through to LM.
        if (this.id !== 'lm-narsese-translation') {
          return this.applyFallback(primary, secondary, context);
        }
      }
    }

    const elapsed = stopwatch();

    try {
      const lmContext = this.buildLMContext(primary, secondary, context);
      const prompt = this.generatePrompt(primary, secondary, lmContext, context);
      this.emitEvent('lm.prompt', {
        ruleId: this.id,
        ruleName: this.name,
        prompt,
        timestamp: Date.now(),
      });

      let response: string | null;
      const usedStructured = !!this.outputSchema;
      if (usedStructured) {
        response = await this.executeStructured(prompt, signal);
      } else {
        response = await this.executeLM(prompt, signal);
      }

      if (!response) {
        recordLMCall(this.stats, false, elapsed());
        return this.applyFallback(primary, secondary, context);
      }

      if (usedStructured) {
        this.emitSystemEvent('system:lm.rule:structured', {
          ruleId: this.id,
          schema: this.outputSchema!.description ?? 'unknown',
          output: response,
          timestamp: Date.now(),
        });
      }

      // Tool delegation for structured output
      if (usedStructured && this.enableTools && this.toolDispatcher) {
        const delegated = await this.tryToolDelegation(
          response,
          primary,
          secondary,
          context,
          signal
        );
        if (delegated) {
          response = delegated;
          this.emitSystemEvent('system:lm.rule:structured', {
            ruleId: this.id,
            schema: this.outputSchema!.description ?? 'unknown',
            output: response,
            timestamp: Date.now(),
          });
        }
      }

      const duration = elapsed();
      this.emitEvent('lm.response', {
        ruleId: this.id,
        prompt,
        response,
        duration,
        timestamp: Date.now(),
      });

      const tasks = this.processAndGenerate(response, primary, secondary, lmContext, context);
      recordLMCall(this.stats, true, duration, prompt.length + response.length);
      this.emitSystemEvent('system:lm.rule:applied', {
        ruleId: this.id,
        ruleName: this.name,
        primaryTerm: primary.toString(),
        secondaryTerm: secondary?.toString(),
        tasksProduced: tasks.length,
        durationMs: duration,
        timestamp: Date.now(),
        schema: usedStructured ? (this.outputSchema!.description ?? 'unknown') : undefined,
      });
      return tasks;
    } catch (error) {
      const duration = elapsed();
      this.emitEvent('lm.failure', {
        ruleId: this.id,
        error: errMsg(error),
        duration,
        timestamp: Date.now(),
      });
      if ((error as Error).name === 'AbortError') throw error;
      recordLMCall(this.stats, false, duration);
      return this.applyFallback(primary, secondary, context);
    }
  }

  getStats(): ModelRuleStats {
    return {
      id: this.id,
      name: this.name,
      enabled: this.enabled,
      stats: this.stats,
      circuitState: this.circuitBreaker.state,
    };
  }

  enable(): void {
    this.enabled = true;
  }

  disable(): void {
    this.enabled = false;
  }

  reset(): void {
    this.circuitBreaker.reset();
    this.stats = createLMStats();
  }

  private getSkipReason(
    primary: Term,
    secondary?: Term,
    context?: Record<string, unknown>
  ): NAREventMap['system:lm.rule:skipped']['reason'] | null {
    if (!this.enabled) return 'disabled';
    if (this.circuitBreaker.state === 'open') return 'circuit_open';
    if (!this.lm || !primary) return 'disabled';
    if (!this.baseConfig.singlePremise && !secondary) return 'single_premise_missing';
    if (
      this.baseConfig.activationCondition &&
      !this.baseConfig.activationCondition(primary, secondary, context)
    )
      return 'activation_failed';
    return null;
  }

  private buildLMContext(
    primary: Term,
    secondary?: Term,
    context?: Record<string, unknown>
  ): LMContext {
    return buildLMContextFrom(primary, secondary, context);
  }

  private emitEvent(eventName: string, data: unknown): void {
    if (this.eventBus) this.eventBus.emit(eventName, data);
  }

  /**
   * The `system:` half of the same bus, keeping its compile-time key check.
   *
   * This class held two bus fields, two setters and two emitters for one bus —
   * the composition root assigned the same object to both — so a rule wired by
   * one setter and read by the other published nothing. One field, one emit
   * path; only the key vocabulary differs.
   */
  private emitSystemEvent(event: keyof NAREventMap, data: unknown): void {
    this.emitEvent(event as string, data);
  }

  /**
   * One provider call, bounded. The circuit breaker bounds *failure count* and
   * its `resetTimeoutMs` governs a half-open probe rather than an in-flight
   * call, so a provider that never resolves hung every caller until this
   * deadline existed (TODO29.a §0.8 finding 3).
   */
  #boundedCallOptions(): BoundedCallOptions {
    return {
      lm: this.lm,
      ruleId: this.id,
      circuitBreaker: this.circuitBreaker,
      callTimeoutMs: this.callTimeoutMs,
      baseOptions: this.baseConfig.lmOptions,
      grammar: this.baseConfig.grammar,
      maxOutputTokens: this.baseConfig.maxOutputTokens,
    };
  }

  private async executeLM(prompt: string, signal?: AbortSignal): Promise<string | null> {
    return executeLMCall(prompt, this.#boundedCallOptions(), signal);
  }

  private async executeStructured(prompt: string, signal?: AbortSignal): Promise<string | null> {
    return executeStructuredCall(prompt, this.#boundedCallOptions(), this.outputSchema, signal);
  }

  private async tryToolDelegation(
    response: string,
    primary: Term,
    secondary: Term | undefined,
    context: Record<string, unknown> | undefined,
    signal?: AbortSignal
  ): Promise<string | null> {
    const parsed = parseJsonOr<unknown>(response, null);
    if (!parsed || typeof parsed !== 'object' || !('tool' in parsed) || !('args' in parsed))
      return null;
    const { tool, args } = parsed as { tool: unknown; args: unknown };
    if (typeof tool !== 'string' || !tool || typeof args !== 'object' || args === null) return null;
    if (signal?.aborted) return null;
    try {
      const toolResult = await this.toolDispatcher!(tool, args as Record<string, unknown>);
      const toolContext = { ...context, toolResult };
      return await this.executeStructured(
        this.generatePrompt(
          primary,
          secondary,
          this.buildLMContext(primary, secondary, toolContext),
          toolContext
        ),
        signal
      );
    } catch (e) {
      this.emitEvent('lm.tool-error', {
        ruleId: this.id,
        tool,
        error: errMsg(e),
        timestamp: Date.now(),
      });
      return null;
    }
  }

  private generatePrompt(
    primary: Term,
    secondary: Term | undefined,
    lmContext: LMContext,
    context?: Record<string, unknown>
  ): string {
    return generatePromptFrom(
      primary,
      secondary,
      lmContext,
      { v2PromptFn: this.v2PromptFn, baseConfig: this.baseConfig },
      context
    );
  }

  /** Pure-NAL symbolic fallback on LM failure; null → skip, [] → silent degrade. */
  private applyFallback(
    primary: Term,
    secondary: Term | undefined,
    context?: Record<string, unknown>
  ): Task[] {
    const fallback = this.baseConfig.fallback;
    if (!fallback) return [];
    const tasks = fallback(primary, secondary, context) as Task[] | null;
    this.emitEvent('lm.fallback', {
      ruleId: this.id,
      primaryTerm: primary.toString(),
      tasksProduced: tasks?.length ?? 0,
      timestamp: Date.now(),
    });
    return tasks ?? [];
  }

  /** Turn an LM response into tasks, via structured schema or processors. */
  private processAndGenerate(
    response: string,
    primary: Term,
    secondary: Term | undefined,
    lmContext: LMContext,
    context?: Record<string, unknown>
  ): Task[] {
    if (this.outputSchema) {
      const parsed = parseStructuredResponse(response);
      if (!validateStructured(parsed, this.validateFn)) return [];
      return generateTasksFromStructured(parsed as Record<string, unknown>, primary, this.taskType);
    }
    const processed = processResponse(
      response,
      primary,
      secondary,
      context,
      this.baseConfig.responseProcessor
    );
    return generateTasks(
      processed,
      primary,
      secondary,
      context,
      this.baseConfig.taskGenerator,
      this.taskType,
      this.#constitution
    );
  }

  /** Constitution context: refusal check plus the system event emitted on violation. */
  get #constitution(): ConstitutionContext {
    return {
      constitutionAware: this.constitutionAware,
      nar: this.nar,
      onViolation: (term) =>
        this.emitSystemEvent('system:lm.rule:constitution-violation', {
          ruleId: this.id,
          term,
          clause: 'constitution conflict',
          timestamp: Date.now(),
        }),
    };
  }
}
