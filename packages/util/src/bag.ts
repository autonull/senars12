/**
 * AIKR Bag — the unified priority bag substrate.
 *
 * This is the single bag implementation used by every layer:
 * the NAR's attention bags, the focus bags, the drive bags,
 * the learning bags, the proposal bags, and the mining bags.
 * One substrate, one policy, one import.
 */

import { SenarsError } from '@senars/errors/senars-error';
import { createLogger } from './logger';
import type {
  BagItem,
  BagOptions,
  EvictStrategy,
  InternalEntry,
  PressureLevel,
  PressureTransition,
  PressureListener,
  CyclesBudget,
  Histogram,
  Bag,
} from './bag-types';
import { ambientRng, shuffleInPlace, weightedSample } from './random';

// Re-export the consolidated types
export type {
  BagItem,
  BagOptions,
  EvictStrategy,
  InternalEntry,
  PressureLevel,
  PressureTransition,
  PressureListener,
  CyclesBudget,
  Histogram,
  Bag,
};

const logger = createLogger({ scope: 'util:bag' });

/** Monotonic bag serial — uniqueness without entropy. */
let bagSerial = 0;
const nextBagSerial = (): number => bagSerial++;

import type { RandomSource as RandomSourceType } from './random';

/** The bag interface — what a bag is, not how it works. */
// Re-exported from ../bag/types above

/** Bounded priority bag — the one implementation. */
export class PriorityBag<T extends BagItem> implements Bag<T> {
  readonly id: string;
  readonly capacity: number;
  #evictStrategy: EvictStrategy;
  readonly #clock: () => number;
  readonly #rng: RandomSourceType;
  #decayRate: number;
  #forgetRate: number;
  #onPressure?: PressureListener;
  #items = new Map<string, InternalEntry<T>>();
  #pressure: PressureLevel = 'normal';
  #version = 0;
  #sortedCache: T[] | null = null;
  #sortedDirty = true;

  // Cached prefix sums for fast weighted sampling
  #sampleCacheVersion = 0;
  #prefixSums: number[] | null = null;
  #prefixSumItems: T[] | null = null;
  #positiveCount = 0;

  // Incremental tracking for O(1) eviction
  #minPriorityEntry: InternalEntry<T> | null = null;
  // O(1) peek cache - tracks the max priority entry
  #peekCache: InternalEntry<T> | null = null;
  #oldestEntry: InternalEntry<T> | null = null;
  #lruEntry: InternalEntry<T> | null = null;

  constructor(options: BagOptions) {
    this.capacity = options.capacity;
    this.#evictStrategy = options.evictStrategy ?? 'priority';
    this.#clock = options.clock ?? (() => Date.now());
    this.#rng = options.rng ?? ambientRng;
    // Informational id only: clock + monotonic counter, never an entropy draw
    // (a seeded run's bags must not reach Math.random just to be named).
    this.id = options.id ?? `bag-${this.#clock()}-${nextBagSerial()}`;
    this.#decayRate = options.decayRate ?? 0;
    this.#forgetRate = options.forgetRate ?? 0;
    this.#onPressure = options.onPressure;
  }

  get size(): number {
    return this.#items.size;
  }

  pressure(): PressureLevel {
    return this.#pressure;
  }

  get decayRateValue(): number {
    return this.#decayRate;
  }

  set decayRateValue(value: number) {
    this.#decayRate = value;
  }

  get forgetRateValue(): number | undefined {
    return this.#forgetRate;
  }

  set forgetRateValue(value: number | undefined) {
    this.#forgetRate = value ?? 0;
  }

  get version(): number {
    return this.#version;
  }

  add(item: T): boolean {
    if (this.#items.size >= this.capacity) {
      if (!this.#evict()) {
        return false;
      }
    }

    const now = this.#clock();
    const entry: InternalEntry<T> = {
      ...item,
      _insertedAt: now,
      _lastAccessedAt: now,
      _accessCount: 0,
      _currentPriority: item.priority,
      _item: item,
    };

    this.#items.set(item.id, entry);
    this.#version++;
    this.#invalidateCache();
    this.#updateTracking(entry);
    this.#updatePressure();
    return true;
  }

  remove(id: string): boolean {
    const entry = this.#items.get(id);
    if (!entry) return false;

    this.#items.delete(id);
    this.#version++;
    this.#invalidateCache();
    this.#removeTracking(entry);
    this.#updatePressure();
    return true;
  }

  removeAll(predicate: (item: T) => boolean): number {
    let count = 0;
    for (const [id, entry] of this.#items) {
      if (predicate(entry._item)) {
        this.#items.delete(id);
        this.#removeTracking(entry);
        count++;
      }
    }
    if (count > 0) {
      this.#version++;
      this.#invalidateCache();
      this.#updatePressure();
    }
    return count;
  }

