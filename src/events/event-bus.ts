import { defaultLogger, type Logger } from '../util/logger';
import { getOrInsert } from '../util/collections';
import { ListenerBag } from './listener-bag';
import type { EventReceiver, EventUnsubscribe } from './types';

/**
 * A named-event fan-out: one listener bag per event name, dropped when empty.
 * Supports wildcard '*' listener that receives all events.
 *
 * `T` is constrained to `object` rather than to `Record<string, unknown>` because
 * an event-map *interface* has no index signature, and the index signature a
 * consumer had to add to satisfy the older constraint widened `keyof T` to
 * `string` — which is what let a bus accept an event name its map never declared.
 */
export class EventBus<T extends object = Record<string, unknown>> {
  private bags = new Map<string, ListenerBag<unknown>>();
  private readonly logger: Logger;

  // Batched emission for high-frequency events
  private readonly batchedEvents = new Set<string>();
  private readonly batchBuffers = new Map<string, unknown[]>();
  private readonly batchSize = 50;
  private readonly batchTimeoutMs = 10;
  private readonly batchTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // Reusable wildcard wrapper for zero-copy emission
  private readonly wildcardWrapper = { event: '', payload: undefined as unknown };

  constructor(logger: Logger = defaultLogger) {
    this.logger = logger;
  }

  /**
   * Enable batched emission for a specific event name.
   * Use for high-frequency events like 'derivation:accepted' to reduce overhead.
   */
  enableBatching(eventName: string, batchSize = 50, batchTimeoutMs = 10): void {
    this.batchedEvents.add(eventName);
    this.batchSize = batchSize;
    this.batchTimeoutMs = batchTimeoutMs;
  }

  /**
   * Disable batched emission for a specific event name.
   */
  disableBatching(eventName: string): void {
    this.batchedEvents.delete(eventName);
    this.flushBatch(eventName);
    const timer = this.batchTimers.get(eventName);
    if (timer) clearTimeout(timer);
  }

  on<K extends keyof T>(eventName: K & string, fn: EventReceiver<T[K]>): EventUnsubscribe {
    return this.#bag(eventName).on(fn as EventReceiver<unknown>);
  }

  once<K extends keyof T>(eventName: K & string, fn: EventReceiver<T[K]>): EventUnsubscribe {
    return this.#bag(eventName).once(fn as EventReceiver<unknown>);
  }

  #bag(name: string): ListenerBag<unknown> {
    return getOrInsert(this.bags, name, () => new ListenerBag(this.logger));
  }

  off<K extends keyof T>(eventName: K & string, fn: EventReceiver<T[K]>): void {
    const bag = this.bags.get(eventName);
    if (!bag) return;
    bag.off(fn as EventReceiver<unknown>);
    if (bag.size === 0) this.bags.delete(eventName);
  }

  /**
   * A signal declared with a `void` payload is emitted with no argument, so the
   * call site reads `emit('tick')` rather than `emit('tick', undefined)`. The
   * conditional tuple is what makes that optional for void signals while staying
   * required — and therefore checked — for every other one.
   */
  emit<K extends keyof T>(
    eventName: K & string,
    ...args: void extends T[K] ? [params?: T[K]] : [params: T[K]]
  ): void {
    const payload = args[0];

    // Batched emission for high-frequency events
    if (this.batchedEvents.has(eventName as string)) {
      this.#emitBatched(eventName as string, payload);
    } else {
      this.#emitDirect(eventName as string, payload);
    }
  }

  #emitDirect(eventName: string, payload: unknown): void {
    const bag = this.bags.get(eventName);
    if (bag) bag.emit(payload);

    // Also emit to wildcard listeners (zero-copy: reuse wrapper object)
    const wildcardBag = this.bags.get('*');
    if (wildcardBag) {
      this.wildcardWrapper.event = eventName;
      this.wildcardWrapper.payload = payload;
      wildcardBag.emit(this.wildcardWrapper);
    }

    if (bag && bag.size === 0) this.bags.delete(eventName);
    if (wildcardBag && wildcardBag.size === 0) this.bags.delete('*');
  }

  #emitBatched(eventName: string, payload: unknown): void {
    const buffer = getOrInsert(this.batchBuffers, eventName, () => []);
    buffer.push(payload);

    if (buffer.length >= this.batchSize) {
      this.flushBatch(eventName);
    } else {
      // Schedule flush if not already scheduled
      if (!this.batchTimers.has(eventName)) {
        const timer = setTimeout(() => this.flushBatch(eventName), this.batchTimeoutMs);
        this.batchTimers.set(eventName, timer);
      }
    }
  }

  /**
   * Flush any pending batched events for the given event name.
   */
  flushBatch(eventName: string): void {
    const buffer = this.batchBuffers.get(eventName);
    if (!buffer || buffer.length === 0) return;

    // Get listeners once
    const bag = this.bags.get(eventName);
    const wildcardBag = this.bags.get('*');

    // Emit all buffered events
    for (const payload of buffer) {
      if (bag) bag.emit(payload);
      if (wildcardBag) {
        this.wildcardWrapper.event = eventName;
        this.wildcardWrapper.payload = payload;
        wildcardBag.emit(this.wildcardWrapper);
      }
    }

    buffer.length = 0;

    // Clear timer
    const timer = this.batchTimers.get(eventName);
    if (timer) {
      clearTimeout(timer);
      this.batchTimers.delete(eventName);
    }

    if (bag && bag.size === 0) this.bags.delete(eventName);
    if (wildcardBag && wildcardBag.size === 0) this.bags.delete('*');
  }

  /**
   * Flush all pending batched events.
   */
  flushAllBatches(): void {
    for (const eventName of this.batchBuffers.keys()) {
      this.flushBatch(eventName);
    }
  }

  clear(): void {
    this.flushAllBatches();
    this.bags.clear();
    this.batchedEvents.clear();
    this.batchBuffers.clear();
    for (const timer of this.batchTimers.values()) clearTimeout(timer);
    this.batchTimers.clear();
  }

  listenerCount(eventName: string): number {
    return this.bags.get(eventName)?.size ?? 0;
  }
}
