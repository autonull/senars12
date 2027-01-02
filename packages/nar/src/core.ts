import { updateCognitiveStateMetrics } from '@senars/metrics';
import type { SystemsRuntime } from '@senars/protocol/index';
import type { Term } from '@senars/terms';
import type { NARConfig } from './config';
import { GATE_LOG_FLUSH_CYCLES } from './nar-base';
import { NARExecution } from './nar-execution';
import { NAROperations } from './nar-operations';
import './nar-lifecycle';
import './nar-control';
import './nar-query';
import './nar-services';
import './nar-proposal-setup';

export { NarEventBus } from '@senars/types/events';
export type {
  NARConfig,
  RLFPConfig,
  SystemOneConfig,
  SystemOneFileConfig,
  SystemOneRuntimeConfig,
} from './config';

export class NAR extends NAROperations implements SystemsRuntime {
  protected override createExecution(): NARExecution {
    return new NARExecution({
      memory: this.memory,
      taskManager: this.taskManager,
      config: this.config,
      rlfp: this.rlfp,
      policyOptimizer: this.rlfp?.policyOptimizerPublic,
      cognitiveController: this.cognitiveController,
      driveManager: this.driveManager,
      systemEventBus: this.systemEventBus,
      self: this.self,
      toolGoalExecutor: async (goalTerm: Term) => this.tools.executeToolGoal(goalTerm),
      gates: this.gates,
      budgets: this.controlBudgets,
      proposals: this.proposals,
      cycleTrace: this.config.cycleTrace,
      onCycleEnd: async (cycleCount: number, config: NARConfig) => {
        await this.maybeConsolidateLearning(cycleCount, config);
        if (++this.cyclesSinceGateFlush >= GATE_LOG_FLUSH_CYCLES) {
          this.cyclesSinceGateFlush = 0;
          await this.flushLogs();
        }
        this.kernelRewind.maybeCapture(cycleCount);

        // Update cognitive state metrics for Prometheus /metrics endpoint (O1)
        try {
          const beliefCount = this.getBeliefs().length;
          const goalCount = this.getGoals().length;
          const driveStates = this.driveManager?.getAllStates() ?? [];
          const drives: Record<string, number> = {};
          for (const ds of driveStates) {
            drives[ds.spec.id] = ds.currentIntensity;
          }
          const focusBag = this.games.getFocusBag();
          const focusWeights: Record<string, number> = {};
          for (const [focusId, weight] of focusBag.getFocusWeights()) {
            focusWeights[focusId] = weight;
          }
          const activeTasks: Record<string, number> = {};
          for (const focus of focusBag.all()) {
            activeTasks[focus.id] = focus.tasks.size;
          }
          updateCognitiveStateMetrics({
            beliefCount,
            goalCount,
            drives,
            focusWeights,
            activeCycles: cycleCount,
            activeTasks,
          });
        } catch {
          // Silent failure for metrics - never throw from observability
        }
      },
    });
  }
}
