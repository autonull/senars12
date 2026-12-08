/**
 * Unified middleware primitive (REFACTOR.todo4 Phase A).
 * The one onion dispatcher in the system: the agent's `MacroPhase` chain and
 * the transport's `MessageMiddleware` chain both run through it, so both get the
 * same double-`next()` guard instead of one of them having a permissive copy.
 */

import { SenarsError } from '@senars/errors/senars-error';

export type Middleware<C> = (ctx: C, next: () => Promise<void>) => Promise<void>;

/**
 * Onion-style dispatch for a middleware chain.
 * Throws if `next()` is called multiple times at the same index (guards against double-dispatch).
 */
export async function dispatch<C>(chain: readonly Middleware<C>[], ctx: C): Promise<void> {
  let index = -1;
  const next = async (i: number): Promise<void> => {
    if (i <= index) throw new SenarsError('next() called multiple times', 'OPERATION_ERROR');
    index = i;
    await chain[i]?.(ctx, () => next(i + 1));
  };
  await next(0);
}
