import { envBool } from '@senars/config';
import type { EventBus as NarEventBus } from '@senars/events';
import type { KernelControlState } from '@senars/schemas';
import { BoundedRing, keyedBy } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import type { CognitiveController } from '@senars/cognitive';
import type { DriveManager } from '@senars/drives';
import { ControlBudgets } from '@senars/kernel/control-budgets';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { KernelBudgetGate } from '@senars/governance/gates/KernelBudgetGate';
import type { MemoryPorts } from '@senars/memory/ports';
import type { NARConfig } from './config';
import type { DecisionPort } from '@senars/ports/index';
import { CycleTrace } from '@senars/proposal/cycle-trace';
import type { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import type { CycleStage, TraceRegion } from '@senars/proposal/stages';
import type { PolicyOptimizer, RLFPLearner } from '@senars/rlfp';
import type { ReasoningAboutReasoning } from '@senars/self';
import type { TaskManager } from '@senars/task';
import { type PhaseTimerSummary, summarizeRegions } from './trace';
import type { Task } from '@senars/types';
import { logger } from './nar-execution-logger';
import {
  admitDerivedTask,
  type CycleSignals,
  rankForAdmission,
  vetoAtEgress,
} from './nar-execution-admission';
import { stimulateDrives } from './nar-execution-drives';
import {
  buildCognitiveStateSummary,
  dispatchToolGoals as dispatchPendingToolGoals,
  injectMetaGoals,
} from './nar-execution-observability';
import type { NARExecutionOptions } from './nar-execution-types';

export type { CognitiveStateSummary, NARExecutionOptions } from './nar-execution-types';

export class NARExecution {
  private _cycleCount = 0;
  /** The kernel control state (CORE.19 C2.1). `manual` driving is `running`. */
  #controlState: KernelControlState = 'running';
  private readonly cycleTrace: CycleTrace;
  private readonly cycleSignals: CycleSignals = {
    testPassed: false,
    testFailed: false,
    contradictionDetected: false,
  };
  private readonly _rlfpRewardHistory = new BoundedRing<number>(100);

  constructor(options: NARExecutionOptions) {
    this.memory = options.memory;
    this.taskManager = options.taskManager;
    this.config = options.config;
    this.rlfp = options.rlfp;
    this.policyOptimizer = options.policyOptimizer;
    this.cognitiveController = options.cognitiveController;
    this.driveManager = options.driveManager;
    this.systemEventBus = options.systemEventBus;
    this.self = options.self;
    this.toolGoalExecutor = options.toolGoalExecutor;
    this.gates = options.gates;
    this.budgets =
      options.budgets ?? new ControlBudgets(options.gates.getBudgetGate() as KernelBudgetGate);
    this.proposals = options.proposals;
    this.cycleTrace = options.cycleTrace ?? new CycleTrace();
    this.decision = options.decision ?? options.config.decision;
    this.onCycleEnd = options.onCycleEnd;
  }

  private readonly memory: MemoryPorts;
  private readonly taskManager: TaskManager;
  private readonly config: NARConfig;
  private readonly rlfp?: RLFPLearner;
  private readonly policyOptimizer?: PolicyOptimizer;
  private readonly cognitiveController: CognitiveController;
  private readonly driveManager?: DriveManager;
  private readonly systemEventBus?: NarEventBus;
  private readonly self?: ReasoningAboutReasoning;
  private readonly toolGoalExecutor?: (goalTerm: Task['term']) => Promise<unknown>;
  private readonly gates: GateRegistry;
  private readonly budgets: ControlBudgets;
  private readonly proposals?: LMProposalProducer;
  private readonly decision?: DecisionPort;
  private readonly onCycleEnd?: (cycleCount: number, config: NARConfig) => Promise<void>;

  /** Stimulate drives based on events — homeostatic regulation. Public so tool layer can report outcomes. */
  stimulateDrives(event: string, _data?: Record<string, unknown>): void {
    stimulateDrives(this.driveManager, event);
  }

  /** Record RLFP reward for averaging and pass to learner */
  recordRLFPReward(reward: number, context?: string): void {
    this._rlfpRewardHistory.push(reward);
    this.rlfp?.reward(reward, context);
  }

  /**
   * `correlationId` names the stimulus that drove the run; every traced region and
   * every gate decision the run makes joins on it, which is what makes "which cycle
   * admitted this belief, for which utterance" answerable.
   */
  async run(steps = 1, signal?: AbortSignal, correlationId?: string): Promise<number> {
    let derived = 0;
    // A paused kernel does not advance: `pause()` is the off switch, and a
    // caller that runs anyway is told nothing happened (CORE.19 C2.1).
    if (this.#controlState === 'paused') return 0;
    this.cycleTrace.setCorrelationId(correlationId);

    // Check RLFP enablement via env var
    const rlfpEnabled = envBool('RLFP_ENABLED') && this.policyOptimizer;

    for (let i = 0; i < steps; i++) {
      if (signal?.aborted) break;

      this._cycleCount++;
      const derivedBeforeCycle = derived;
      await this.region('cycle', async () => {
        // Four of the five declared scopes are per cycle, so they are re-opened
        // here rather than left to exhaust once over the NAR's life (§5.7).
        this.budgets.beginCycle();
        this.cycleSignals.testPassed = false;
        this.cycleSignals.testFailed = false;
        this.cycleSignals.contradictionDetected = false;

        await this.stage('perceive', async () => {
          // Dispatch pending `tool(...)` goals to the tool layer (goal→tool wiring).
          // Must run before processPending so tool goals are executed rather than
          // being added to memory as plain goals.
          await this.dispatchToolGoals();
          const processed = await this.taskManager.processPending();
          derived += processed.length;
        });

        await this.stage('attend', async () => {
          // Update drive states before reasoning
          this.driveManager?.updateCycle();
          // Inject meta-goals from drive homeostasis (e.g. competence < threshold)
          this.injectMetaGoals();
          // Adaptation hook — allows CognitiveController to tune strategies at runtime
          this.cognitiveController.adapt();
        });

        // RLFP-driven reasoning decisions
        let effectiveSteps = 1;

        if (rlfpEnabled && this.policyOptimizer) {
          // Scale step count by exploration rate (high exploration = more steps)
          const explorationRate = this.policyOptimizer.getConfig().explorationRate ?? 0.1;
          effectiveSteps = Math.max(1, Math.round(1 + explorationRate * 4)); // 1-5 steps based on exploration
        }

        const results = await this.stage('reason', () =>
          this.cognitiveController.getInferenceController().step(5000, effectiveSteps * 100, signal)
        );
        derived += results.length;

        // The one stage through which anything reaches state. Model-backed
        // proposals settled by a previous pump land here too, so a producer's work
        // is admitted at a declared boundary and by the same gate as a derivation.
        await this.stage('authorize', async () => {
          const ranking = this.cognitiveController.getParams().inference.ranking;
          const settled = this.proposals?.takeDerived() ?? [];
          // `proposal-application` is a declared scope, so a spent budget and a full
          // queue are the same kind of event with the same kind of reason (§5.7).
          // Symbolic derivations are not charged here: only what arrived from the seam.
          for (const task of await rankForAdmission(
            this.decision,
            await vetoAtEgress(this.decision, this.config.systemOne, results),
            ranking
          ))
            this.admit(task);
          // `proposal-application` is a declared scope, so a spent budget and a
          // full queue become the same kind of event with the same kind of reason
          // (§5.7). Symbolic derivations are not charged: only what the seam sent.
          for (const task of settled) {
            if (!this.budgets.charge('proposal-application')) {
              logger.warn('Proposal application budget exhausted; the rest stay queued');
              break;
            }
            this.admit(task);
          }
        });

        // Homeostatic drive stimulation based on events
        if (this.cycleSignals.testPassed) this.stimulateDrives('test_passed');
        if (this.cycleSignals.testFailed) this.stimulateDrives('test_failed');
        if (this.cycleSignals.contradictionDetected) this.stimulateDrives('contradiction_detected');

        await this.stage('propose', async () => {
          this.pumpProposals(signal);
        });

        await this.stage('learn', async () => {
          const rlfp = this.rlfp;
          if (
            rlfp &&
            this._cycleCount %
              (rlfp.optimizeInterval ?? this.config.rlfp?.optimizeInterval ?? 100) ===
              0
          ) {
            await this.region('rlfp.optimize', () => {
              rlfp.optimize();
              rlfp.updateModel(rlfp.drainPreferences());
            });
          }

          // Self-monitoring: assess quality and trigger self-improvement if low
          const self = this.self;
          if (self && this._cycleCount % 10 === 0) {
            await this.region('self.assess', async () => {
              try {
                const quality = await self.assessQuality();
                logger.debug('Self-assessment', {
                  quality: quality.overall,
                  cycle: this._cycleCount,
                });
                if (quality.overall < 0.4) {
                  await this.region('self.correct', () => self.performSelfCorrection());
                }
              } catch (e) {
                logger.warn('Self-assessment failed', { error: errMsg(e) });
              }
            });
          }

          // Emit cognitive state summary every 10 cycles (observability)
          if (this._cycleCount % 10 === 0) {
            this.emitCognitiveStateSummary();
          }
        });

        // Structured meta-reasoning log: drive stimuli, meta-goal fires
        logger.debug('meta-reasoning', {
          cycle: this._cycleCount,
          driveStates: this.driveManager
            ? keyedBy(
                this.driveManager.getAllStates(),
                (ds) => ds.spec.id,
                (ds) => ds.currentIntensity
              )
            : undefined,
        });

        // Phase C (REFACTOR.todo1): learning consolidation at end of cycle
        if (this.onCycleEnd) {
          await this.onCycleEnd(this._cycleCount, this.config);
        }
      });

      // The kernel heartbeat (CORE.19 M0.2): one `cycle.state` per cycle, after
      // the cycle closes, so the subscriber reads the count the kernel holds.
      this.emitCycleState(derived - derivedBeforeCycle);
    }

    this.region('memory.consolidate', () =>
      this.memory.consolidate({ cycleCount: this._cycleCount })
    );

    logger.debug('run complete', { steps, cycles: this._cycleCount, derived });
    return derived;
  }

  /**
   * Run `work` inside a named stage of the current cycle. Timing is a projection
   * over this trace, so one record is the correctness record and the measurement.
   */
  private async stage<T>(stage: CycleStage, work: () => Promise<T> | T): Promise<T> {
    return this.region(stage, work);
  }

  /** Open a trace region around `work`, closing it even if the work throws. */
  private async region<T>(region: TraceRegion, work: () => Promise<T> | T): Promise<T> {
    const cycle = this._cycleCount;
    this.cycleTrace.begin(cycle, region);
    try {
      return await work();
    } finally {
      this.cycleTrace.end(cycle, region);
    }
  }

  private admit(task: Task): void {
    admitDerivedTask({
      task,
      gates: this.gates,
      memory: this.memory,
      systemEventBus: this.systemEventBus,
      cycleSignals: this.cycleSignals,
      now: () => this.now(),
    });
  }

  /**
   * Kick the off-cycle proposal pass. Deliberately not awaited: a cycle's
   * progress may not depend on a provider, and every await inside the pump is
   * bounded — the error is logged and the cycle continues either way.
   */
  private pumpProposals(signal?: AbortSignal): void {
    this.proposals
      ?.pump(signal)
      .catch((error: unknown) => logger.warn('Proposal pump failed', { error: errMsg(error) }));
  }

  /** Resolves when no producer work is in flight — for the callers allowed to wait. */
  settleProposals(): Promise<void> {
    return this.proposals?.whenSettled() ?? Promise.resolve();
  }

  /** The live cycle's stage record; the trace A1's acceptance reads. */
  getCycleTrace(): CycleTrace {
    return this.cycleTrace;
  }

  /** Timing as a projection over the live trace — the same record, read as spans. */
  getPhaseSummary(): PhaseTimerSummary {
    return summarizeRegions(this.cycleTrace.regions());
  }

  /**
   * Streaming derivation, through the one inference path. The strategies come
   * from the configured slots like every other entry point; the previous
   * `stream/pipeline` was a parallel engine that sampled memory directly and
   * ignored them.
   */
  async *runStream(
    steps = 1,
    maxResults = 100,
    signal?: AbortSignal,
    correlationId?: string
  ): AsyncGenerator<Task> {
    this.cycleTrace.setCorrelationId(correlationId);
    const inference = this.cognitiveController.getInferenceController();
    let count = 0;
    for await (const task of inference.run(maxResults, signal)) {
      if (signal?.aborted) break;
      yield task;
      this.taskManager.addTask(task);
      if (++count >= steps) break;
    }
  }

  getCycleCount(): number {
    return this._cycleCount;
  }

  /**
   * Restore the kernel cycle counter from the persistence boundary (CORE.19
   * C4.1) so a resumed run continues from the cycle it stopped at. The one
   * writer besides the cycle loop itself.
   */
  setCycleCount(count: number): void {
    this._cycleCount = count;
  }

  /** The kernel's clock — the injected one when seeded, `Date.now` otherwise (CORE.19 C4.4, D13). */
  private now(): number {
    return this.config.clock?.() ?? Date.now();
  }

  /** The kernel control state — what a `cycle.state` frame reports (CORE.19 C2.1). */
  getControlState(): KernelControlState {
    return this.#controlState;
  }

  /** The run's stimulus correlation, if the caller declared one (CORE.19 C3.1). */
  getCorrelationId(): string | undefined {
    return this.cycleTrace.getCorrelationId();
  }

  /**
   * Advance exactly one cycle through the kernel's own primitive (CORE.19
   * M0.1/C2.1). `NAR.run(1)` is what every other entry point already does; a
   * step is that same call with a state the observer can name.
   */
  async step(signal?: AbortSignal, correlationId?: string): Promise<number> {
    const previous = this.#controlState;
    this.#controlState = 'stepping';
    try {
      return await this.run(1, signal, correlationId);
    } finally {
      this.#controlState = previous === 'paused' ? 'paused' : 'running';
    }
  }

  /** Stop advancing on `run`; a resume returns to `running` (CORE.19 C2.1). */
  pause(): void {
    this.#controlState = 'paused';
  }

  /** Resume advancing after a pause. */
  resume(): void {
    this.#controlState = 'running';
  }

  /** Emit the per-cycle control heartbeat on the one event stream (CORE.19 M0.2). */
  private emitCycleState(derived: number): void {
    if (!this.systemEventBus) return;
    const spend = this.budgets.getSpendSummary();
    const budget: Record<string, number> = {};
    for (const scope of Object.keys(spend)) budget[scope] = spend[scope]!.spent;
    this.systemEventBus.emit('cycle:state', {
      state: this.#controlState,
      cycle: this._cycleCount,
      phase: this.cycleTrace.current() ?? 'idle',
      activeTasks: this.taskManager.size,
      budget,
      derived,
    });
  }

  /** The live control-budget spend, with each scope's `terminationReason` (§5.7). */
  getSpendSummary(): Record<string, { ceiling: number; spent: number; terminationReason: string }> {
    return this.budgets.getSpendSummary();
  }

  /** Emit cognitive state summary for observability */
  private emitCognitiveStateSummary(): void {
    if (!this.systemEventBus) return;
    this.systemEventBus.emit(
      'cognitive:state:summary',
      buildCognitiveStateSummary(
        () => this.now(),
        this.driveManager,
        this.memory,
        this.budgets,
        this._rlfpRewardHistory
      )
    );
  }

  private injectMetaGoals(): void {
    injectMetaGoals(
      this.config.driveMetaGoals,
      this.driveManager,
      this.budgets,
      this.memory,
      this.taskManager
    );
  }

  /**
   * Dispatch pending `tool_name(args)` goals to the tool layer.
   * Injected meta-goals (e.g. `switch_strategy(...)`) are converted into real
   * tool executions, closing the goal→tool loop. Non-tool goals are left to the
   * reasoner via TaskManager.processPending().
   */
  private async dispatchToolGoals(): Promise<void> {
    await dispatchPendingToolGoals({
      toolGoalExecutor: this.toolGoalExecutor,
      taskManager: this.taskManager,
      recordReward: (reward, context) => this.recordRLFPReward(reward, context),
      driveManager: this.driveManager,
    });
  }
}
