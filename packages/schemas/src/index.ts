/**
 * Unified schema barrel — re-exports all contracts from the generated genome.
 *
 * This is the single public surface for all kernel contracts. The actual
 * definitions live in the genome (`src/formats/genome.ts`) and are emitted to
 * `packages/generated/src/schemas.ts`.
 */

// Re-export everything from generated schemas (single source of truth)
export * from '@senars/generated';
export type {
  TaskBagKind,
  TaskPunctuation,
  TaskType,
  TolerantPunctuation,
} from './task';
// Explicit re-exports for task vocabulary items that the generated schemas may not include
export {
  TASK_BAG_KINDS,
  TASK_PUNCTUATION,
  TASK_PUNCTUATIONS,
  TASK_TYPES,
  TaskBagKindSchema,
  TaskPunctuationSchema,
  TaskTypeSchema,
  TOLERANT_PUNCTUATIONS,
  TolerantPunctuationSchema,
  taskTypeForPunctuation,
} from './task';
