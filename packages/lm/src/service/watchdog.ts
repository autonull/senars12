import { SenarsError } from '@senars/errors';

export type WatchdogPhase = 'first-token' | 'stall' | 'total';

export const DEFAULT_LM_TIMEOUTS = {
  firstTokenMs: 30_000,
  stallMs: 10_000,
  totalMs: 500_000,
} as const;

export type WatchdogTimeouts = {
  readonly firstTokenMs?: number;
  readonly stallMs?: number;
  readonly totalMs?: number;
};

export class LMWatchdogError extends SenarsError {
  constructor(readonly phase: WatchdogPhase, timeoutMs: number) {
    super(`LM stream ${phase} timeout after ${timeoutMs}ms`, 'TIMEOUT', { phase, timeoutMs });
    this.name = 'LMWatchdogError';
  }
}

export type StreamWatchdog = {
  readonly signal: AbortSignal;
  /** Call on every received chunk: disarms first-token, resets stall. */
  observe(): void;
  /** Call on completion or cancellation to release timers. */
  close(): void;
};

/** Independent first-token, stall, and total watchdogs backed by one AbortSignal. */
export function createStreamWatchdog(
  options: WatchdogTimeouts & { signal?: AbortSignal } = {}
): StreamWatchdog {
  const firstTokenMs = options.firstTokenMs ?? DEFAULT_LM_TIMEOUTS.firstTokenMs;
  const stallMs = options.stallMs ?? DEFAULT_LM_TIMEOUTS.stallMs;
  const totalMs = options.totalMs ?? DEFAULT_LM_TIMEOUTS.totalMs;
  const controller = new AbortController();
  let firstToken = firstTokenMs > 0
    ? setTimeout(() => controller.abort(new LMWatchdogError('first-token', firstTokenMs)), firstTokenMs)
    : undefined;
  let stall: ReturnType<typeof setTimeout> | undefined;
  const total = totalMs > 0
    ? setTimeout(() => controller.abort(new LMWatchdogError('total', totalMs)), totalMs)
    : undefined;

  const armStall = (): void => {
    if (stall) clearTimeout(stall);
    stall = stallMs > 0
      ? setTimeout(() => controller.abort(new LMWatchdogError('stall', stallMs)), stallMs)
      : undefined;
  };
  const onExternalAbort = (): void => controller.abort(options.signal?.reason);
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  return {
    signal: controller.signal,
    observe(): void {
      if (firstToken) {
        clearTimeout(firstToken);
        firstToken = undefined;
      }
      armStall();
    },
    close(): void {
      if (firstToken) clearTimeout(firstToken);
      if (stall) clearTimeout(stall);
      if (total) clearTimeout(total);
      options.signal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

/** Bound a promise-based generation with independent first-token, stall and total watchdogs. */
export async function withWatchdog<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options: WatchdogTimeouts & { signal?: AbortSignal } = {}
): Promise<T> {
  const watchdog = createStreamWatchdog(options);
  const aborted = new Promise<never>((_, reject) => {
    watchdog.signal.addEventListener('abort', () => reject(watchdog.signal.reason), { once: true });
  });
  try {
    return await Promise.race([operation(watchdog.signal), aborted]);
  } finally {
    watchdog.close();
  }
}

/** Abort and cancel a stream when any watchdog phase trips. */
export function withStreamWatchdog<T>(
  stream: ReadableStream<T>,
  options: WatchdogTimeouts & { signal?: AbortSignal } = {}
): ReadableStream<T> {
  const watchdog = createStreamWatchdog(options);
  let pulled = false;
  let closed = false;
  let controller: ReadableStreamDefaultController<T> | undefined;
  const reader = stream.getReader();
  const onAbort = (): void => {
    watchdog.close();
    if (!pulled) void stream.cancel(watchdog.signal.reason);
    void reader.cancel(watchdog.signal.reason).catch(() => undefined);
    if (!closed) {
      closed = true;
      watchdog.signal.removeEventListener('abort', onAbort);
      controller?.error(watchdog.signal.reason);
    }
  };
  watchdog.signal.addEventListener('abort', onAbort, { once: true });
  const release = (): void => {
    if (closed) return;
    closed = true;
    watchdog.signal.removeEventListener('abort', onAbort);
    watchdog.close();
  };

  return new ReadableStream<T>({
    start(ctrl): void {
      controller = ctrl;
    },
    async pull(ctrl): Promise<void> {
      if (watchdog.signal.aborted) {
        ctrl.error(watchdog.signal.reason);
        release();
        return;
      }
      pulled = true;
      try {
        const { done, value } = await reader.read();
        if (done) {
          ctrl.close();
          release();
          return;
        }
        watchdog.observe();
        ctrl.enqueue(value);
      } catch (error) {
        ctrl.error(error);
        release();
      }
    },
    cancel(reason): Promise<void> {
      release();
      return reader.cancel(reason);
    },
  });
}

export type RefusalReason = 'content-filter' | 'refusal' | 'empty' | 'length';

export type RefusableResult = {
  readonly text?: string;
  readonly toolCalls?: readonly unknown[];
  readonly finishReason?: string | { unified?: string };
  readonly content?: readonly unknown[];
};

const REFUSAL_PATTERNS = [
  /^i'?m sorry,? i (can'?t|cannot|am unable)\b/i,
  /^i cannot (assist|help|fulfill|provide)\b/i,
  /^as an ai language model\b/i,
  /content (policy|filter|moderation)/i,
];

export function classifyRefusal(result: RefusableResult | string): RefusalReason | undefined {
  const value = typeof result === 'string' ? { text: result } : result;
  const finish = typeof value.finishReason === 'string'
    ? value.finishReason
    : value.finishReason?.unified;
  if (finish === 'content-filter') return 'content-filter';
  if (finish === 'length' && !value.toolCalls?.length) return 'length';
  const text = value.text?.trim() ?? '';
  if (!text && !value.toolCalls?.length && !value.content?.length) return 'empty';
  if (REFUSAL_PATTERNS.some((pattern) => pattern.test(text)) && !value.toolCalls?.length) {
    return 'refusal';
  }
  return undefined;
}

export type BackupResult<T> = {
  readonly value: T;
  readonly usedBackup: boolean;
  readonly reason?: RefusalReason | 'error';
  readonly backupDiagnostics?: unknown;
};

export class BackupError extends SenarsError {
  constructor(
    message: string,
    readonly primaryError: unknown,
    readonly backupError: unknown,
    readonly reason?: RefusalReason | 'error'
  ) {
    super(message, 'LM_UNAVAILABLE', { reason }, { cause: primaryError });
    this.name = 'BackupError';
  }
}

/** One backup attempt on refusal/filter/empty/provider error; double failure keeps primary. */
export async function runWithBackup<T>(
  primary: () => Promise<T>,
  backup: () => Promise<T>,
  classify: (value: T) => RefusalReason | undefined = (value) =>
    classifyRefusal(value as RefusableResult | string)
): Promise<BackupResult<T>> {
  let primaryValue: T;
  let reason: RefusalReason | undefined;
  try {
    primaryValue = await primary();
    reason = classify(primaryValue);
    if (!reason) return { value: primaryValue, usedBackup: false };
  } catch (primaryError) {
    try {
      return {
        value: await backup(),
        usedBackup: true,
        reason: 'error',
        backupDiagnostics: { primaryError },
      };
    } catch (backupError) {
      throw new BackupError('Primary and backup model both failed', primaryError, backupError, 'error');
    }
  }
  try {
    return {
      value: await backup(),
      usedBackup: true,
      reason,
      backupDiagnostics: { reason },
    };
  } catch (backupError) {
    throw new BackupError('Backup model failed after primary refusal', reason, backupError, reason);
  }
}
