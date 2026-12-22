/**
 * LM Provider Calls — bounded provider invocation for LM rules.
 *
 * The circuit breaker bounds failure count; the per-call deadline bounds
 * wall time so a provider that never resolves cannot hang every caller
 * (TODO29.a §0.8 finding 3).
 */

import { SenarsError } from '@senars/errors';
import { withTimeout } from '@senars/util/async';
import { CircuitBreaker } from '@senars/util/circuit-breaker';
import type { LMGenerateOptions } from '@senars/types/llm';
import type { ZodSchema } from 'zod';
import type { LMService } from '../lm-service';
import { LmCallTimeout } from './call-timeout';

/** Options for one bounded provider call. */
export interface BoundedCallOptions {
  readonly lm: LMService | null;
  readonly ruleId: string;
  readonly circuitBreaker: CircuitBreaker;
  readonly callTimeoutMs: number;
  readonly baseOptions?: Record<string, unknown> | undefined;
  readonly grammar?: unknown;
  readonly maxOutputTokens?: number;
}

/** One text call, bounded by the circuit breaker and the call deadline. */
export async function executeLMCall(
  prompt: string,
  opts: BoundedCallOptions,
  signal?: AbortSignal
): Promise<string | null> {
  if (!opts.lm) throw new SenarsError(`LM unavailable for rule ${opts.ruleId}`, 'OPERATION_ERROR');
  const base = (opts.baseOptions ?? {}) as LMGenerateOptions;
  const options: LMGenerateOptions = {
    ...base,
    signal,
    grammar: opts.grammar as string | undefined,
    maxOutputTokens: opts.maxOutputTokens,
  };
  // Universal failure escalation: attempt → temp+0.2 retry → null (symbolic fallback).
  return await opts.circuitBreaker.execute(async () =>
    withTimeout(
      opts.lm!.tryGenerateText(prompt, options),
      opts.callTimeoutMs,
      () => new LmCallTimeout(opts.ruleId, opts.callTimeoutMs)
    )
  );
}

/** One structured (schema-guided) call, falling back to plain text when unbound. */
export async function executeStructuredCall(
  prompt: string,
  opts: BoundedCallOptions,
  outputSchema: ZodSchema | undefined,
  signal?: AbortSignal
): Promise<string | null> {
  if (!opts.lm || !outputSchema) {
    return executeLMCall(prompt, opts, signal);
  }
  return opts.circuitBreaker.execute(async () =>
    JSON.stringify(
      await withTimeout(
        opts.lm!.generateObject(prompt, outputSchema as ZodSchema<unknown>, { signal }),
        opts.callTimeoutMs,
        () => new LmCallTimeout(opts.ruleId, opts.callTimeoutMs)
      )
    )
  );
}