  removeMany(predicate: (item: T) => boolean): number {
    return this.removeAll(predicate);
  }

  get(id: string): T | undefined {
    const entry = this.#items.get(id);
    if (entry) {
      entry._lastAccessedAt = this.#clock();
      entry._accessCount++;
      this.#updateTracking(entry);
    }
    return entry?._item;
  }

  all(): T[] {
    return this.#ensureSorted();
  }

  toArray(): T[] {
    return this.all();
  }

  *values(): IterableIterator<T> {
    for (const entry of this.#items.values()) {
      yield entry._item;
    }
  }

  *entries(): IterableIterator<[T, number]> {
    for (const entry of this.#items.values()) {
      yield [entry._item, entry._currentPriority];
    }
  }

  updatePriority(id: string, priority: number): boolean {
    const entry = this.#items.get(id);
    if (!entry) return false;

    entry._currentPriority = priority;
    entry.priority = priority;
    entry._item.priority = priority;
    this.#version++;
    this.#invalidateCache();
    this.#updateTracking(entry);
    return true;
  }

  setEvictStrategy(strategy: EvictStrategy): void {
    this.#evictStrategy = strategy;
  }

  evict(strategy?: EvictStrategy): boolean {
    const originalStrategy = this.#evictStrategy;
    if (strategy) {
      this.#evictStrategy = strategy;
    }
    const result = this.#evict();
    if (strategy) {
      this.#evictStrategy = originalStrategy;
    }
    return result;
  }

