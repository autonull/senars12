import type { AttentionModel } from '@senars/strategies/types';
import type { TermMapEntry } from '@senars/terms';
import { perPart } from '@senars/util/collections';
import type { Concept } from './concept';
import type { ResolvedMemoryConfig } from './config';
import type { MemoryPorts } from './ports/index';
import type { EvictionReport } from './pressure';
import { evictUnderPressure } from './pressure';

export interface ConsolidationContext {
  readonly memory: MemoryPorts;
  readonly config: ResolvedMemoryConfig;
  readonly attentionModel: AttentionModel;
  readonly cyclesSinceConsolidation: number;
  setCycles(cycles: number): void;
  decayAll(cyclesElapsed: number): void;
  recordEviction(report: EvictionReport): void;
  applyLinkDecay(rate: number): void;
  updateAllFocus(): void;
}

export function consolidateMemory(
  context: ConsolidationContext,
  opts?: { cycleCount?: number }
): void {
  const interval = context.config.consolidationInterval;
  const cycles = context.cyclesSinceConsolidation + 1;
  if (cycles < interval) {
    context.setCycles(cycles);
    return;
  }
  // The interval that actually elapsed, not a literal 1: `decay` takes the
  // cycles it is to deduct over, and consolidation on an interval of 10 is a
  // ten-cycle decay.
  const cyclesElapsed = perPart(cycles, interval);
  context.setCycles(0);

  context.attentionModel.tick(context.memory, opts?.cycleCount ?? cyclesElapsed);
  context.decayAll(cyclesElapsed);
  context.recordEviction(evictUnderPressure(context.memory));
  context.applyLinkDecay(context.config.linkDecayRate);
  context.updateAllFocus();
}

/**
 * The one decay sweep in the system, reached from consolidation and nowhere
 * else — so what a concept forgets is a function of elapsed consolidation
 * intervals rather than of how many times a sampler read the store (TODO29.a
 * §5.4). A concept already at zero stays there: its decay is zero times the
 * rate, so skipping it changes no value and saves the write. Under pressure the
 * tail of drained concepts is the majority of the population.
 */
export function decayConcepts(
  entries: TermMapEntry<Concept>[],
  attentionModel: AttentionModel,
  cyclesElapsed: number,
  rate: number,
  invalidate: () => void
): void {
  for (let i = 0; i < entries.length; i++) {
    const concept = entries[i]!.value;
    if (concept.priority <= 0) continue;
    const decay = attentionModel.decay(concept, cyclesElapsed, rate);
    if (decay !== 0) concept.writeAttention({ reason: 'decay', amount: decay });
  }
  invalidate();
}
