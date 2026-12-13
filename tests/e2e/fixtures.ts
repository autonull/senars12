/**
 * Shared NAR construction for e2e tests — one place to express the deterministic
 * baseline config so type drift in `NARConfig`/`CognitiveParameters` breaks here, not
 * in a dozen hand-rolled literals.
 */

import type { NARConfig } from '@senars/agent';
import { CognitiveRegistry, DEFAULT_CONFIG } from '@senars/agent';
import { type CognitiveParameters, DEFAULT_COGNITIVE_PARAMETERS } from '@senars/config';
import { MockEmbeddingGenerator } from '@senars/memory';
import { deepMerge } from '@senars/util/object';

/** Deterministic default registry with every built-in strategy registered. */
export const e2eStrategyRegistry = (): CognitiveRegistry => {
  const registry = new CognitiveRegistry();
  registry.initializeDefaults();
  return registry;
};

/** Deterministic cognitive parameters: LM off, tracing on, no CPU throttle. */
export const e2eCognitiveParams = (
  overrides?: DeepPartial<CognitiveParameters>
): CognitiveParameters =>
  deepMerge(
    deepMerge(DEFAULT_COGNITIVE_PARAMETERS, {
      strategies: {
        sampling: { type: 'priority' },
        premise: { type: 'default-formation' },
        derivation: { type: 'default' },
        lmRule: { type: 'priority', maxRules: 10 },
        attention: { type: 'simple' },
      },
      lm: { enabled: false },
    }) as CognitiveParameters,
    overrides
  );

/**
 * Baseline e2e `NARConfig`: no LM, no tools, no throttle, full concept budget.
 * Embeddings are the deterministic double by direct construction (ADR 0013):
 * scenario traces are recorded against it, and the real embedder is covered
 * by the unit/conformance suites — never an ambient settings accident.
 */
export const e2eNARConfig = (overrides?: Partial<NARConfig>): NARConfig => ({
  ...DEFAULT_CONFIG,
  embeddingGenerator: new MockEmbeddingGenerator(),
  cpuThrottleMs: 0,
  enableTools: false,
  enableSelf: false,
  enableRLFP: false,
  cognitiveParams: e2eCognitiveParams(),
  strategyRegistry: e2eStrategyRegistry(),
  ...overrides,
});

type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

/**
 * Polls `predicate` until it yields a defined value; rejects on timeout.
 * A throwing predicate rejects too: on a timer tick the throw would
 * otherwise escape uncaught and the promise would never settle (S69).
 */
export const waitFor = <T>(predicate: () => T | undefined, timeoutMs = 15_000): Promise<T> =>
  new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      let result: T | undefined;
      try {
        result = predicate();
      } catch (err) {
        return reject(err instanceof Error ? err : new Error(String(err)));
      }
      if (result !== undefined) return resolve(result);
      if (Date.now() - start > timeoutMs) return reject(new Error('waitFor timed out'));
      setTimeout(check, 20);
    };
    check();
  });

/** Resolves with the first message in the (growing) buffer matching `predicate`. */
export const waitForMessage = <T>(
  messages: readonly T[],
  predicate: (message: T) => boolean,
  timeoutMs = 5000
): Promise<T> =>
  waitFor(() => messages.find(predicate), timeoutMs).catch((err: unknown) => {
    throw new Error(
      `waitForMessage timed out: ${err instanceof Error ? err.message : String(err)}`
    );
  });
