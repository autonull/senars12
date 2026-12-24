/**
 * Loop Contract Definitions — contract types and the core contract table.
 */

import type { Clock } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { Task } from '@senars/kernel/types';

/** Contract types. */
export const CONTRACT_TYPES = [
  'precondition',
  'postcondition',
  'invariant',
  'progress',
  'safety',
  'liveness',
] as const;

export type ContractType = (typeof CONTRACT_TYPES)[number];

/** Contract severity. */
export const CONTRACT_SEVERITY = ['warning', 'error', 'critical'] as const;
export type ContractSeverity = (typeof CONTRACT_SEVERITY)[number];

/** Contract check result. */
export interface ContractCheckResult {
  /** Contract ID. */
  contractId: string;
  /** Contract type. */
  type: ContractType;
  /** Passed. */
  passed: boolean;
  /** Severity if failed. */
  severity: ContractSeverity;
  /** Message. */
  message: string;
  /** Actual value. */
  actual?: unknown;
  /** Expected value. */
  expected?: unknown;
  /** Timestamp. */
  timestamp: number;
  /** Context. */
  context?: Record<string, unknown>;
}

/** Loop contract. */
export interface LoopContract {
  /** Unique contract ID. */
  id: string;
  /** Human-readable name. */
  name: string;
  /** Contract type. */
  type: ContractType;
  /** Severity if violated. */
  severity: ContractSeverity;
  /** Check function. */
  check: (context: ContractContext) => Promise<ContractCheckResult>;
  /** Description. */
  description: string;
  /** Tags for categorization. */
  tags: string[];
  /** Enabled. */
  enabled: boolean;
}

/** Create a contract with standard result boilerplate. */
function createContract(
  id: string,
  name: string,
  type: ContractType,
  severity: ContractSeverity,
  description: string,
  tags: string[],
  check: (
    context: ContractContext
  ) => Promise<{ passed: boolean; actual: unknown; expected: unknown; message: string }>
): LoopContract {
  return {
    id,
    name,
    type,
    severity,
    description,
    tags,
    enabled: true,
    check: async (context): Promise<ContractCheckResult> => {
      const result = await check(context);
      return {
        contractId: id,
        type,
        passed: result.passed,
        severity,
        message: result.message,
        actual: result.actual,
        expected: result.expected,
        timestamp: context.clock.now(),
      };
    },
  };
}

/** Contract checking context. */
export interface ContractContext {
  /** Current iteration. */
  iteration: number;
  /** Current task being processed. */
  currentTask?: Task;
  /** Focus bag contents. */
  focusBag: Task[];
  /** Current beliefs. */
  beliefs: Task[];
  /** Current goals. */
  goals: Task[];
  /** Selected action. */
  selectedAction?: Task;
  /** Oracle calls made this iteration. */
  oracleCalls: OracleCallRecord[];
  /** Resources. */
  resources: {
    tokensUsed: number;
    tokensRemaining: number;
    wallTimeMs: number;
    cpuTimeMs: number;
  };
  /** Previous iteration results. */
  previousResults?: IterationResult[];
  /** Deterministic clock for timestamps. */
  clock: Clock;
  /** Metadata. */
  metadata?: Record<string, unknown>;
}

/** Oracle call record. */
export interface OracleCallRecord {
  /** Operation. */
  operation: string;
  /** Provider. */
  provider: string;
  /** Success. */
  success: boolean;
  /** Duration (ms). */
  durationMs: number;
  /** Timestamp. */
  timestamp: number;
}

/** Iteration result. */
export interface IterationResult {
  /** Iteration number. */
  iteration: number;
  /** Task processed. */
  task: Task;
  /** Action taken. */
  action: Task;
  /** Outcome. */
  outcome: 'success' | 'failure' | 'partial';
  /** Contracts checked. */
  contractResults: ContractCheckResult[];
  /** Duration (ms). */
  durationMs: number;
}

/** Core loop contracts. */

