/**
 * Logic workbench protocol — deterministic axiomatic logic operations and
 * honest engine availability. Inputs are text/JSON so the wire stays simple
 * and the server service owns parsing and structured errors.
 */
import { z } from 'zod';
import { msg } from './envelope';

export const LogicOperationSchema = z.enum([
  'prove',
  'model',
  'counterexample',
  'check',
  'convert',
]);
export type LogicOperation = z.infer<typeof LogicOperationSchema>;

export const LogicEngineSchema = z.enum([
  'axiomatic',
  'engine.z3',
  'engine.clingo',
  'engine.minisat',
  'engine.tau-prolog',
  'engine.metta',
  'engine.custom',
]);
export type LogicEngineId = z.infer<typeof LogicEngineSchema>;

export const LogicConvertTargetSchema = z.enum(['json', 'narsese', 'prolog', 'tptp']);
export type LogicConvertTarget = z.infer<typeof LogicConvertTargetSchema>;

export const LogicLimitsSchema = z.object({
  maxDepth: z.number().int().positive().optional(),
  maxSolutions: z.number().int().positive().optional(),
  maxModels: z.number().int().positive().optional(),
  maxDomainSize: z.number().int().positive().optional(),
  timeoutMs: z.number().int().positive().optional(),
});
export type LogicLimits = z.infer<typeof LogicLimitsSchema>;

export const LOGIC_ENGINE_CATALOG = [
  { engine: 'axiomatic', label: 'Axiomatic SLD', kind: 'deterministic' },
  { engine: 'engine.z3', label: 'Z3', kind: 'oracle', required: 'z3 binary or WASM' },
  { engine: 'engine.clingo', label: 'Clingo', kind: 'oracle', required: 'clingo binary or WASM' },
  { engine: 'engine.minisat', label: 'MiniSat', kind: 'oracle', required: 'minisat binary or WASM' },
  { engine: 'engine.tau-prolog', label: 'Tau Prolog', kind: 'oracle', required: 'tau-prolog WASM' },
  { engine: 'engine.metta', label: 'MeTTa', kind: 'oracle', required: 'MeTTa runtime' },
  { engine: 'engine.custom', label: 'Custom', kind: 'oracle', required: 'oracle adapter' },
] as const;
export type LogicEngineCatalogEntry = (typeof LOGIC_ENGINE_CATALOG)[number];

export const LogicEngineHealthSchema = z.object({
  engine: LogicEngineSchema,
  label: z.string(),
  kind: z.enum(['deterministic', 'oracle']),
  status: z.enum(['available', 'unavailable', 'misconfigured', 'offline']),
  available: z.boolean(),
  reason: z.string().optional(),
  required: z.string().optional(),
});
export type LogicEngineHealth = z.infer<typeof LogicEngineHealthSchema>;

export const LogicErrorSchema = z.object({
  code: z.enum([
    'invalid_input',
    'invalid_formula',
    'invalid_certificate',
    'invalid_limits',
    'limit_exceeded',
    'engine_unavailable',
    'internal',
  ]),
  message: z.string(),
  remedy: z.string().optional(),
});
export type LogicErrorFrame = z.infer<typeof LogicErrorSchema>;

export const LogicVerdictSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('proved'), certificate: z.unknown() }),
  z.object({ status: z.literal('refuted'), countermodel: z.unknown() }),
  z.object({ status: z.literal('unknown'), reason: z.string() }),
]);
export type LogicVerdictFrame = z.infer<typeof LogicVerdictSchema>;

const requestId = z.string().min(1).optional();
const engine = LogicEngineSchema.optional();

export const LogicEnginesMsg = msg('logic.engines', {});

export const LogicProveMsg = msg('logic.prove', {
  id: requestId,
  engine,
  program: z.string().min(1),
  goal: z.string().min(1),
  limits: LogicLimitsSchema.optional(),
});

export const LogicModelMsg = msg('logic.model', {
  id: requestId,
  engine,
  formula: z.string().min(1),
  limits: LogicLimitsSchema.optional(),
});

export const LogicCounterexampleMsg = msg('logic.counterexample', {
  id: requestId,
  engine,
  formula: z.string().min(1),
  limits: LogicLimitsSchema.optional(),
});

export const LogicCheckMsg = msg('logic.check', {
  id: requestId,
  engine,
  certificate: z.string().min(1),
});

export const LogicConvertMsg = msg('logic.convert', {
  id: requestId,
  engine,
  input: z.string(),
  to: LogicConvertTargetSchema,
});

export const LogicEnginesListedMsg = msg('logic.enginesListed', {
  engines: z.array(LogicEngineHealthSchema),
});

export const LogicResultMsg = msg('logic.result', {
  id: requestId,
  operation: LogicOperationSchema,
  engine: LogicEngineSchema,
  ok: z.boolean(),
  verdict: LogicVerdictSchema.optional(),
  output: z.string().optional(),
  error: LogicErrorSchema.optional(),
  durationMs: z.number().nonnegative(),
  limits: LogicLimitsSchema.optional(),
});
export type LogicResultFrame = z.infer<typeof LogicResultMsg>;
