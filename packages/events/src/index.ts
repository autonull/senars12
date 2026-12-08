/**
 * Events — unified event taxonomy and emission.
 */

export { MAPPED_NAR_EVENTS, narEventToCognitive } from './bridge';
export * from './domain-event-taxonomy';
export * from './emitter';
// Legacy EventBus for backward compatibility
export { EventBus } from './event-bus';
export { ListenerBag } from './listener-bag';
export { PushQueue } from './push-queue';
export { Signal } from './signal';
// New unified event system
export * from './taxonomy';
export type { EventReceiver, EventUnsubscribe } from './types';
