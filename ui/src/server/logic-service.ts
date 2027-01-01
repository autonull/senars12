/**
 * Shared deterministic logic execution service. One implementation behind the
 * WS protocol, with bounded limits and explicit structured errors — no fake
 * success and no oracle fabrication.
 */
import {
  type ConvertTarget,
  type ModelJson,
  check,
  convert,
  counterexample,
  model,
  prove,
  serializeModel,
} from '@senars/logic/commands';
import type {
  LogicConvertTarget,
  LogicEngineHealth,
  LogicEngineId,
  LogicErrorFrame,
  LogicLimits,
  LogicOperation,
  LogicResultFrame,
  LogicVerdictFrame,
} from '@senars/protocol/index';
import { LOGIC_ENGINE_CATALOG } from '@senars/protocol/index';
import type { Formula } from '@senars/logics/axiomatic/ast';

export const LOGIC_LIMIT_CAPS = {
  maxDepth: 1_000,
  maxSolutions: 10_000,
  maxModels: 100,
  maxDomainSize: 20,
  timeoutMs: 120_000,
} as const;

export type LogicRequest =
  | {
      operation: 'prove';
      id?: string;
      engine?: LogicEngineId;
      program: string;
      goal: string;
      limits?: LogicLimits;
    }
  | {
      operation: 'model' | 'counterexample';
      id?: string;
      engine?: LogicEngineId;
      formula: string;
      limits?: LogicLimits;
    }
  | {
      operation: 'check';
      id?: string;
      engine?: LogicEngineId;
      certificate: string;
    }
  | {
      operation: 'convert';
      id?: string;
      engine?: LogicEngineId;
      input: string;
      to: LogicConvertTarget;
    };

