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

  constructor(logger: Logger = defaultLogger) {
    this.logger = logger;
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
    const bag = this.bags.get(eventName as string);
    if (bag) bag.emit(args[0]);
    
    // Also emit to wildcard listeners
    const wildcardBag = this.bags.get('*');
    if (wildcardBag) wildcardBag.emit({ event: eventName, payload: args[0] });
    
    if (bag && bag.size === 0) this.bags.delete(eventName as string);
    if (wildcardBag && wildcardBag.size === 0) this.bags.delete('*');
  }

  clear(): void {
    this.bags.clear();
  }

  listenerCount(eventName: string): number {
    return this.bags.get(eventName)?.size ?? 0;
  }
}
