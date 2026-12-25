import { Worker } from 'node:worker_threads';
import { SenarsError } from '@senars/errors';

export type CapabilityBridge = {
  readonly callTool?: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  readonly now?: () => number;
  readonly readFile?: (path: string) => Promise<string>;
  readonly writeFile?: (path: string, content: string) => Promise<void>;
  readonly send?: (message: string) => Promise<unknown>;
  readonly exec?: (command: string, args: string[]) => Promise<unknown>;
};

export type BoundedExecutorOptions = {
  readonly timeoutMs?: number;
  readonly memoryMiB?: number;
  readonly maxOutputChars?: number;
  readonly bridge?: CapabilityBridge;
  /** `metadata` evaluates declarations without requiring a `run` export. */
  readonly mode?: 'run' | 'metadata';
  /** Export to invoke in `run` mode (e.g. `receive` or `send` for channel components). */
  readonly exportName?: string;
  /** Explicit argument list; defaults to `[input, ctx]`. */
  readonly args?: readonly unknown[];
};

export type ExecutionResult = {
  readonly value: unknown;
  readonly truncated: boolean;
};

export class ExecutionError extends SenarsError {
  constructor(
    message: string,
    code: 'OPERATION_ERROR' | 'POLICY_VIOLATION' | 'SANDBOX_TIMEOUT' | 'BUDGET_EXCEEDED',
    context?: Record<string, unknown>,
    options?: ErrorOptions
  ) {
    super(message, code, context, options);
    this.name = 'ExecutionError';
  }
}

export class ExecutionTimeoutError extends ExecutionError {
  constructor(timeoutMs: number) {
    super(`Execution exceeded ${timeoutMs}ms`, 'SANDBOX_TIMEOUT', { timeoutMs });
    this.name = 'ExecutionTimeoutError';
  }
}

export class ExecutionMemoryError extends ExecutionError {
  constructor(memoryMiB: number, options?: ErrorOptions) {
    super(`Execution exceeded ${memoryMiB} MiB`, 'BUDGET_EXCEEDED', { memoryMiB }, options);
    this.name = 'ExecutionMemoryError';
  }
}

export class ExecutionCapabilityError extends ExecutionError {
  constructor(method: string) {
    super(`Capability '${method}' is not granted`, 'POLICY_VIOLATION', { method });
    this.name = 'ExecutionCapabilityError';
  }
}

export const DEFAULT_EXECUTION_TIMEOUT_MS = 180_000;
export const DEFAULT_EXECUTION_MEMORY_MIB = 128;
export const DEFAULT_MAX_OUTPUT_CHARS = 100_000;

const WORKER_SOURCE = `
const { parentPort } = require('node:worker_threads');
const vm = require('node:vm');

let reply = () => {};
parentPort.on('message', (msg) => {
  if (msg.kind === 'bridge-result') { reply(msg); return; }
  if (msg.kind !== 'run') return;
  const { code, input, args: __args, bridgeMethods, timeoutMs, mode, exportName } = msg;
  const callBridge = async (method, args) => {
    const id = Math.random().toString(36).slice(2);
    const response = new Promise((resolve) => { reply = resolve; });
    parentPort.postMessage({ kind: 'bridge', id, method, args });
    const res = await response;
    if (res.id !== id) throw new Error('Mismatched bridge response');
    if (!res.ok) throw new Error(res.error);
    return res.value;
  };
  const __module = { exports: {} };
  const sandbox = Object.freeze({
    __input: input,
    __args,
    __callBridge: callBridge,
    __allowed: new Set(bridgeMethods),
    __module,
    module: __module,
    exports: __module.exports,
    console: Object.freeze({ log() {}, warn() {}, error() {} }),
    TextEncoder, TextDecoder,
  });
  const ctx = vm.createContext(sandbox, {
    codeGeneration: { strings: false, wasm: false },
  });
  const prelude = [
    'const __ctx = {};',
    'for (const __name of ' + JSON.stringify(['callTool', 'now', 'readFile', 'writeFile', 'send', 'exec']) + ') {',
    '  __ctx[__name] = __allowed.has(__name)',
    '    ? (...args) => __callBridge(__name, args)',
    '    : () => { throw new Error("CAPABILITY_DENIED:" + __name); };',
    '}',
  ].join('\\n');
  const tail = mode === 'metadata'
    ? '\\nreturn __module.exports;'
    : '\\nconst __name = ' + JSON.stringify(exportName || 'run') + ';' +
      '\\nconst __fn = __module.exports?.component?.[__name] ?? __module.exports?.[__name] ??' +
      ' (typeof component !== "undefined" ? component[__name] : undefined);' +
      '\\nif (typeof __fn !== "function") throw new Error("No " + __name + "/component." + __name + " export");' +
      '\\nreturn await __fn(...(Array.isArray(__args) ? __args : [__input, __ctx]));';
  const script = '(async () => {\\n' + prelude + '\\n' + code + tail + '\\n})()';
  const cloneable = (value) => {
    try { return JSON.parse(JSON.stringify(value === undefined ? null : value)); }
    catch { return String(value); }
  };
  new vm.Script(script, { filename: 'component.js' }).runInContext(ctx)
    .then((value) => parentPort.postMessage({ kind: 'done', value: cloneable(value) }))
    .catch((error) => parentPort.postMessage({ kind: 'error', message: String(error && error.message || error) }));
});
`;

