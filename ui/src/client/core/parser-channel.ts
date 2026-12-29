/**
 * Correlation for `parser.translate` → `parser.translate.result`, mirroring the
 * reasoning control channel: a request id settles exactly the promise that asked
 * for it, and a request the engine never answers times out instead of hanging.
 */
import type { ParserTranslateResult } from '@senars/protocol/index';

const TRANSLATE_TIMEOUT_MS = 12_000;

interface PendingTranslation {
  resolve(result: ParserTranslateResult): void;
  timeout: ReturnType<typeof setTimeout>;
}

let nextRequestId = 1;
const pending = new Map<string, PendingTranslation>();

/** Reserve a request id and the promise its result settles. */
export function awaitParserTranslation(signal?: AbortSignal): {
  requestId: string;
  result: Promise<ParserTranslateResult | null>;
} {
  const requestId = `parse-${nextRequestId++}`;
  if (signal?.aborted) {
    return { requestId, result: Promise.resolve(null) };
  }
  const result = new Promise<ParserTranslateResult | null>((resolve) => {
    const settle = (value: ParserTranslateResult | null): void => {
      pending.delete(requestId);
      resolve(value);
    };
    const timeout = setTimeout(() => {
      settle({
        type: 'parser.translate.result',
        requestId,
        ok: false,
        rejection: 'LM translation timed out.',
        candidates: [],
      });
    }, TRANSLATE_TIMEOUT_MS);
    pending.set(requestId, {
      resolve: (value) => {
        clearTimeout(timeout);
        settle(value);
      },
      timeout,
    });
    signal?.addEventListener(
      'abort',
      () => {
        const entry = pending.get(requestId);
        if (!entry) return;
        clearTimeout(entry.timeout);
        settle(null);
      },
      { once: true }
    );
  });
  return { requestId, result };
}

/** Settle the translation the engine just answered; unknown ids are ignored. */
export function settleParserTranslation(result: ParserTranslateResult): void {
  const entry = pending.get(result.requestId);
  if (!entry) return;
  entry.resolve(result);
}
