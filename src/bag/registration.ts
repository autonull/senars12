import { unitInterval } from '@senars/config/boundary';
import { ConfigurationError } from '@senars/errors';
import type { RandomSource } from '@senars/util/random';
import type { Clock } from '@senars/util/clock';
import { formatIssues } from '@senars/util/diagnostics';
import { z } from 'zod';
import type { BagSlotParams, ResolvedBagSlot } from '@senars/util/bag-types';

/**
 * The `strategies.bag` slot's contract (TODO27 §11.4 — the last slot without one).
 *
 * A bag is not a strategy: bags are constructed per concept, so there is no
 * instance for a registry to hold. What the slot *does* have is its
 * configuration, and that is what this module validates — a typo is a
 * `ConfigurationError` at the boundary rather than a silently dropped knob.
 * There is no `type` to choose: `PriorityBag` is the only AIKR queue, so a name
 * for the choice would be a knob that cannot turn anything.
 */

const bagConfig = z
  .object({
    decayRate: unitInterval.optional(),
    forgetRate: unitInterval.optional(),
  })
  .strict();

export type { BagSlotParams, ResolvedBagSlot } from '@senars/util/bag-types';

/** Every error a `strategies.bag` slot can carry, phrased for `validateParameters`. */
export const bagSlotErrors = (slot: Partial<BagSlotParams> | undefined): string[] => {
  if (slot?.config === undefined) return [];
  const parsed = bagConfig.safeParse(slot.config);
  return parsed.success ? [] : [`strategies.bag.config: ${formatIssues(parsed.error.issues)}`];
};

/** The single read path for the slot: validated decay/forget knobs plus the memory's stream. */
export const resolveBagSlot = (
  slot: Partial<BagSlotParams> | undefined,
  rng?: RandomSource,
  clock?: Clock
): ResolvedBagSlot => {
  const errors = bagSlotErrors(slot);
  if (errors.length) throw new ConfigurationError(errors.join('; '));
  const parsed = slot?.config === undefined ? undefined : bagConfig.parse(slot.config);
  // Default decay rate of 0.01 matches Focus/task bag default when no config provided
  return { decayRate: parsed?.decayRate ?? 0.01, forgetRate: parsed?.forgetRate, rng, clock };
};