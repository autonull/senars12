import { emitDomainEvent } from '../agent/event-sink';
import { DOMAIN_EVENTS } from '../events';
import {
  type Bag,
  type BagItem,
  type BagOptions,
  type CyclesBudget,
  type EvictStrategy,
  type Histogram,
  type PressureLevel,
  type PressureListener,
  type PressureTransition,
  PriorityBag,
  type RandomSource,
} from '../util/bag';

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
} from '../util/bag';
export type { BagSlotParams, ResolvedBagSlot } from './registration';
export { bagSlotErrors, resolveBagSlot } from './registration';
export type { InternalEntry } from './types';
export { PriorityBag };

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
