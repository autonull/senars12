import { emitDomainEvent } from '@senars/util/event-sink';
import { DOMAIN_EVENTS } from '@senars/events';
import type { Bag, BagItem, BagOptions, PressureTransition, AikrBagOptions } from '@senars/util/bag-types';
import { PriorityBag } from '@senars/util/bag';
import { bagSlotErrors, resolveBagSlot } from './registration';

export type { BagSlotParams, ResolvedBagSlot } from './registration';
export type {
  Bag,
  BagItem,
  BagOptions,
  CyclesBudget,
  EvictStrategy,
  Histogram,
  PressureLevel,
  PressureListener,
  PressureTransition,
  RandomSource,
  InternalEntry,
  StoredEntry,
  AikrBagOptions,
  BagSamplingStrategy,
  AIKRProcessorOptions,
  ProcessOptions,
  AikrShellOptions,
} from '@senars/util/bag-types';
export { bagSlotErrors, resolveBagSlot } from './registration';
export { PriorityBag } from '@senars/util/bag';

/** Announce pressure transitions as domain events. */
const announcePressure = ({
  bagId,
  pressure,
  capacity,
  size,
  transition,
}: PressureTransition): void =>
  emitDomainEvent(DOMAIN_EVENTS.BAG_PRESSURE_TRANSITION, '', {
    bagId,
    pressure,
    capacity,
    size,
    transition,
  });

/** The one construction path for an AIKR bag: capacity is the caller's bound, the rest is knobs. */
export const createBag = <T extends BagItem>(options: BagOptions): Bag<T> =>
  new PriorityBag<T>({ onPressure: announcePressure, ...options });

/** Create an AIKR-bounded bag with shared defaults. */
export const createAikrBag = <T extends BagItem>(
  options: AikrBagOptions & Pick<BagOptions, 'clock' | 'id'> & { capacity: number }
): Bag<T> =>
  createBag<T>({
    capacity: options.capacity,
    forgetRate: options.forgetRate,
    decayRate: options.decayRate,
    rng: options.rng,
    ...(options.clock ? { clock: options.clock } : {}),
    ...(options.id ? { id: options.id } : {}),
  });