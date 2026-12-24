import { type Perception, perceptionKey } from '@senars/game/Game';
import type { EmbeddingPointer, JudgmentManifold } from '@senars/lm/system-one/types';
import type { ReasoningBudget } from '@senars/schemas';
import type { Focus } from './Focus';
import type { ReflexPrefetchContext, TickState } from './game-focus-types';

/** C1: semantic reflex judgment prefetching at the attend stage. */
export class ReflexPrefetcher {
  private context: ReflexPrefetchContext | null = null;
  private prefetchCalls = 0;

  setContext(context: ReflexPrefetchContext | null): void {
    this.context = context;
  }

  getCallCount(): number {
    return this.prefetchCalls;
  }

  async prefetch(focus: Focus, t: TickState): Promise<void> {
    if (!this.context) return;
    const { manifold, embeddingCache, budget } = this.context;
    const { observation, legalActionStrings: legalActions } = t;
    // One embedding for the whole stage, and only if some reflex asks for one:
    // `observation` is fixed across the loop, so serializing it per reflex wrote
    // the same text under a freshly-allocated string and read back the same
    // pointer every time.
    let embedded: Promise<EmbeddingPointer> | undefined;
    const embed = (): Promise<EmbeddingPointer> =>
      (embedded ??= embeddingCache.write(perceptionKey(observation)));
    for (const reflex of focus.reflexes) {
      const p = reflex as { prefetch?: unknown };
      if (typeof p.prefetch === 'function') {
        await (
          p.prefetch as (
            stateId: string,
            context: unknown,
            legalActions: string[],
            manifold: JudgmentManifold,
            budget: ReasoningBudget,
            observation?: Perception
          ) => Promise<void>
        )(observation.stateId, await embed(), legalActions, manifold, budget, observation);
        this.prefetchCalls++;
      }
    }
  }
}