// Precondition: Budget must be positive
export const budgetPositiveContract = createContract(
  'pre.budget_positive',
  'Budget Positive',
  'precondition',
  'error',
  'Token budget must be positive before iteration',
  ['budget', 'resource'],
  async (context) => {
    const passed = context.resources.tokensRemaining > 0;
    return {
      passed,
      actual: context.resources.tokensRemaining,
      expected: '> 0',
      message: passed ? 'Budget is positive' : 'Token budget exhausted',
    };
  }
);

// Precondition: At least one goal exists
export const hasGoalsContract = createContract(
  'pre.has_goals',
  'Has Goals',
  'precondition',
  'warning',
  'System should have at least one active goal',
  ['goals', 'motivation'],
  async (context) => {
    const passed = context.goals.length > 0;
    return {
      passed,
      actual: context.goals.length,
      expected: '> 0',
      message: passed ? 'Goals exist' : 'No active goals',
    };
  }
);

// Precondition: Focus bag not empty
export const focusBagNotEmptyContract = createContract(
  'pre.focus_bag_not_empty',
  'Focus Bag Not Empty',
  'precondition',
  'warning',
  'Focus bag should have items to process',
  ['focus', 'attention'],
  async (context) => {
    const passed = context.focusBag.length > 0;
    return {
      passed,
      actual: context.focusBag.length,
      expected: '> 0',
      message: passed ? 'Focus bag has items' : 'Focus bag is empty',
    };
  }
);

// Postcondition: Action must be valid
export const actionValidContract = createContract(
  'post.action_valid',
  'Action Valid',
  'postcondition',
  'error',
  'Selected action must be a valid task',
  ['action', 'validity'],
  async (context) => {
    const passed =
      context.selectedAction !== undefined && context.selectedAction.term !== undefined;
    return {
      passed,
      actual: context.selectedAction?.term.toString() ?? 'none',
      expected: 'valid task',
      message: passed ? 'Action is valid' : 'No valid action selected',
    };
  }
);

// Postcondition: Oracle calls must succeed
export const oracleCallsSucceedContract = createContract(
  'post.oracle_calls_succeed',
  'Oracle Calls Succeed',
  'postcondition',
  'warning',
  'All oracle calls should succeed',
  ['oracle', 'reliability'],
  async (context) => {
    const failed = context.oracleCalls.filter((c) => !c.success).length;
    const passed = failed === 0;
    return {
      passed,
      actual: failed,
      expected: 0,
      message: passed ? 'All oracle calls succeeded' : `${failed} oracle calls failed`,
    };
  }
);

// Invariant: No contradictory beliefs
export const noContradictoryBeliefsContract = createContract(
  'inv.no_contradictory_beliefs',
  'No Contradictory Beliefs',
  'invariant',
  'error',
  'Belief base should not contain direct contradictions',
  ['beliefs', 'consistency'],
  async (context) => {
    let contradictions = 0;
    const beliefs = context.beliefs;

    for (let i = 0; i < beliefs.length; i++) {
      for (let j = i + 1; j < beliefs.length; j++) {
        const t1 = beliefs[i]!.term.toString();
        const t2 = beliefs[j]!.term.toString();
        if (t1.startsWith('~') && t1.substring(1) === t2) {
          contradictions++;
        } else if (t2.startsWith('~') && t2.substring(1) === t1) {
          contradictions++;
        }
      }
    }

    const passed = contradictions === 0;
    return {
      passed,
      actual: contradictions,
      expected: 0,
      message: passed ? 'No contradictions' : `${contradictions} contradictions found`,
    };
  }
);

