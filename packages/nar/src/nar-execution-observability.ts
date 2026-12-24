import type { DriveManager } from '@senars/drives';
import type { ControlBudgets } from '@senars/kernel/control-budgets';
import { Truth } from '@senars/kernel/truth';
import type { MemoryPorts } from '@senars/memory/ports';
import type { TaskManager } from '@senars/task';
import { operationNameOf, type Term, TermSet } from '@senars/terms';
import { createTask, type Task } from '@senars/types';
import { type BoundedRing } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { mean, roundTo } from '@senars/util/numeric';
import type { NARConfig } from './config';
import { logger } from './nar-execution-logger';
import type { CognitiveStateSummary } from './nar-execution-types';

export function buildCognitiveStateSummary(
  now: () => number,
  driveManager: DriveManager | undefined,
  memory: MemoryPorts,
  budgets: ControlBudgets,
  rlfpRewardHistory: BoundedRing<number>
): CognitiveStateSummary {
  const driveStates = driveManager?.getAllStates() ?? [];
  const activeDrives: Record<string, number> = {};
  for (const ds of driveStates) {
    activeDrives[ds.spec.id] = ds.currentIntensity;
  }

  // Both of the population-sized reads in the cycle are `control-work` (A7):
  // observability that costs O(N) is control work and is bounded like it.
  const goals = budgets.charge('control-work') ? (memory.getGoals?.() ?? []) : [];
  const activeMetaGoals = goals
    .filter((g) => operationNameOf(g.term) !== undefined)
    .map((g) => g.term.toString())
    .slice(0, 10);

  // Calculate AIKR pressure
  const stats = budgets.charge('control-work') ? memory.getStatistics?.() : undefined;
  // An exhausted `control-work` budget means *unmeasured*, and "no pressure" and
  // "no measurement" are different answers — reporting 'low' for both makes a
  // bounded system look healthy precisely when it is going blind.
  const memoryPressure = stats?.memoryPressure;
  let aikrPressure: CognitiveStateSummary['aikr_pressure'] = 'unknown';
  if (memoryPressure !== undefined) {
    aikrPressure = memoryPressure > 0.8 ? 'high' : memoryPressure > 0.5 ? 'medium' : 'low';
  }

  // Average RLFP reward
  const rlfpRewardAvg = mean(rlfpRewardHistory);

  return {
    timestamp: new Date(now()).toISOString(),
    active_drives: activeDrives,
    active_meta_goals: activeMetaGoals,
    pending_tool_executions: [], // Would be populated by tool execution tracking
    aikr_pressure: aikrPressure,
    rlfp_reward_avg: roundTo(rlfpRewardAvg),
  };
}

/**
 * Inject meta-goals driven by homeostatic drive state (CORE.19 C5.6).
 *
 * The mapping and the decision live behind `config.driveMetaGoals` — an
 * **optional** policy, absent by default, so a NAR that does not bind one runs
 * exactly as it did when this path was inert. When a drive falls below the
 * policy's threshold, the corresponding self-operation goal is injected so the
 * tool layer can act (e.g. switch strategy, run scenarios).
 */
export function injectMetaGoals(
  policy: NARConfig['driveMetaGoals'],
  driveManager: DriveManager | undefined,
  budgets: ControlBudgets,
  memory: MemoryPorts,
  taskManager: TaskManager
): void {
  if (!policy || !driveManager) return;

  const activeTerms = new TermSet();
  // De-duplicating against every goal is control work (A7) — and the only
  // reason to skip it is an exhausted budget, not a missing method.
  if (budgets.charge('control-work'))
    for (const goal of memory.getGoals?.() ?? []) activeTerms.add(goal.term);
  // Include pending tasks so we don't re-inject the same goal across cycles
  const peeked = taskManager.peekTask();
  if (peeked) {
    activeTerms.add(peeked.term);
  }

  for (const term of policy.plan({
    drives: driveManager.getAllStates(),
    active: activeTerms,
  })) {
    taskManager.addTask(createTask(term, 'goal', Truth.NEUTRAL));
    logger.debug('Injected meta-goal from drive', { goal: term.toString() });
  }
}

/** A tool goal is an `operation`: `move(dir-->left)`, by kind and by nothing else. */
function isToolGoal(term: Term): boolean {
  return operationNameOf(term) !== undefined;
}

/**
 * Dispatch pending `tool_name(args)` goals to the tool layer.
 * Injected meta-goals (e.g. `switch_strategy(...)`) are converted into real
 * tool executions, closing the goal→tool loop. Non-tool goals are left to the
 * reasoner via TaskManager.processPending().
 */
export async function dispatchToolGoals(params: {
  toolGoalExecutor?: (goalTerm: Task['term']) => Promise<unknown>;
  taskManager: TaskManager;
  recordReward: (reward: number, context?: string) => void;
  driveManager?: DriveManager;
}): Promise<void> {
  const { toolGoalExecutor, taskManager, recordReward, driveManager } = params;
  if (!toolGoalExecutor) return;

  for (const task of taskManager.getPending()) {
    if (!isToolGoal(task.term)) continue;

    // Take ownership of the goal so it is not re-added as a plain memory goal.
    taskManager.removePending(task.stamp.id);

    try {
      const result = (await toolGoalExecutor(task.term)) as
        | { success?: boolean; error?: string }
        | undefined;
      const ok = result?.success !== false;
      logger.debug('Dispatched tool goal', {
        goal: task.term.toString(),
        success: ok,
        error: result?.error,
      });
      if (ok) {
        recordReward(0.7, 'tool-goal-success');
        driveManager?.stimulate('competence', 0.1);
      } else {
        recordReward(-0.3, 'tool-goal-failure');
        driveManager?.stimulate('competence', -0.1);
      }
    } catch (e) {
      logger.warn('Tool goal dispatch failed', {
        goal: task.term.toString(),
        error: errMsg(e),
      });
      recordReward(-0.5, 'tool-goal-error');
      driveManager?.stimulate('competence', -0.15);
    }
  }
}