export interface LogicService {
  engines(): LogicEngineHealth[];
  run(request: LogicRequest): Promise<LogicResultFrame>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Structural check for the subset of Formula shapes the deterministic core accepts. */
export function isFormula(value: unknown): value is Formula {
  if (!isRecord(value)) return false;
  if (typeof value.predicate === 'string') {
    return (
      Array.isArray(value.args) &&
      value.args.every((arg) => isRecord(arg) && typeof arg.op === 'string') &&
      typeof value.negated === 'boolean'
    );
  }
  if ('quantifier' in value) {
    return (
      (value.quantifier === '∀' || value.quantifier === '∃') &&
      Array.isArray(value.variables) &&
      isFormula(value.body)
    );
  }
  if ('connective' in value) {
    if (value.connective === '~') return isFormula(value.operand);
    return ['&', '|', '==>', '<=>'].includes(String(value.connective)) &&
      isFormula(value.left) &&
      isFormula(value.right);
  }
  return false;
}

const parseFormula = (text: string): Formula => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new LogicFailure(
      'invalid_formula',
      `Formula is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      'Provide a formula object such as {"predicate":"P","args":[],"negated":false}.'
    );
  }
  if (!isFormula(parsed)) {
    throw new LogicFailure(
      'invalid_formula',
      'Formula JSON does not match the axiom AST shape.',
      'Provide an atom with predicate/args/negated, or a connective/quantifier formula.'
    );
  }
  return parsed;
};

class LogicFailure extends Error {
  constructor(
    readonly code: LogicErrorFrame['code'],
    message: string,
    readonly remedy?: string
  ) {
    super(message);
  }
}

const normalizeLimits = (limits: LogicLimits | undefined): LogicLimits => {
  if (!limits) return {};
  const normalized: LogicLimits = {};
  for (const key of Object.keys(LOGIC_LIMIT_CAPS) as (keyof typeof LOGIC_LIMIT_CAPS)[]) {
    const value = limits[key];
    if (value === undefined) continue;
    if (!Number.isInteger(value) || value < 1) {
      throw new LogicFailure('invalid_limits', `${key} must be a positive integer.`);
    }
    if (value > LOGIC_LIMIT_CAPS[key]) {
      throw new LogicFailure(
        'limit_exceeded',
        `${key}=${value} exceeds the cap of ${LOGIC_LIMIT_CAPS[key]}.`,
        'Lower the requested limit and retry.'
      );
    }
    normalized[key] = value;
  }
  return normalized;
};

const definedOnly = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;

const errorOf = (operation: LogicOperation, engine: LogicEngineId, error: unknown, startedAt: number): LogicResultFrame => {
  const failure =
    error instanceof LogicFailure
      ? error
      : new LogicFailure(
          'internal',
          error instanceof Error ? error.message : String(error)
        );
  return {
    type: 'logic.result',
    operation,
    engine,
    ok: false,
    error: {
      code: failure.code,
      message: failure.message,
      ...(failure.remedy ? { remedy: failure.remedy } : {}),
    },
    durationMs: Math.max(0, Date.now() - startedAt),
  };
};

const engineHealth = (): LogicEngineHealth[] =>
  LOGIC_ENGINE_CATALOG.map((entry) => ({
    engine: entry.engine,
    label: entry.label,
    kind: entry.kind,
    status: entry.engine === 'axiomatic' ? 'available' : 'unavailable',
    available: entry.engine === 'axiomatic',
    ...(entry.engine === 'axiomatic'
      ? {}
      : {
          reason: 'Oracle engine gateway is not configured; use Axiomatic SLD.',
          ...('required' in entry ? { required: entry.required } : {}),
        }),
  }));

const ensureEngine = (engine: LogicEngineId | undefined): LogicEngineId => {
  const selected = engine ?? 'axiomatic';
  if (selected === 'axiomatic') return selected;
  const entry = LOGIC_ENGINE_CATALOG.find((candidate) => candidate.engine === selected);
  throw new LogicFailure(
    'engine_unavailable',
    `${entry?.label ?? selected} is not available in this build.`,
    entry && 'required' in entry ? `Required: ${entry.required}. Use Axiomatic SLD for now.` : 'Use Axiomatic SLD for now.'
  );
};

const verdictFor = (raw: ReturnType<typeof prove>['verdict']): LogicVerdictFrame | undefined => {
  if (!raw) return undefined;
  if (raw.status === 'refuted') {
    return { status: 'refuted', countermodel: serializeModel(raw.countermodel) };
  }
  return raw as LogicVerdictFrame;
};

const execute = (request: LogicRequest): Omit<LogicResultFrame, 'type' | 'durationMs' | 'id'> => {
  const engine = ensureEngine(request.engine);
  const base = { operation: request.operation, engine };
  switch (request.operation) {
    case 'prove': {
      const limits = normalizeLimits(request.limits);
      let result: ReturnType<typeof prove>;
      try {
        result = prove(
          request.program,
          request.goal,
          definedOnly({
            maxDepth: limits.maxDepth,
            maxSolutions: limits.maxSolutions,
            timeoutMs: limits.timeoutMs,
          })
        );
      } catch (error) {
        throw new LogicFailure(
          'invalid_input',
          error instanceof Error ? error.message : String(error),
          'Provide facts/rules such as parent(john, mary). and a goal atom such as parent(john, X).'
        );
      }
      return {
        ...base,
        ok: result.ok,
        ...(result.verdict ? { verdict: verdictFor(result.verdict) } : {}),
        ...(result.output !== undefined ? { output: result.output } : {}),
        limits,
      };
    }
    case 'model':
    case 'counterexample': {
      const limits = normalizeLimits(request.limits);
      const formula = parseFormula(request.formula);
      const options = definedOnly({
        maxModels: limits.maxModels,
        maxDomainSize: limits.maxDomainSize,
        timeoutMs: limits.timeoutMs,
      });
      if (request.operation === 'model') {
        const result = model(formula, options);
        if (result.ok) {
          const parsed = JSON.parse(result.output ?? '{}') as ModelJson;
          return { ...base, ok: true, output: JSON.stringify(parsed, null, 2), limits };
        }
        return {
          ...base,
          ok: false,
          ...(result.verdict ? { verdict: verdictFor(result.verdict) } : {}),
          limits,
        };
      }
      const result = counterexample(formula, options);
      return {
        ...base,
        ok: result.ok,
        ...(result.verdict ? { verdict: verdictFor(result.verdict) } : {}),
        limits,
      };
    }
    case 'check': {
      try {
        JSON.parse(request.certificate);
      } catch (error) {
        throw new LogicFailure(
          'invalid_certificate',
          `Certificate is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
          'Paste the certificate JSON produced by prove.'
        );
      }
      const result = check(request.certificate);
      return {
        ...base,
        ok: result.ok,
        ...(result.verdict ? { verdict: verdictFor(result.verdict) } : {}),
      };
    }
    case 'convert': {
      const result = convert(request.input, request.to as ConvertTarget);
      if (!result.ok) {
        throw new LogicFailure(
          'invalid_input',
          result.output ?? 'Could not convert the input.',
          'Check the input notation and target format.'
        );
      }
      return {
        ...base,
        ok: true,
        ...(result.output !== undefined ? { output: result.output } : {}),
      };
    }
  }
};

export function createLogicService(): LogicService {
  return {
    engines: engineHealth,
    run: async (request) => {
      const startedAt = Date.now();
      try {
        return {
          type: 'logic.result',
          ...(request.id ? { id: request.id } : {}),
          ...execute(request),
          durationMs: Math.max(0, Date.now() - startedAt),
        };
      } catch (error) {
        return {
          ...errorOf(request.operation, request.engine ?? 'axiomatic', error, startedAt),
          ...(request.id ? { id: request.id } : {}),
        };
      }
    },
  };
}

export const logicService = createLogicService();
