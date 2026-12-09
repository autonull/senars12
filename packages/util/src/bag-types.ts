/**
 * Unified Bag Types — single source of truth for all bag interfaces.
 *
 * Consolidates types from util/bag.ts, bag/registration.ts, and aikr-processor.ts
 * so every consumer imports from one place.
 */

import type { Clock } from '@senars/util/clock';
import type { RandomSource } from '@senars/util/random';

export type { RandomSource };

/** Base item every bag holds. */
export interface BagItem {
  readonly id: string;
  priority: number;
  readonly decayRate?: number;
  readonly forgetRate?: number;
  readonly stamp?: unknown;
}

/** Bag configuration options. */
export interface BagOptions {
  /** Maximum items the bag holds. Required. */
  capacity: number;
  /** Called when pressure crosses a threshold (eviction, warning, etc.). */
  onPressure?: (transition: PressureTransition) => void;
  /** Clock for time-dependent policies. Defaults to system clock. */
  clock?: Clock;
  /** RNG for stochastic policies. Defaults to ambient. */
  rng?: RandomSource;
  /** Base decay rate for all items (per second). Defaults to 0. */
  decayRate?: number;
  /** Base forget rate for all items (per second). Defaults to 0. */
  forgetRate?: number;
  /** Unique bag identifier for events. Defaults to generated id. */
  id?: string;
  /** Eviction strategy when capacity is reached. Defaults to 'priority'. */
  evictStrategy?: EvictStrategy;
}

/** How the bag reacts when it is over capacity. */
export type EvictStrategy = 'priority' | 'fifo' | 'lru' | 'random';

/** Internal entry with bag-managed fields. */
export interface InternalEntry<T extends BagItem> extends BagItem {
  readonly _insertedAt: number;
  _lastAccessedAt: number;
  _accessCount: number;
  _currentPriority: number;
  /** The original item, preserving methods and non-enumerable properties. */
  readonly _item: T;
}

/** The pressure level the bag reports. */
export type PressureLevel = 'normal' | 'elevated' | 'critical';

/** A pressure transition event. */
export interface PressureTransition {
  bagId: string;
  pressure: PressureLevel;
  capacity: number;
  size: number;
  transition: 'normal->elevated' | 'elevated->critical' | 'critical->elevated' | 'elevated->normal';
}

/** Listener for pressure transitions. */
export type PressureListener = (transition: PressureTransition) => void;

/** A bag with cycle-oriented budget (focus, drives). */
export interface CyclesBudget {
  cycles: number;
  depth?: number;
}

/** The bag interface — what a bag is, not how it works. */
export interface Bag<T extends BagItem> {
  /** The bag's unique identifier. */
  readonly id: string;
  /** Current number of items. */
  readonly size: number;
  /** Configured capacity. */
  readonly capacity: number;
  /** Get current pressure level. */
  pressure(): PressureLevel;
  /** Base decay rate for all items (per second). */
  decayRateValue: number;
  /** Base forget rate for all items (per second). */
  forgetRateValue?: number;
  /** Add an item; returns false if eviction failed or item rejected. */
  add(item: T): boolean;
  /** Remove an item by id. */
  remove(id: string): boolean;
  /** Remove all items matching a predicate. */
  removeAll(predicate: (item: T) => boolean): number;
  /** Alias for removeAll. */
  removeMany(predicate: (item: T) => boolean): number;
  /** Get an item by id. */
  get(id: string): T | undefined;
  /** Get all items as array, sorted by priority descending. */
  all(): T[];
  /** Get all items as array (alias for all()). */
  toArray(): T[];
  /** Get all items as iterator. */
  values(): IterableIterator<T>;
  /** Iterate entries as [item, priority] pairs. */
  entries(): IterableIterator<[T, number]>;
  /** Update an item's priority. */
  updatePriority(id: string, priority: number): boolean;
  /** Set the eviction strategy. */
  setEvictStrategy(strategy: EvictStrategy): void;
  /** Evict one item using the given strategy (or current strategy if not provided). */
  evict(strategy?: EvictStrategy): boolean;
  /** Decay all priorities by the configured rate. */
  decay(): void;
  /** Sample items from the bag (priority-proportional). */
  sample(count: number): T[];
  /** Get the highest-priority item without removing it. */
  peek(): T | undefined;
  /** Find first item matching predicate. */
  find(predicate: (item: T) => boolean): T | undefined;
  /** Get the bag version (for synchronization). */
  readonly version: number;
  /** Register a pressure listener. */
  onPressure(listener: PressureListener): () => void;
  /** Clear all items. */
  clear(): void;
}

