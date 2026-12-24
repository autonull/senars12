/** Shared bridge handler map types and registration helper. */

import type { CognitiveEvent } from '@senars/schemas/cognitive-events';

export type Handler = (data: unknown) => CognitiveEvent | null;

/** Add handler for both old and new event names. */
export function addHandler(
  map: Map<string, Handler>,
  oldName: string,
  newName: string,
  handler: Handler
): void {
  map.set(oldName, handler);
  map.set(newName, handler);
}