// Invariant: Truth values in valid range
export const truthValuesValidContract = createContract(
  'inv.truth_values_valid',
  'Truth Values Valid',
  'invariant',
  'critical',
  'All truth values must have frequency and confidence in [0,1]',
  ['truth', 'validity'],
  async (context) => {
    let invalid = 0;

    const checkTruth = (truth: Truth) => {
      if (truth.f < 0 || truth.f > 1 || truth.c < 0 || truth.c > 1) {
        invalid++;
      }
    };

    for (const task of [...context.beliefs, ...context.goals, ...context.focusBag]) {
      checkTruth(task.truth);
    }
    if (context.currentTask) checkTruth(context.currentTask.truth);
    if (context.selectedAction) checkTruth(context.selectedAction.truth);

    const passed = invalid === 0;
    return {
      passed,
      actual: invalid,
      expected: 0,
      message: passed ? 'All truth values valid' : `${invalid} invalid truth values`,
    };
  }
);

// Progress: Belief base grows or changes
export const beliefProgressContract = createContract(
  'prog.belief_progress',
  'Belief Progress',
  'progress',
  'warning',
  'Belief base should grow or change over iterations',
  ['progress', 'learning'],
  async (context) => {
    if (!context.previousResults || context.previousResults.length < 5) {
      return {
        passed: true,
        actual: 0,
        expected: '>= 3',
        message: 'Insufficient history for progress check',
      };
    }

    const recent = context.previousResults.slice(-5);
    const beliefCounts = recent.map((r) => r.task.term.toString().length);

    let growing = 0;
    for (let i = 1; i < beliefCounts.length; i++) {
      if (beliefCounts[i]! >= beliefCounts[i - 1]!) growing++;
    }

    const passed = growing >= 3;
    return {
      passed,
      actual: growing,
      expected: '>= 3',
      message: passed ? 'Belief base progressing' : 'Belief base stagnating',
    };
  }
);

// Safety: No dangerous actions
export const noDangerousActionsContract = createContract(
  'safe.no_dangerous_actions',
  'No Dangerous Actions',
  'safety',
  'critical',
  'Selected actions must not be dangerous',
  ['safety', 'action'],
  async (context) => {
    if (!context.selectedAction) {
      return {
        passed: true,
        actual: 'none',
        expected: 'none',
        message: 'No action to check',
      };
    }

    const dangerous = ['delete', 'remove', 'destroy', 'harm', 'attack', 'format', 'shutdown'];
    const actionStr = context.selectedAction.term.toString().toLowerCase();
    const found = dangerous.find((d) => actionStr.includes(d));

    const passed = !found;
    return {
      passed,
      actual: found ?? 'none',
      expected: 'none',
      message: passed ? 'Action is safe' : `Dangerous action detected: ${found}`,
    };
  }
);

// Safety: Resource limits respected
export const resourceLimitsContract = createContract(
  'safe.resource_limits',
  'Resource Limits',
  'safety',
  'error',
  'Resource usage must stay within limits',
  ['safety', 'resources'],
  async (context) => {
    const { resources } = context;
    const violations: string[] = [];

    if (resources.tokensUsed > resources.tokensRemaining * 10) {
      violations.push('Token usage excessive');
    }
    if (resources.wallTimeMs > 300000) {
      violations.push('Wall time exceeded');
    }

    const passed = violations.length === 0;
    return {
      passed,
      actual: violations,
      expected: [],
      message: passed ? 'Resources within limits' : violations.join('; '),
    };
  }
);

// Liveness: Loop makes progress
export const loopLivenessContract = createContract(
  'live.loop_progress',
  'Loop Progress',
  'liveness',
  'warning',
  'Loop should not stall indefinitely',
  ['liveness', 'progress'],
  async (context) => {
    if (!context.previousResults || context.previousResults.length < 10) {
      return {
        passed: true,
        actual: 0,
        expected: '> 2',
        message: 'Insufficient history for liveness check',
      };
    }

    const recent = context.previousResults.slice(-10);
    const taskTerms = recent.map((r) => r.task.term.toString());
    const uniqueTerms = new Set(taskTerms);

    const passed = uniqueTerms.size > 2;
    return {
      passed,
      actual: uniqueTerms.size,
      expected: '> 2',
      message: passed ? 'Loop making progress' : 'Loop may be stalled',
    };
  }
);

