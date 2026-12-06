/**
 * Loop — the one cognitive loop.
 */

export {
  ACTION_STATUS,
  ACTION_TYPES,
  type Action,
  type ActionEffect,
  type ActionPrecondition,
  type ActionStatus,
  type ActionType,
  defaultRetryPolicy,
  type RetryPolicy,
} from './act';
export * from './appraise';
export {
  createLoopContext,
  initializeFacultyInvokers,
} from './context';

export * from './contract';
export type {
  AnyContract,
  Candidate,
  Conflict,
  ConsequenceReport,
  ContractType,
  Diagnostic,
  Judgment,
  Lesson,
  Outcome,
  RepairRequest,
  Verdict,
  WorkItem,
} from './contracts/index';
export {
  CandidateSchema,
  CONTRACT_SCHEMAS,
  ConflictSchema,
  ConsequenceReportSchema,
  DiagnosticSchema,
  getContractSchema,
  IdSchema,
  JudgmentSchema,
  LessonSchema,
  OutcomeSchema,
  RepairRequestSchema,
  safeValidateContract,
  TaskBagKindSchema,
  TaskSourceSchema,
  TermRefSchema,
  TimestampSchema,
  TruthRefSchema,
  VerdictSchema,
  validateContract,
  WorkItemSchema,
} from './contracts/index';
export { createLoopEventEmitter } from './events';
export { runIteration } from './iteration';
export {
  createLoopLogAdapter,
  LoopLogAdapter,
  wireLoopToLog,
} from './log-adapter';

// Re-export loop types with explicit naming to avoid conflict with contract.js IterationResult
export { CognitiveLoop, createCognitiveLoop } from './loop';
export {
  type ActionRecord,
  type AppraisalRecord,
  type BaseRecord,
  type ContractRecord,
  createLoopRecorder,
  createLoopRecordStore,
  defaultRecordStoreConfig,
  type IterationRecord as LoopIterationRecord,
  type JudgmentRecord,
  type LoopRecord,
  type LoopRecorder,
  LoopRecordStore,
  type OracleRecord,
  RECORD_TYPES,
  type RecordStoreConfig,
  type RecordType,
  type RepairRecord,
  type SelectionRecord as RecordSelectionRecord,
} from './record';
export * from './repair';
// Re-export types with explicit naming to avoid conflicts
export {
  type ActionSelector,
  createActionSelector,
  defaultSelectorConfig,
  type ScoredCandidate,
  SELECTION_STRATEGIES,
  type SelectionCandidate,
  type SelectionContext,
  type SelectionEvidence,
  type SelectionMetadata,
  type SelectionOutcome,
  type SelectionRecord as SelectSelectionRecord,
  type SelectionResult,
  type SelectionStrategy,
  type SelectorConfig,
} from './select';
export * from './self-model';
export { createSelfModelManager } from './self-model';
export type {
  ActionResult,
  EffectResult,
  FacultyInvoker,
  IterationResult as LoopIterationResult,
  JudgmentResult,
  LoopConfig,
  LoopContext,
  LoopEvent,
  LoopEventType,
} from './types';
export { LOOP_EVENTS } from './types';
