/**
 * Oracle engine gateway — honest availability probes and bounded execution for
 * the executable solver/engine adapters. Engine packages are imported lazily;
 * no run is fabricated when an adapter or binary is absent.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ORACLE_SPECS } from '@senars/oracles/OracleSpec';
import type {
  OracleEngineHealth,
  OracleEngineId,
  OracleEngineStatus,
  OracleErrorFrame,
  OracleLimits,
  OracleOperationInfo,
  OracleResultFrame,
  OracleSpecInfo,
} from '@senars/protocol/index';
import { ORACLE_ENGINE_CATALOG } from '@senars/protocol/index';

export const ORACLE_LIMIT_CAPS = {
  timeoutMs: 120_000,
  maxSteps: 10_000,
  maxSolutions: 1_000,
  models: 100,
} as const;

export interface OracleRequest {
  id?: string;
  engine: OracleEngineId;
  input: string;
  query?: string;
  limits?: OracleLimits;
}

export interface OracleCatalog {
  engines: OracleEngineHealth[];
  operations: OracleOperationInfo[];
}

export interface OracleService {
  engines(): Promise<OracleCatalog>;
  run(request: OracleRequest): Promise<OracleResultFrame>;
}

interface EngineProbe {
  status: OracleEngineStatus;
  provider: string;
  reason?: string;
  required?: string;
}

class OracleFailure extends Error {
  constructor(
    readonly code: OracleErrorFrame['code'],
    message: string,
    readonly remedy?: string
  ) {
    super(message);
  }
}

interface CustomOracleAdapter {
  isAvailable?: () => boolean | Promise<boolean>;
  reason?: string;
  call?: (request: {
    operation: 'engine.custom';
    args: unknown[];
  }) => Promise<{ value: unknown }> | { value: unknown };
  run?: (request: {
    input: string;
    query?: string;
    limits: OracleLimits;
  }) => unknown | Promise<unknown>;
}

type CustomLoadResult =
  | { ok: true; adapter: CustomOracleAdapter }
  | { ok: false; reason: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const customAdapterPath = (): string | undefined =>
  process.env.SENARS_ORACLE_CUSTOM?.trim() || undefined;

const loadCustomAdapter = async (configured: string): Promise<CustomLoadResult> => {
  let specifier: string;
  if (configured.startsWith('file:')) {
    specifier = configured;
  } else {
    const filePath = path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
    if (!existsSync(filePath)) {
      return { ok: false, reason: `Custom adapter module "${filePath}" does not exist.` };
    }
    specifier = pathToFileURL(filePath).href;
  }
  try {
    const mod = (await import(specifier)) as Record<string, unknown>;
    const candidate = mod.default ?? mod.customOracle ?? mod.createCustomOracle;
    const instance =
      typeof candidate === 'function'
        ? (candidate as (options?: Record<string, unknown>) => unknown)({})
        : candidate;
    if (!isRecord(instance)) {
      return {
        ok: false,
        reason: 'Custom adapter module must export an adapter object or factory.',
      };
    }
    if (typeof instance.call !== 'function' && typeof instance.run !== 'function') {
      return { ok: false, reason: 'Custom adapter must expose call() or run().' };
    }
    return { ok: true, adapter: instance as CustomOracleAdapter };
  } catch (error) {
    return {
      ok: false,
      reason: `Custom adapter module could not be loaded: ${messageOf(error)}`,
    };
  }
};

const withTimeout = async <T>(
  task: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new OracleFailure('timeout', `${label} timed out after ${timeoutMs}ms.`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const isEngineOperation = (operation: string): operation is OracleEngineId =>
  ORACLE_ENGINE_CATALOG.some((entry) => entry.engine === operation);

const specInfo = (key: string, spec: (typeof ORACLE_SPECS)[string]): OracleSpecInfo => ({
  key,
  operation: spec.operation,
  provider: spec.provider,
  name: spec.name,
  description: spec.description,
  requiredEnv: spec.requiredEnv ?? [],
  ...(spec.costMilli !== undefined ? { costMilli: spec.costMilli } : {}),
  ...(spec.maxLatencyMs !== undefined ? { maxLatencyMs: spec.maxLatencyMs } : {}),
  ...(spec.offlineCapable !== undefined ? { offlineCapable: spec.offlineCapable } : {}),
});

const operationCatalog = (): OracleOperationInfo[] => {
  const fromSpecs = Object.entries(ORACLE_SPECS).map(([key, spec]): OracleOperationInfo => {
    const operation = spec.operation;
    return {
      ...specInfo(key, spec),
      runnable: isEngineOperation(operation),
      ...(isEngineOperation(operation) ? { engine: operation } : {}),
    };
  });
  const missingEngines = ORACLE_ENGINE_CATALOG.filter(
    (entry) => !fromSpecs.some((item) => item.operation === entry.engine)
  ).map(
    (entry): OracleOperationInfo => ({
      key: entry.engine,
      operation: entry.engine,
      provider: entry.provider,
      name: entry.label,
      description: entry.description,
      requiredEnv: entry.engine === 'engine.custom' ? ['SENARS_ORACLE_CUSTOM'] : [],
      costMilli: 0,
      maxLatencyMs: 30_000,
      offlineCapable: true,
      runnable: true,
      engine: entry.engine,
    })
  );
  return [...fromSpecs, ...missingEngines];
};

const specsForEngine = (engine: OracleEngineId): OracleSpecInfo[] =>
  Object.entries(ORACLE_SPECS)
    .filter(([, spec]) => spec.operation === engine)
    .map(([key, spec]) => specInfo(key, spec));

const unavailable = (provider: string, reason: string, required: string): EngineProbe => ({
  status: 'unavailable',
  provider,
  reason,
  required,
});

const wasmProbe = async (
  engine: OracleEngineId,
  provider: string,
  required: string,
  load: () => Promise<boolean>
): Promise<EngineProbe | undefined> => {
  try {
    if (await load()) return { status: 'available', provider };
    return unavailable(provider, `${provider} adapter reported unavailable.`, required);
  } catch (error) {
    return unavailable(
      provider,
      `${provider} adapter could not be loaded: ${error instanceof Error ? error.message : String(error)}`,
      required
    );
  }
};

const nativeProbe = async (
  engine: OracleEngineId,
  required: string,
  envName: string,
  load: (path?: string) => Promise<boolean>,
  provider: string
): Promise<EngineProbe | undefined> => {
  const configured = process.env[envName];
  if (!configured) return undefined;
  try {
    if (await load(configured)) return { status: 'available', provider };
    return {
      status: 'misconfigured',
      provider,
      reason: `${envName}=${configured} is not executable.`,
      required,
    };
  } catch (error) {
    return {
      status: 'misconfigured',
      provider,
      reason: `${envName}=${configured} failed: ${error instanceof Error ? error.message : String(error)}`,
      required,
    };
  }
};

const probeZ3 = async (): Promise<EngineProbe> => {
  const entry = ORACLE_ENGINE_CATALOG.find((item) => item.engine === 'engine.z3')!;
  const native = await nativeProbe(
    'engine.z3',
    entry.required,
    'SENARS_Z3_PATH',
    async (path) => {
      const { createZ3Oracle } = await import('@senars/oracles/engines/z3');
      return createZ3Oracle(path ? { z3Path: path } : {}).isAvailable();
    },
    'z3'
  );
  if (native) return native;
  const wasm = await wasmProbe('engine.z3', 'z3-wasm', entry.required, async () => {
    const { createZ3WasmOracle } = await import('@senars/oracles/engines/z3-wasm');
    return createZ3WasmOracle({}).isAvailable();
  });
  if (wasm?.status === 'available') return wasm;
  try {
    const { createZ3Oracle } = await import('@senars/oracles/engines/z3');
    if (await createZ3Oracle({}).isAvailable()) return { status: 'available', provider: 'z3' };
  } catch {
    // fall through to unavailable report
  }
  return wasm ?? unavailable('z3-wasm', 'No Z3 adapter available.', entry.required);
};

const probeClingo = async (): Promise<EngineProbe> => {
  const entry = ORACLE_ENGINE_CATALOG.find((item) => item.engine === 'engine.clingo')!;
  const native = await nativeProbe(
    'engine.clingo',
    entry.required,
    'SENARS_CLINGO_PATH',
    async (path) => {
      const { createClingoOracle } = await import('@senars/oracles/engines/clingo');
      return createClingoOracle(path ? { clingoPath: path } : {}).isAvailable();
    },
    'clingo'
  );
  if (native) return native;
  const wasm = await wasmProbe('engine.clingo', 'clingo-wasm', entry.required, async () => {
    const { createClingoWasmOracle } = await import('@senars/oracles/engines/clingo-wasm');
    return createClingoWasmOracle({}).isAvailable();
  });
  if (wasm?.status === 'available') return wasm;
  try {
    const { createClingoOracle } = await import('@senars/oracles/engines/clingo');
    if (await createClingoOracle({}).isAvailable()) return { status: 'available', provider: 'clingo' };
  } catch {
    // fall through
  }
  return wasm ?? unavailable('clingo-wasm', 'No Clingo adapter available.', entry.required);
};

const probeMinisat = async (): Promise<EngineProbe> => {
  const entry = ORACLE_ENGINE_CATALOG.find((item) => item.engine === 'engine.minisat')!;
  const native = await nativeProbe(
    'engine.minisat',
    entry.required,
    'SENARS_MINISAT_PATH',
    async (path) => {
      const { createMiniSatOracle } = await import('@senars/oracles/engines/minisat');
      return createMiniSatOracle(path ? { minisatPath: path } : {}).isAvailable();
    },
    'minisat'
  );
  if (native) return native;
  const wasm = await wasmProbe('engine.minisat', 'minisat-wasm', entry.required, async () => {
    const { createMiniSatWasmOracle } = await import('@senars/oracles/engines/minisat-wasm');
    return createMiniSatWasmOracle({}).isAvailable();
  });
  if (wasm?.status === 'available') return wasm;
  return wasm ?? unavailable('minisat-wasm', 'No MiniSat adapter available.', entry.required);
};

const probeTauProlog = async (): Promise<EngineProbe> => {
  const entry = ORACLE_ENGINE_CATALOG.find((item) => item.engine === 'engine.tau-prolog')!;
  const wasm = await wasmProbe('engine.tau-prolog', 'tau-prolog', entry.required, async () => {
    const { createTauPrologOracle } = await import('@senars/oracles/engines/tau-prolog');
    return createTauPrologOracle({}).isAvailable();
  });
  return wasm ?? unavailable('tau-prolog', 'No Tau Prolog adapter available.', entry.required);
};

const probeMetta = async (): Promise<EngineProbe> => {
  const entry = ORACLE_ENGINE_CATALOG.find((item) => item.engine === 'engine.metta')!;
  const wasm = await wasmProbe('engine.metta', 'metta', entry.required, async () => {
    const { createMettaOracle } = await import('@senars/oracles/engines/metta');
    return createMettaOracle({}).isAvailable();
  });
  return wasm ?? unavailable('metta', 'No MeTTa runtime adapter available.', entry.required);
};

const probeCustom = async (): Promise<EngineProbe> => {
  const entry = ORACLE_ENGINE_CATALOG.find((item) => item.engine === 'engine.custom')!;
  const configured = customAdapterPath();
  if (!configured) {
    return unavailable(
      'custom',
      'No custom oracle adapter configured (set SENARS_ORACLE_CUSTOM to a module path).',
      entry.required
    );
  }
  const loaded = await loadCustomAdapter(configured);
  if (!loaded.ok) {
    return {
      status: 'misconfigured',
      provider: 'custom',
      reason: loaded.reason,
      required: entry.required,
    };
  }
  try {
    const available = loaded.adapter.isAvailable ? await loaded.adapter.isAvailable() : true;
    if (!available) {
      return unavailable(
        'custom',
        loaded.adapter.reason ?? 'Custom oracle adapter reported unavailable.',
        entry.required
      );
    }
    return { status: 'available', provider: 'custom' };
  } catch (error) {
    return {
      status: 'misconfigured',
      provider: 'custom',
      reason: `Custom oracle adapter probe failed: ${messageOf(error)}`,
      required: entry.required,
    };
  }
};

const PROBES: Record<OracleEngineId, () => Promise<EngineProbe>> = {
  'engine.z3': probeZ3,
  'engine.clingo': probeClingo,
  'engine.minisat': probeMinisat,
  'engine.tau-prolog': probeTauProlog,
  'engine.metta': probeMetta,
  'engine.custom': probeCustom,
};

const probeAll = async (): Promise<OracleCatalog> => {
  const engines = await Promise.all(
    ORACLE_ENGINE_CATALOG.map(async (entry): Promise<OracleEngineHealth> => {
      const probe = await PROBES[entry.engine]();
      return {
        engine: entry.engine,
        label: entry.label,
        provider: probe.provider,
        status: probe.status,
        available: probe.status === 'available',
        ...(probe.reason ? { reason: probe.reason } : {}),
        required: probe.required ?? entry.required,
        specs: specsForEngine(entry.engine),
      };
    })
  );
  return { engines, operations: operationCatalog() };
};

const normalizeLimits = (limits: OracleLimits | undefined): OracleLimits => {
  if (!limits) return {};
  const normalized: OracleLimits = {};
  for (const key of Object.keys(ORACLE_LIMIT_CAPS) as (keyof typeof ORACLE_LIMIT_CAPS)[]) {
    const value = limits[key];
    if (value === undefined) continue;
    const min = key === 'models' ? 0 : 1;
    if (!Number.isInteger(value) || value < min) {
      throw new OracleFailure(
        'invalid_limits',
        `${key} must be ${min === 0 ? 'a non-negative integer' : 'a positive integer'}.`
      );
    }
    if (value > ORACLE_LIMIT_CAPS[key]) {
      throw new OracleFailure(
        'limit_exceeded',
        `${key}=${value} exceeds the cap of ${ORACLE_LIMIT_CAPS[key]}.`,
        'Lower the requested limit and retry.'
      );
    }
    normalized[key] = value;
  }
  return normalized;
};

const toSerializable = (value: unknown): unknown => {
  if (value instanceof Map) return Object.fromEntries([...value.entries()].map(([k, v]) => [String(k), v]));
  if (Array.isArray(value)) return value.map(toSerializable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, toSerializable(item)])
    );
  }
  return value;
};

const execute = async (
  request: OracleRequest,
  health: OracleEngineHealth,
  limits: OracleLimits
): Promise<unknown> => {
  const timeoutMs = limits.timeoutMs ?? 30_000;
  const input = request.input.trim();
  const query = request.query?.trim();
  switch (request.engine) {
    case 'engine.z3': {
      if (!input) throw new OracleFailure('invalid_input', 'Z3 requires an SMT-LIB2 script.', 'Provide a script such as (check-sat).');
      const oracle =
        health.provider === 'z3'
          ? await (async () => {
              const { createZ3Oracle } = await import('@senars/oracles/engines/z3');
              return createZ3Oracle({ defaultTimeoutMs: timeoutMs });
            })()
          : await (async () => {
              const { createZ3WasmOracle } = await import('@senars/oracles/engines/z3-wasm');
              return createZ3WasmOracle({ defaultTimeoutMs: timeoutMs });
            })();
      const output = await oracle.call({ operation: 'engine.z3', args: [input, { timeoutMs }] });
      return output.value;
    }
    case 'engine.clingo': {
      if (!input) throw new OracleFailure('invalid_input', 'Clingo requires an ASP program.', 'Provide rules/facts such as a. #show a/0.');
      const oracle =
        health.provider === 'clingo'
          ? await (async () => {
              const { createClingoOracle } = await import('@senars/oracles/engines/clingo');
              return createClingoOracle({ defaultTimeoutMs: timeoutMs });
            })()
          : await (async () => {
              const { createClingoWasmOracle } = await import('@senars/oracles/engines/clingo-wasm');
              return createClingoWasmOracle({ defaultTimeoutMs: timeoutMs });
            })();
      const output = await oracle.call({
        operation: 'engine.clingo',
        args: [input, { timeoutMs, models: limits.models ?? 0 }],
      });
      return output.value;
    }
    case 'engine.minisat': {
      if (!input) throw new OracleFailure('invalid_input', 'MiniSat requires DIMACS CNF input.', 'Provide a CNF such as p cnf 1 1\\n1 0');
      const oracle =
        health.provider === 'minisat'
          ? await (async () => {
              const { createMiniSatOracle } = await import('@senars/oracles/engines/minisat');
              return createMiniSatOracle({ defaultTimeoutMs: timeoutMs });
            })()
          : await (async () => {
              const { createMiniSatWasmOracle } = await import('@senars/oracles/engines/minisat-wasm');
              return createMiniSatWasmOracle({ defaultTimeoutMs: timeoutMs });
            })();
      const output = await oracle.call({ operation: 'engine.minisat', args: [input, { timeoutMs }] });
      return output.value;
    }
    case 'engine.tau-prolog': {
      if (!input) throw new OracleFailure('invalid_input', 'Tau Prolog requires a program.', 'Provide facts/rules such as parent(john, mary).');
      if (!query) throw new OracleFailure('invalid_input', 'Tau Prolog requires a query.', 'Provide a query such as parent(john, X).');
      const { createTauPrologOracle } = await import('@senars/oracles/engines/tau-prolog');
      const oracle = createTauPrologOracle({ defaultTimeoutMs: timeoutMs });
      const output = await oracle.call({
        operation: 'engine.tau-prolog',
        args: [input, query, { timeoutMs, maxSolutions: limits.maxSolutions ?? 100 }],
      });
      return output.value;
    }
    case 'engine.metta': {
      const expression = input || query || '';
      if (!expression) throw new OracleFailure('invalid_input', 'MeTTa requires an expression.', 'Provide an expression such as (+ 2 3).');
      const { createMettaOracle } = await import('@senars/oracles/engines/metta');
      const oracle = createMettaOracle({ defaultTimeoutMs: timeoutMs, defaultMaxSteps: limits.maxSteps ?? 1000 });
      const output = await oracle.call({
        operation: 'engine.metta',
        args: [expression, { timeoutMs, maxSteps: limits.maxSteps ?? 1000 }],
      });
      return output.value;
    }
    case 'engine.custom': {
      const configured = customAdapterPath();
      if (!configured) {
        throw new OracleFailure('engine_unavailable', 'No custom oracle adapter configured.');
      }
      const loaded = await loadCustomAdapter(configured);
      if (!loaded.ok) throw new OracleFailure('engine_unavailable', loaded.reason);
      const adapter = loaded.adapter;
      if (adapter.call) {
        const output = await withTimeout(
          Promise.resolve(adapter.call({ operation: 'engine.custom', args: [request.input, { query, timeoutMs, limits }] })),
          timeoutMs,
          'Custom oracle adapter'
        );
        return isRecord(output) && 'value' in output ? output.value : output;
      }
      if (adapter.run) {
        return await withTimeout(
          Promise.resolve(
            adapter.run({
              input: request.input,
              ...(query ? { query } : {}),
              limits,
            })
          ),
          timeoutMs,
          'Custom oracle adapter'
        );
      }
      throw new OracleFailure('engine_unavailable', 'Custom adapter exposes no execution method.');
    }
  }
};

const errorOf = (request: OracleRequest, provider: string | undefined, error: unknown, startedAt: number): OracleResultFrame => {
  const failure =
    error instanceof OracleFailure
      ? error
      : new OracleFailure(
          (error as { code?: string })?.code === 'TIMEOUT' ? 'timeout' : 'internal',
          error instanceof Error ? error.message : String(error)
        );
  return {
    type: 'oracle.result',
    ...(request.id ? { id: request.id } : {}),
    engine: request.engine,
    ok: false,
    ...(provider ? { provider } : {}),
    error: {
      code: failure.code,
      message: failure.message,
      ...(failure.remedy ? { remedy: failure.remedy } : {}),
    },
    durationMs: Math.max(0, Date.now() - startedAt),
  };
};

export function createOracleService(options: { cacheTtlMs?: number } = {}): OracleService {
  const cacheTtlMs = options.cacheTtlMs ?? 30_000;
  let cached: { at: number; value: OracleCatalog } | null = null;
  let inflight: Promise<OracleCatalog> | null = null;
  const catalog = async (): Promise<OracleCatalog> => {
    const now = Date.now();
    if (cached && cacheTtlMs > 0 && now - cached.at < cacheTtlMs) return cached.value;
    if (inflight) return inflight;
    inflight = probeAll()
      .then((value) => {
        cached = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  };
  return {
    engines: catalog,
    run: async (request) => {
      const startedAt = Date.now();
      let provider: string | undefined;
      try {
        const current = await catalog();
        const health = current.engines.find((entry) => entry.engine === request.engine);
        if (!health) {
          throw new OracleFailure('engine_unavailable', `${request.engine} is not a known engine.`);
        }
        provider = health.provider;
        if (!health.available) {
          throw new OracleFailure(
            'engine_unavailable',
            `${health.label} is unavailable${health.reason ? `: ${health.reason}` : '.'}`,
            health.required ? `Required: ${health.required}.` : undefined
          );
        }
        const limits = normalizeLimits(request.limits);
        const value = await execute(request, health, limits);
        return {
          type: 'oracle.result',
          ...(request.id ? { id: request.id } : {}),
          engine: request.engine,
          ok: true,
          output: JSON.stringify(toSerializable(value), null, 2),
          durationMs: Math.max(0, Date.now() - startedAt),
          provider,
          ...(Object.keys(limits).length > 0 ? { limits } : {}),
        };
      } catch (error) {
        return errorOf(request, provider, error, startedAt);
      }
    },
  };
}

export const oracleService = createOracleService();
