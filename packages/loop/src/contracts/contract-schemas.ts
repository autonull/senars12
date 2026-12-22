/**
 * Contract Artifact Schemas — Zod schemas for contract artifacts.
 */

import { z } from 'zod';
import { nonNegativeInt, nonEmpty } from '@senars/config/boundary';
import {
  IterIdSchema,
  IterTimestampSchema,
  IterTaskRefSchema,
  IterContractTypeSchema,
  IterContractSeveritySchema,
  type IterId,
  type IterTimestamp,
  type IterTaskRef,
  type IterContractType,
  type IterContractSeverity,
} from './base-schemas';

/** Contract check result. */
export const ContractCheckResultSchema = z.object({
  contractId: z.string(),
  type: IterContractTypeSchema,
  passed: z.boolean(),
  severity: IterContractSeveritySchema,
  message: z.string(),
  actual: z.unknown().optional(),
  expected: z.unknown().optional(),
  timestamp: IterTimestampSchema,
  context: z.record(z.string(), z.unknown()).optional(),
});

/** Loop contract (definition). */
export const LoopContractSchema = z.object({
  id: IterIdSchema,
  name: nonEmpty,
  type: IterContractTypeSchema,
  severity: IterContractSeveritySchema,
  description: z.string(),
  tags: z.array(z.string()),
  enabled: z.boolean(),
});

/** Contract context. */
export const ContractContextSchema = z.object({
  iteration: nonNegativeInt,
  currentTask: IterTaskRefSchema.optional(),
  focusBag: z.array(IterTaskRefSchema),
  beliefs: z.array(IterTaskRefSchema),
  goals: z.array(IterTaskRefSchema),
  previousResults: z.array(
    z.object({
      task: IterTaskRefSchema,
      success: z.boolean(),
      durationMs: nonNegativeInt,
      contracts: z.array(ContractCheckResultSchema),
    })
  ),
  resources: z.object({
    tokensUsed: nonNegativeInt,
    tokensRemaining: nonNegativeInt,
    wallTimeMs: nonNegativeInt,
    cpuTimeMs: nonNegativeInt,
  }),
  oracleCalls: z.array(
    z.object({
      operation: z.string(),
      success: z.boolean(),
      durationMs: nonNegativeInt,
      tokensUsed: nonNegativeInt,
    })
  ),
  clock: z.unknown(),
});

// Type exports
export type ContractCheckResult = z.infer<typeof ContractCheckResultSchema>;
export type LoopContract = z.infer<typeof LoopContractSchema>;
export type ContractContext = z.infer<typeof ContractContextSchema>;
