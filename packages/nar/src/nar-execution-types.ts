import type { CognitiveController } from '@senars/cognitive';
import type { DriveManager } from '@senars/drives';
import type { EventBus as NarEventBus } from '@senars/events';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { ControlBudgets } from '@senars/kernel/control-budgets';
import type { MemoryPorts } from '@senars/memory/ports';
import type { DecisionPort } from '@senars/ports/index';
import type { CycleTrace } from '@senars/proposal/cycle-trace';
import type { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import type { PolicyOptimizer, RLFPLearner } from '@senars/rlfp';
import type { ReasoningAboutReasoning } from '@senars/self';
import type { TaskManager } from '@senars/task';
import type { Task } from '@senars/types';
import type { NARConfig } from './config';

/** Cognitive state summary for observability */
export interface CognitiveStateSummary {
  timestamp: string;
  active_drives: Record<string, number>;
  active_meta_goals: string[];
  pending_tool_executions: string[];
  aikr_pressure: 'unknown' | 'low' | 'medium' | 'high';
  rlfp_reward_avg: number;
}

export interface NARExecutionOptions {
  memory: MemoryPorts;
  taskManager: TaskManager;
  config: NARConfig;
  rlfp?: RLFPLearner;
  policyOptimizer?: PolicyOptimizer;
  cognitiveController: CognitiveController;
  driveManager?: DriveManager;
  systemEventBus?: NarEventBus;
  self?: ReasoningAboutReasoning;
  toolGoalExecutor?: (goalTerm: Task['term']) => Promise<unknown>;
  gates: GateRegistry;
  /**
   * TODO29.a §5.7: the declared control budgets, re-opened at the top of every
   * cycle. Absent ⇒ the declared defaults over the same gate, which is what a
   * NAR built without a composition root gets.
   */
  budgets?: ControlBudgets;
  /** Absent in the no-producer configuration: the cycle then stages nothing. */
  proposals?: LMProposalProducer;
  /**
   * TODO29.a §5.11, A11: the decision layer, reached from the cycle. **Optional
   * per call site** — a NAR built without one takes its own declared path, which
   * is the four-configuration matrix in miniature.
   *
   * Read from `config` when not given, so binding a port is a configuration
   * change rather than a wiring change: `nar.ts` is under a monolith budget that
   * exists to keep composition out of the facade, and a port that has to be
   * threaded through the constructor is a line of that budget spent on nothing.
   */
  decision?: DecisionPort;
  /** Optional callback invoked at the end of each cycle for learning consolidation (Phase C REFACTOR.todo1). */
  onCycleEnd?: (cycleCount: number, config: NARConfig) => Promise<void>;
  /** Instance-owned cycle telemetry (C12); absent ⇒ the execution owns a fresh trace. */
  cycleTrace?: CycleTrace;
}
