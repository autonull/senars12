/**
 * Oracle engine protocol — honest availability probes and bounded execution for
 * executable solver/engine adapters. Metadata stays plain JSON on the wire.
 */
import { z } from 'zod';
import { msg } from './envelope';

export const OracleEngineIdSchema = z.enum([
  'engine.z3',
  'engine.clingo',
  'engine.minisat',
  'engine.tau-prolog',
  'engine.metta',
  'engine.custom',
]);
export type OracleEngineId = z.infer<typeof OracleEngineIdSchema>;

export const OracleEngineStatusSchema = z.enum([
  'available',
  'unavailable',
  'misconfigured',
  'offline',
]);
export type OracleEngineStatus = z.infer<typeof OracleEngineStatusSchema>;

export const ORACLE_ENGINE_CATALOG = [
  {
    engine: 'engine.z3',
    label: 'Z3 SMT',
    provider: 'z3',
    required: 'z3-solver WASM package or z3 binary',
    description: 'SMT-LIB2 satisfiability/model solving.',
  },
  {
    engine: 'engine.clingo',
    label: 'Clingo ASP',
    provider: 'clingo',
    required: 'clingo-wasm package or clingo binary',
    description: 'Answer-set programming models.',
  },
  {
    engine: 'engine.minisat',
    label: 'MiniSat SAT',
    provider: 'minisat',
    required: 'logic-solver-plus package or minisat binary',
    description: 'DIMACS CNF satisfiability/model solving.',
  },
  {
    engine: 'engine.tau-prolog',
    label: 'Tau Prolog',
    provider: 'tau-prolog',
    required: 'tau-prolog package',
    description: 'Prolog programs and bounded queries.',
  },
  {
    engine: 'engine.metta',
    label: 'MeTTa',
    provider: 'metta',
    required: 'MeTTa runtime',
    description: 'MeTTa expression evaluation and rewrite queries.',
  },
  {
    engine: 'engine.custom',
    label: 'Custom engine',
    provider: 'custom',
    required: 'SENARS_ORACLE_CUSTOM adapter',
    description: 'Operator-supplied custom oracle adapter.',
  },
] as const;
export type OracleEngineCatalogEntry = (typeof ORACLE_ENGINE_CATALOG)[number];

export const OracleSpecInfoSchema = z.object({
  key: z.string(),
  operation: z.string(),
  provider: z.string(),
  name: z.string(),
  description: z.string(),
  requiredEnv: z.array(z.string()).default([]),
  costMilli: z.number().nonnegative().optional(),
  maxLatencyMs: z.number().nonnegative().optional(),
  offlineCapable: z.boolean().optional(),
});
export type OracleSpecInfo = z.infer<typeof OracleSpecInfoSchema>;

export const OracleOperationInfoSchema = OracleSpecInfoSchema.extend({
  runnable: z.boolean(),
  engine: OracleEngineIdSchema.optional(),
});
export type OracleOperationInfo = z.infer<typeof OracleOperationInfoSchema>;

export const OracleEngineHealthSchema = z.object({
  engine: OracleEngineIdSchema,
  label: z.string(),
  provider: z.string(),
  status: OracleEngineStatusSchema,
  available: z.boolean(),
  reason: z.string().optional(),
  required: z.string().optional(),
  specs: z.array(OracleSpecInfoSchema).default([]),
});
export type OracleEngineHealth = z.infer<typeof OracleEngineHealthSchema>;

export const OracleLimitsSchema = z.object({
  timeoutMs: z.number().int().positive().optional(),
  maxSteps: z.number().int().positive().optional(),
  maxSolutions: z.number().int().positive().optional(),
  models: z.number().int().nonnegative().optional(),
});
export type OracleLimits = z.infer<typeof OracleLimitsSchema>;

export const OracleErrorSchema = z.object({
  code: z.enum([
    'invalid_input',
    'invalid_limits',
    'limit_exceeded',
    'engine_unavailable',
    'timeout',
    'internal',
  ]),
  message: z.string(),
  remedy: z.string().optional(),
});
export type OracleErrorFrame = z.infer<typeof OracleErrorSchema>;

const requestId = z.string().min(1).optional();

export const OracleEnginesMsg = msg('oracle.engines', {});

export const OracleRunMsg = msg('oracle.run', {
  id: requestId,
  engine: OracleEngineIdSchema,
  input: z.string().default(''),
  query: z.string().optional(),
  limits: OracleLimitsSchema.optional(),
});

export const OracleEnginesListedMsg = msg('oracle.enginesListed', {
  engines: z.array(OracleEngineHealthSchema),
  operations: z.array(OracleOperationInfoSchema),
});

export const OracleResultMsg = msg('oracle.result', {
  id: requestId,
  engine: OracleEngineIdSchema,
  ok: z.boolean(),
  output: z.string().optional(),
  error: OracleErrorSchema.optional(),
  durationMs: z.number().nonnegative(),
  limits: OracleLimitsSchema.optional(),
  provider: z.string().optional(),
});
export type OracleResultFrame = z.infer<typeof OracleResultMsg>;
