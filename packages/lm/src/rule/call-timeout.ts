/**
 * LM Call Timeout — the provider-call deadline error and its default bound.
 */

import { SenarsError } from '@senars/errors';

/**
 * A provider call that missed its deadline. Named so the caller can tell a
 * timeout from a refusal: both fall back to the symbolic body, and only one of
 * them is worth retrying later.
 */
export class LmCallTimeout extends SenarsError {
  constructor(
    readonly ruleId: string,
    readonly timeoutMs: number,
    options?: ErrorOptions
  ) {
    super(
      `LM rule ${ruleId} exceeded its ${timeoutMs}ms call deadline`,
      'TIMEOUT',
      {
        ruleId,
        timeoutMs,
      },
      options
    );
    this.name = 'LmCallTimeout';
  }
}

/** The default bound on one rule's provider call — the config's `lm.callTimeoutMs`. */
export const DEFAULT_CALL_TIMEOUT_MS = 8000;
