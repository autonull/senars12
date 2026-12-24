import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import type { NAREventMap } from '@senars/types/events';
import type { Handler } from './bridge-common';
import { registerCognitionBridgeHandlers } from './bridge-handlers-cognition';
import { registerCoreBridgeHandlers } from './bridge-handlers-core';

/**
 * Every NAR event becomes an `engine: 'nar'` cognitive event. The origin is the
 * nar discriminant, not a parameter: `kernel` and `proposer` events are minted
 * at their own construction sites, and threading an origin through here could
 * only ever have produced a `'kernel'` event the nar type does not admit.
 *
 * Each handler is a one-line `mintCognitiveEvent` — the payload is checked
 * against the schema's own variant, and the timestamp and correlation id are
 * stamped by the mint rather than restated per handler. A tool event keeps the
 * timestamp it was raised at, because that is the latency being measured.
 */
const handlers = new Map<string, Handler>();

registerCoreBridgeHandlers(handlers);
registerCognitionBridgeHandlers(handlers);

export function narEventToCognitive(
  event: keyof NAREventMap,
  data: NAREventMap[keyof NAREventMap]
): CognitiveEvent | null {
  const handler = handlers.get(event as string);
  if (!handler) return null;
  return handler(data);
}

/** All NAR event keys that have a CognitiveEvent mapping. */
export const MAPPED_NAR_EVENTS: Array<keyof NAREventMap> = [...handlers.keys()] as Array<
  keyof NAREventMap
>;
