/**
 * Loop Types — shared type definitions for the cognitive loop.
 */

import type {
  EconomyState,
  EconomyTask,
  SchedulerConfig,
  SchedulerResult,
  Successor,
} from '@senars/economy/index';
import type { FacultyInput, FacultyOutput, FacultyRegistry, FacultySpec } from '@senars/faculties/specs';
import type { Clock, Env, RNG } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { Task } from '@senars/kernel/types';
import type { Oracle, OracleInput, OracleOutput, OracleRegistry } from '@senars/oracles/oracle';
import type { LoopAppraisal } from './appraise';
import type { ContractCheckResult, ContractContext, ContractRegistry } from './contract';
import type { LoopRecorder } from './record';
import type { RepairResult as LoopRepairResult, RepairContext, RepairLoop } from './repair';
import type {
  ActionSelector,
  SelectionCandidate,
  SelectionContext,
  SelectionResult,
} from './select';
import type { SelfModelManager } from './self-model';

/** Re-export commonly used types. */
export type {
  ActionSelector,
  Clock,
  ContractCheckResult,
  ContractContext,
  ContractRegistry,
  EconomyState,
  EconomyTask,
  FacultyInput,
  FacultyOutput,
  FacultyRegistry,
  FacultySpec,
  LoopAppraisal,
  LoopRecorder,
  LoopRepairResult,
  Oracle,
  OracleRegistry,
  RepairContext,
  RepairLoop,
  RNG,
  SchedulerConfig,
  SchedulerResult,
  SelectionCandidate,
  SelectionContext,
  SelectionResult,
  SelfModelManager,
  Task,
  Term,
  Truth,
};

/** Loop configuration. */
export interface LoopConfig {
  /** Maximum iterations. */
  maxIterations?: number;
  /** Iteration timeout (ms). */
  iterationTimeoutMs?: number;
  /** Enable recording. */
  recordEnabled?: boolean;
  /** Enable contracts. */
  contractsEnabled?: boolean;
  /** Enable repair. */
  repairEnabled?: boolean;
  /** Enable self-model. */
  selfModelEnabled?: boolean;
  /** Enable appraisal. */
  appraisalEnabled?: boolean;
  /** Correlation ID for tracing. */
  correlationId?: string;
}

/** Default loop config. */
export const defaultLoopConfig: LoopConfig = {
  maxIterations: 10000,
  iterationTimeoutMs: 5000,
  recordEnabled: true,
  contractsEnabled: true,
  repairEnabled: true,
  selfModelEnabled: true,
  appraisalEnabled: true,
};

/** Loop iteration result. */
export interface IterationResult {
  /** Iteration number. */
  iteration: number;
  /** Selected task. */
  selectedTask: EconomyTask | null;
  /** Selection result. */
  selection: SelectionResult;
  /** Action results. */
  actions: ActionResult[];
  /** Judgment results. */
  judgments: JudgmentResult[];
  /** Contract results. */
  contracts: ContractCheckResult[];
  /** Repair results. */
  repairs: LoopRepairResult[];
  /** Appraisal. */
  appraisal?: LoopAppraisal;
  /** Duration (ms). */
  durationMs: number;
  /** Success. */
  success: boolean;
  /** Error if failed. */
  error?: string;
}

/** Action execution result. */
export interface ActionResult {
  /** Action ID. */
  actionId: string;
  /** Task executed. */
  task: EconomyTask;
  /** Success. */
  success: boolean;
  /** Output. */
  output?: unknown;
  /** Effects applied. */
  effects: EffectResult[];
  /** Duration (ms). */
  durationMs: number;
  /** Error if failed. */
  error?: string;
}

/** Effect application result. */
export interface EffectResult {
  /** Effect type. */
  type: string;
  /** Target term. */
  term: Term;
  /** Success. */
  success: boolean;
  /** New truth if updated. */
  newTruth?: Truth;
}

/** Judgment result. */
export interface JudgmentResult {
  /** Judgment ID. */
  judgmentId: string;
  /** Task judged. */
  task: EconomyTask;
  /** Score. */
  score: number;
  /** Confidence. */
  confidence: number;
  /** Details. */
  details: Record<string, unknown>;
}

/** Loop context passed to components. */
export interface LoopContext {
  /** Current iteration. */
  iteration: number;
  /** Deterministic environment. */
  env: Env;
  /** Economy state. */
  economyState: EconomyState;
  /** Pure schedule function. */
  schedule: (
    state: EconomyState,
    rng: RNG,
    clock: Clock,
    successors?: Map<string, Successor[]>
  ) => SchedulerResult;
  /** Pure economy functions. */
  economy: {
    addTask: (state: EconomyState, task: EconomyTask) => EconomyState;
    removeTask: (state: EconomyState, taskId: string) => EconomyState;
    updateTask: (
      state: EconomyState,
      taskId: string,
      updates: Partial<EconomyTask>,
      clock: Clock
    ) => EconomyState;
    getTask: (state: EconomyState, taskId: string) => EconomyTask | undefined;
    getTasksByKind: (state: EconomyState, kind: EconomyTask['kind']) => EconomyTask[];
    getAllTasks: (state: EconomyState) => EconomyTask[];
    activateOverlay: (
      state: EconomyState,
      overlay: import('@senars/economy/index').Overlay
    ) => EconomyState;
    deactivateOverlay: (state: EconomyState, overlayId: string) => EconomyState;
    getStats: (state: EconomyState) => import('@senars/economy/index').SchedulerStats;
    getPickHistory: (state: EconomyState) => import('@senars/economy/index').PickRecord[];
    setSeed: (state: EconomyState, seed: number, rng: RNG) => EconomyState;
  };
  /** Faculty registry. */
  faculties: FacultyRegistry;
  /** Oracle registry. */
  oracles: OracleRegistry;
  /** Contract registry. */
  contracts?: ContractRegistry;
  /** Repair loop. */
  repair?: RepairLoop;
  /** Recorder. */
  recorder?: LoopRecorder;
  /** Self-model. */
  selfModel?: SelfModelManager;
  /** Action selector. */
  selector: ActionSelector;
  /** Configuration. */
  config: LoopConfig;
  /** Correlation ID. */
  correlationId: string;
}

/** Loop event types. */
export const LOOP_EVENTS = [
  'iteration_start',
  'iteration_complete',
  'iteration_failed',
  'selection_made',
  'action_executed',
  'judgment_complete',
  'contract_checked',
  'repair_complete',
  'appraisal_complete',
  'max_iterations_reached',
  'timeout',
] as const;

export type LoopEventType = (typeof LOOP_EVENTS)[number];

export interface LoopEvent {
  type: LoopEventType;
  iteration: number;
  timestamp: number;
  correlationId: string;
  data: Record<string, unknown>;
}

/** Faculty invoker. */
export interface FacultyInvoker {
  spec: FacultySpec;
  invoke: (input: FacultyInput) => Promise<FacultyOutput>;
}