const bridgeMethodsOf = (bridge: CapabilityBridge): string[] =>
  Object.entries(bridge)
    .filter(([, fn]) => typeof fn === 'function')
    .map(([name]) => name);

const truncate = (value: unknown, maxChars: number): ExecutionResult => {
  let text: string;
  try {
    text = JSON.stringify(value) ?? 'undefined';
  } catch {
    text = String(value);
  }
  if (Array.from(text).length <= maxChars) return { value, truncated: false };
  return {
    value: `${Array.from(text).slice(0, maxChars).join('')} [TRUNCATED]`,
    truncated: true,
  };
};

/**
 * Execute compiled component JS in a fresh worker with a curated `node:vm`
 * realm. No host globals or Node builtins are exposed; all host access goes
 * through the explicit allowlisted capability bridge.
 *
 * Capability-scoped isolation, not an OS security boundary: untrusted hostile
 * code requires an OS sandbox.
 */
export function runBoundedCode(
  code: string,
  input: unknown = {},
  options: BoundedExecutorOptions = {}
): Promise<ExecutionResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS;
  const memoryMiB = options.memoryMiB ?? DEFAULT_EXECUTION_MEMORY_MIB;
  const maxOutputChars = options.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS;
  const bridge = options.bridge ?? {};
  const bridgeMethods = bridgeMethodsOf(bridge);

  return new Promise<ExecutionResult>((resolve, reject) => {
    let settled = false;
    const worker = new Worker(WORKER_SOURCE, {
      eval: true,
      resourceLimits: {
        maxOldGenerationSizeMb: memoryMiB,
        maxYoungGenerationSizeMb: Math.max(8, Math.floor(memoryMiB / 4)),
      },
    });

    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      fn();
    };

    const timer = setTimeout(() => {
      finish(() => reject(new ExecutionTimeoutError(timeoutMs)));
    }, timeoutMs);

    worker.on('message', (msg: { kind: string; id?: string; method?: string; args?: unknown[]; ok?: boolean; value?: unknown; error?: string; message?: string }) => {
      if (msg.kind === 'bridge' && msg.id && msg.method) {
        const method = msg.method;
        const fn = bridge[method as keyof CapabilityBridge] as
          | ((...args: unknown[]) => Promise<unknown>)
          | undefined;
        if (!fn || !bridgeMethods.includes(method)) {
          worker.postMessage({ kind: 'bridge-result', id: msg.id, ok: false, error: `Capability '${method}' is not granted` });
          return;
        }
        void Promise.resolve()
          .then(() => fn(...(msg.args ?? [])))
          .then(
            (value) => worker.postMessage({ kind: 'bridge-result', id: msg.id, ok: true, value }),
            (error: unknown) => worker.postMessage({
              kind: 'bridge-result',
              id: msg.id,
              ok: false,
              error: error instanceof Error ? error.message : String(error),
            })
          );
        return;
      }
      if (msg.kind === 'done') {
        finish(() => resolve(truncate(msg.value, maxOutputChars)));
      } else if (msg.kind === 'error') {
        const denied = /^CAPABILITY_DENIED:(.+)$/.exec(msg.message ?? '');
        finish(() => reject(denied
          ? new ExecutionCapabilityError(denied[1] ?? 'unknown')
          : new ExecutionError(msg.message ?? 'Component execution failed', 'OPERATION_ERROR')));
      }
    });

    worker.on('error', (error: Error) => {
      const oom = error.message.includes('ERR_WORKER_OUT_OF_MEMORY') || error.message.includes('out of memory');
      finish(() => reject(oom ? new ExecutionMemoryError(memoryMiB, { cause: error }) : new ExecutionError(error.message, 'OPERATION_ERROR', undefined, { cause: error })));
    });

    worker.on('exit', (exitCode) => {
      if (settled) return;
      finish(() => reject(new ExecutionError(`Worker exited with code ${exitCode}`, 'OPERATION_ERROR', { exitCode })));
    });

    worker.postMessage({ kind: 'run', code, input, args: options.args, bridgeMethods, timeoutMs, mode: options.mode ?? 'run', exportName: options.exportName });
  });
}
