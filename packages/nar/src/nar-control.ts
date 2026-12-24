import { type AutonomyTickReport } from '@senars/autonomy/index';
import { CognitiveController } from '@senars/cognitive';
import { contradicts, deonticallyOpposes } from '@senars/facade/index';
import { driveCycles } from '@senars/kernel/cycle-driver';
import type { DerivationStep, KernelControlState, ReasoningBudget } from '@senars/schemas/index';
import { type RewindReport } from '@senars/state/checkpoint';
import type { Term, Truth as TruthType } from '@senars/terms';
import { fromNarsese, Truth, termParser } from '@senars/terms';
import { createTask, NEUTRAL_BUDGET, type Task, type TaskType } from '@senars/types';
import { type NARConfig } from './config';
import { GATE_LOG_FLUSH_CYCLES } from './nar-base';
import { NARLifecycle } from './nar-lifecycle';

export abstract class NARControl extends NARLifecycle {

  async input(
    input: string | Term,
    type: TaskType = 'belief',
    truth?: TruthType,
    correlationId?: string
  ): Promise<void> {
    return this.io.input(input, type, truth, correlationId);
  }

  async believe(input: string | Term, truth?: TruthType, correlationId?: string): Promise<void> {
    if (this.constitutionRefuses(input)) return;
    return this.io.believe(input, truth, correlationId);
  }

  async goal(input: string | Term, truth?: TruthType, correlationId?: string): Promise<void> {
    if (this.constitutionRefuses(input)) return;
    return this.io.goal(input, truth, correlationId);
  }

  /** Registered constitution clauses refuse violating beliefs/goals at admission. */
  private constitutionRefuses(input: string | Term): boolean {
    if (this._constitution.length === 0) return false;
    const term = typeof input === 'string' ? termParser.parseWithTruth(input).term : input;
    if (!term || !this.violatesConstitution(term)) return false;
    this.systemEventBus.emit('constitution:violation', { term: term.toString() });
    return true;
  }

  /**
   * Term-level constitution refusal (TODO16 §1.9): the one predicate every
   * seam shares — `believe`/`goal` admission, the rule processor's
   * conclusions, and the perceive store half.
   */
  violatesConstitution(term: Term): boolean {
    return this._constitution.some(
      (c) => contradicts(term, c.term) || deonticallyOpposes(term, c.term)
    );
  }

  async question(input: string | Term, correlationId?: string): Promise<void> {
    return this.io.question(input, correlationId);
  }

  /**
   * Retract a concept (Flow C): remove it from memory and announce the removal
   * on the bus so the graph follows. The reason names the cause — a user
   * retraction, not forgetting — so the event stream tells the truth about why
   * a concept left the store. Returns `false` when there was nothing to remove,
   * which is how a caller learns a retract did not happen rather than assuming it.
   */
  retract(input: string | Term): boolean {
    const term = typeof input === 'string' ? fromNarsese(input) : input;
    if (!term || !this.memory.removeConcept(term)) return false;
    this.getEventBus().emit('concept:removed', { term, reason: 'retracted' });
    return true;
  }

  async run(steps = 1, signal?: AbortSignal, correlationId?: string): Promise<number> {
    return this.execution.run(steps, signal, correlationId);
  }

  /**
   * The kernel-owned driver loop (CORE.19 C2.1): advance up to `cycles` times,
   * stopping on abort, refusing while an autonomous mode owns the clock so an
   * external loop cannot race the heartbeat (C5.2).
   */
  runCycles = (cycles: number, signal?: AbortSignal): Promise<number> =>
    driveCycles(this.run.bind(this), cycles, this.getAutonomyConfig(), signal);

  /**
   * Advance exactly one cycle through the kernel control plane (CORE.19
   * M0.1/C2.1). Distinct from `run(1)` only in the control state it reports:
   * a step says so on `cycle:state`, a run does not.
   */
  async step(signal?: AbortSignal, correlationId?: string): Promise<number> {
    return this.execution.step(signal, correlationId);
  }

  /** Stop the kernel advancing on `run` (CORE.19 C2.1). */
  pause(): void {
    this.execution.pause();
  }

  /** Resume a paused kernel. */
  resume(): void {
    this.execution.resume();
  }

  getControlState(): KernelControlState {
    return this.execution.getControlState();
  }