/** Bag slot configuration for strategies registry. */
export interface BagSlotParams {
  config?: Record<string, unknown>;
}

/** Resolved bag slot with validated knobs plus injected services. */
export interface ResolvedBagSlot {
  decayRate?: number;
  forgetRate?: number;
  /** The memory's randomness. One stream for every bag it builds and for the link
   *  layer's random-forget policy, so seeding a NAR seeds the memory path. */
  rng?: RandomSource;
  /** The memory's clock. Bag already took one for createdAt/lastAccessedAt;
   *  a concept stamps its own the same way and reads it through this slot. */
  clock?: Clock;
}

/** Shared options for AIKR-bounded bags (capacity, pressure, decay, budget). */
export interface AikrBagOptions {
  /** Bag capacity (AIKR bound). */
  capacity?: number;
  /**
   * Pressure threshold below which processing is inert
   * (default 0.7).
   */
  pressureThreshold?: number;
  /** Priority floor below which decayed items are forgotten (bag forgetRate). */
  forgetRate?: number;
  /** Exponential priority decay per second (bag decayRate; default 0 = no time decay). */
  decayRate?: number;
  /** Default items examined per pass (default 4). */
  budget?: number;
  /** Injected randomness for sampling (default ambientRng). */
  rng?: RandomSource;
}

/** Sampling strategy for bag items. */
export interface BagSamplingStrategy<T extends BagItem> {
  readonly name: string;
  readonly description: string;
  /** Select up to `budget` items; never mutates the source array. */
  select(items: T[], budget: number, rng: RandomSource): T[];
}

/** Options for AIKR processor. */
export interface AIKRProcessorOptions<TIn extends BagItem, TOut = unknown> {
  /** The bounded, decaying accumulation bag. */
  bag: Bag<TIn>;
  /** Sampling strategy for the process stage (default softmax T=1.0). */
  samplingStrategy?: BagSamplingStrategy<TIn>;
  /**
   * Pressure threshold below which `processIfPressured` is inert
   * (default 0.7).
   */
  pressureThreshold?: number;
  rng?: RandomSource;
  /** The actual work over sampled items; may be async and abortable. */
  process: (items: TIn[], signal?: AbortSignal) => Promise<TOut[]> | TOut[];
}

/** Process options for AIKR processor. */
export interface ProcessOptions {
  budget?: number;
  signal?: AbortSignal;
}

/** Options for AIKR shell (six delegating stages). */
export interface AikrShellOptions<TIn extends BagItem, TOut, TView = TOut, TAdmit = TIn>
  extends AikrBagOptions,
    Pick<BagOptions, 'clock' | 'id'> {
  /** Bag capacity (AIKR bound) — the one bound a process must choose for itself. */
  capacity: number;
  /** Project a bagged candidate onto the domain value `peek` reports. */
  view: (item: TIn) => TView;
  /** Public admit input → bagged candidate; defaults to the identity. */
  admit?: (value: TAdmit) => TIn;
  /** Name the sampling strategy reports under. */
  samplingStrategy: string;
  /** Select up to `budget` accumulated candidates; never mutates the source array. */
  select: (items: TIn[], budget: number, rng: RandomSource) => TIn[];
  /** The actual work over sampled items; may be async and abortable. */
  process: (items: TIn[], signal?: AbortSignal) => Promise<TOut[]> | TOut[];
}

/** Minimal entry shape for storage backends (Fenwick tree, etc.). */
export interface StoredEntry<T extends BagItem> {
  item: T;
  createdAt: number;
  lastAccessedAt: number;
}

/** Histogram for tracking distributions. */
export interface Histogram {
  readonly edges: readonly number[];
  readonly counts: readonly number[];
  readonly total: number;
  readonly min: number;
  readonly max: number;
  readonly mean: number;
  /** Record a value. */
  record?(value: number): void;
  /** Get percentile. */
  percentile?(p: number): number;
  /** Clear the histogram. */
  clear?(): void;
}