  #evict(): boolean {
    if (this.#items.size === 0) return false;
    let victimId: string | null = null;
    switch (this.#evictStrategy) {
      case 'priority': {
        if (this.#minPriorityEntry !== null) {
          victimId = this.#minPriorityEntry.id;
        }
        break;
      }
      case 'fifo': {
        if (this.#oldestEntry !== null) {
          victimId = this.#oldestEntry.id;
        }
        break;
      }
      case 'lru': {
        if (this.#lruEntry !== null) {
          victimId = this.#lruEntry.id;
        }
        break;
      }
      case 'random': {
        const entries = Array.from(this.#items.keys());
        victimId = entries[Math.floor(this.#rng() * entries.length)]!;
        break;
      }
    }
    if (victimId) {
      const entry = this.#items.get(victimId);
      this.#items.delete(victimId);
      if (entry) {
        this.#removeTracking(entry);
        if (this.#peekCache === entry) {
          this.#peekCache = null;
        }
      }
      this.#version++;
      this.#invalidateCache();
      return true;
    }
    return false;
  }

  decay(): void {
    if (this.#decayRate <= 0 && this.#forgetRate <= 0) return;

    const now = this.#clock();
    for (const entry of this.#items.values()) {
      const ageSeconds = (now - entry._lastAccessedAt) / 1000;
      if (this.#decayRate > 0) {
        entry._currentPriority *= Math.exp(-this.#decayRate * ageSeconds);
        entry.priority = entry._currentPriority;
        entry._item.priority = entry._currentPriority;
      }
      if (this.#forgetRate > 0 && entry._currentPriority < this.#forgetRate) {
        // Mark for removal by setting priority very low
        entry._currentPriority = -1;
      }
    }

    // Remove forgotten items
    if (this.#forgetRate > 0) {
      const toRemove: string[] = [];
      for (const [id, entry] of this.#items) {
        if (entry._currentPriority < 0) {
          toRemove.push(id);
        }
      }
      for (const id of toRemove) {
        const entry = this.#items.get(id);
        if (entry) {
          this.#items.delete(id);
          this.#removeTracking(entry);
        }
      }
    }

    this.#version++;
    this.#invalidateCache();
    this.#updatePressure();
  }

  sample(count: number): T[] {
    if (!(count > 0)) return [];
    if (this.#items.size === 0) return [];

    // Build prefix sums for weighted sampling
    if (this.#sampleCacheVersion !== this.#version) {
      this.#buildSampleCache();
    }

    const results: T[] = [];
    const prefixItems = this.#prefixSumItems;
    const prefixSums = this.#prefixSums;
    if (!prefixItems || !prefixSums || prefixItems.length === 0) return results;

    const n = prefixItems.length;
    const totalWeight = prefixSums[n - 1] ?? 0;
    if (totalWeight <= 0) return prefixItems.slice(0, count);

    const wanted = Math.min(count, this.#positiveCount);
    while (results.length < wanted) {
      const target = this.#rng() * totalWeight;
      let idx = 0;
      // Binary search on prefix sums
      let low = 0, high = n - 1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if ((prefixSums[mid] ?? 0) < target) {
          low = mid + 1;
        } else {
          high = mid - 1;
          idx = mid;
        }
      }
      const picked = prefixItems[idx];
      if (picked && !results.includes(picked)) {
        results.push(picked);
      }
    }
    return results;
  }

  peek(): T | undefined {
    if (this.#items.size === 0) return undefined;
    if (this.#peekCache !== null) {
      return this.#peekCache._item;
    }
    if (!this.#sortedDirty && this.#sortedCache && this.#sortedCache.length > 0) {
      return this.#sortedCache[0];
    }
    let bestEntry: InternalEntry<T> | null = null;
    let bestPriority = -Infinity;
    for (const entry of this.#items.values()) {
      if (entry._currentPriority > bestPriority) {
        bestPriority = entry._currentPriority;
        bestEntry = entry;
      }
    }
    this.#peekCache = bestEntry;
    return bestEntry?._item;
  }

  find(predicate: (item: T) => boolean): T | undefined {
    for (const entry of this.#items.values()) {
      if (predicate(entry._item)) {
        return entry._item;
      }
    }
    return undefined;
  }

  onPressure(listener: PressureListener): () => void {
    const existing = this.#onPressure;
    this.#onPressure = (t) => {
      existing?.(t);
      listener(t);
    };
    return () => {
      if (this.#onPressure === listener) {
        this.#onPressure = undefined;
      }
    };
  }

  clear(): void {
    this.#items.clear();
    this.#minPriorityEntry = null;
    this.#oldestEntry = null;
    this.#lruEntry = null;
    this.#peekCache = null;
    this.#version++;
    this.#invalidateCache();
    this.#updatePressure();
  }

  #invalidateCache(): void {
    this.#sortedDirty = true;
    this.#sortedCache = null;
    this.#peekCache = null;
    this.#sampleCacheVersion = 0;
    this.#prefixSums = null;
    this.#prefixSumItems = null;
    this.#positiveCount = 0;
  }

  #ensureSorted(): T[] {
    if (this.#sortedDirty) {
      this.#sortedCache = Array.from(this.#items.values())
        .sort((a, b) => b._currentPriority - a._currentPriority)
        .map((entry) => entry._item);
      this.#sortedDirty = false;
    }
    return this.#sortedCache ?? [];
  }

  #buildSampleCache(): void {
    const sorted = this.#ensureSorted();
    this.#prefixSumItems = sorted;
    this.#prefixSums = new Array(sorted.length);
    let sum = 0;
    this.#positiveCount = 0;
    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i];
      if (item) {
        sum += item.priority;
        if (item.priority > 0) this.#positiveCount++;
        this.#prefixSums[i] = sum;
      }
    }
    this.#sampleCacheVersion = this.#version;
  }

  #updateTracking(entry: InternalEntry<T>): void {
    // Update min priority entry
    if (this.#minPriorityEntry === null || entry._currentPriority < this.#minPriorityEntry._currentPriority) {
      this.#minPriorityEntry = entry;
    } else if (this.#minPriorityEntry === entry) {
      // The min entry might have changed priority, re-scan
      let min: InternalEntry<T> | null = null;
      for (const e of this.#items.values()) {
        if (min === null || e._currentPriority < min._currentPriority) {
          min = e;
        }
      }
      this.#minPriorityEntry = min;
    }

    // Update oldest entry (FIFO)
    if (this.#oldestEntry === null || entry._insertedAt < this.#oldestEntry._insertedAt) {
      this.#oldestEntry = entry;
    }

    // Update LRU entry
    if (this.#lruEntry === null || entry._lastAccessedAt < this.#lruEntry._lastAccessedAt) {
      this.#lruEntry = entry;
    }

    // Update peek cache
    if (this.#peekCache === null || entry._currentPriority > this.#peekCache._currentPriority) {
      this.#peekCache = entry;
    }
  }

  #removeTracking(entry: InternalEntry<T>): void {
    if (this.#minPriorityEntry === entry) {
      this.#minPriorityEntry = null;
    }
    if (this.#oldestEntry === entry) {
      this.#oldestEntry = null;
    }
    if (this.#lruEntry === entry) {
      this.#lruEntry = null;
    }
    if (this.#peekCache === entry) {
      this.#peekCache = null;
    }
  }

  #updatePressure(): void {
    const utilization = this.#items.size / this.capacity;
    const newPressure: PressureLevel =
      utilization >= 0.95 ? 'critical' : utilization >= 0.75 ? 'elevated' : 'normal';
    if (newPressure !== this.#pressure) {
      const transition: PressureTransition = {
        bagId: this.id,
        pressure: newPressure,
        capacity: this.capacity,
        size: this.#items.size,
        transition: `${this.#pressure}->${newPressure}` as PressureTransition['transition'],
      };
      this.#pressure = newPressure;
      this.#onPressure?.(transition);
    }
  }
}