  /**
   * Run one autonomy tick: step the kernel and evaluate the enabled policies
   * (CORE.19 C5.1). `null` when the loop is not wired (autonomy never started).
   */
  async autonomyTick(): Promise<AutonomyTickReport | null> {
    return this.autonomy ? this.autonomy.tick() : null;
  }

  /** Recent inference-rule fires, oldest first (CORE.19 M0.3/C3.1). */
  getRuleFires(limit?: number): readonly DerivationStep[] {
    return this.processor.getRecorder().fires(limit);
  }

  /** The rule fires recorded in one kernel cycle. */
  getRuleFiresByCycle(cycle: number): readonly DerivationStep[] {
    return this.processor.getRecorder().firesByCycle(cycle);
  }

  /** The rule fires whose conclusion is `term` — the concept-indexed fire view (CORE.19 C3.2). */
  getRuleFiresByConclusion(term: string): readonly DerivationStep[] {
    return this.processor.getRecorder().firesByConclusion(term);
  }

  /** The one fire with this id, or `undefined` — the id a `derivation.accepted` carries. */
  getRuleFireById(stepId: string): DerivationStep | undefined {
    return this.processor.getRecorder().fireById(stepId);
  }

  /** The run's stimulus correlation, if the caller declared one (CORE.19 C3.1). */
  getCorrelationId(): string | undefined {
    return this.execution.getCorrelationId();
  }

  async *runStream(
    steps = 1,
    maxResults = 100,
    signal?: AbortSignal,
    correlationId?: string
  ): AsyncGenerator<Task> {
    yield* this.execution.runStream(steps, maxResults, signal, correlationId);
  }

  /**
   * Raise or lower the kernel's cycle ceiling (CORE.19 C2.4). A single scalar
   * because that is what `reasoning.adjust-budget` carries; the other budget
   * dimensions keep their declared ceilings and consumption is left untouched.
   */
  adjustCycleBudget(maxCycles: number): void {
    this.budgetGate.setBudget({ ...this.budgetGate.getBudget(), maxCycles });
  }

  /**
   * The kernel's own budget — the one every charge is accounted against, not the
   * registry's (CORE.19 C2.4). Read-only: `adjustCycleBudget` is the one writer.
   */
  getBudget(): Readonly<ReasoningBudget> {
    return this.budgetGate.getBudget();
  }

  /**
   * Rewind the kernel toward an earlier cycle (CORE.19 C2.3). Declared-partial:
   * restores the newest checkpoint at or before `cycleCount - cycles` — the graph
   * and the boundary fields — and reports the state deliberately not restored
   * (RNG, the rings, the append-only log). Never implies a full restore.
   */
  async rewind(cycles = 1): Promise<RewindReport> {
    const report = await this.kernelRewind.rewind(cycles);
    this.systemEventBus.emit('cycle:rewound', report);
    return report;
  }

  /** Capture the pre-pass consolidation checkpoint the loop can recover from (CORE.19 C5.5). */
  checkpointConsolidation(cycle: number): void {
    this.kernelRewind.captureConsolidation(cycle);
  }

  /** Undo the last consolidation pass by restoring its pre-pass checkpoint (CORE.19 C5.5). */
  recoverConsolidation(): Promise<RewindReport | null> {
    return this.kernelRewind.recover();
  }


  getController(): CognitiveController | undefined {
    return this.cognitiveController;
  }

  setConstitution(beliefs: Task[]): void {
    this._constitution = beliefs.map((b) => ({
      ...b,
      stamp: { ...b.stamp, source: 'CONSTITUTION' as const },
    }));
  }

  /**
   * Register constitution clauses from Narsese strings — the production
   * data source (TODO16 §1.9): `NARConfig.constitution` and composition
   * roots pass genome-declared rows here. An unparseable clause is refused
   * on the bus (`constitution:invalid-clause`), never silently dropped.
   */
  override setConstitutionNarsese(clauses: readonly string[]): void {
    const tasks: Task[] = [];
    for (const clause of clauses) {
      const parsed = termParser.parseTask(clause);
      if (!parsed?.term) {
        this.systemEventBus?.emit('constitution:invalid-clause', { clause });
        continue;
      }
      tasks.push(createTask(parsed.term, 'belief', parsed.truth ?? Truth.NEUTRAL, NEUTRAL_BUDGET));
    }
    this.setConstitution(tasks);
  }

  getConstitution(): Task[] {
    return [...this._constitution];
  }

  checkConstitutionViolation(belief: Task): boolean {
    return this.violatesConstitution(belief.term);
  }
}
