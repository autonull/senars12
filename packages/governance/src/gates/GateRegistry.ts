import type {
  AutonomyMode,
  AutonomyModeChangedEvent,
  BudgetExhaustedEvent,
  CognitiveEvent,
  PolicyViolationEvent,
  ReasoningBudget,
} from '@senars/schemas';
import type { GateLogKey } from '@senars/kernel/event-ring';
import type { IActionGate, IBudgetGate, IPerceptionGate, IRewardGate } from './interfaces';
import { KernelActionGate, type KernelActionGateConfig } from './KernelActionGate';
import { KernelBudgetGate, type KernelBudgetGateConfig } from './KernelBudgetGate';
import { KernelPerceptionGate, type KernelPerceptionGateConfig } from './KernelPerceptionGate';
import { KernelRewardGate, type KernelRewardGateConfig } from './KernelRewardGate';
import type { SourceReputation } from '@senars/kernel/source-reputation';

/** One persisted gate event and the ring it came from — the C4.3 replay input. */
export interface GateLogEntry {
  gate: GateLogKey;
  event: CognitiveEvent;
}

/**
 * The four gate configs, as each gate accepts them, plus the two registry-wide
 * settings. Spelled with the gate modules' own config types so a field can
 * never exist on a gate and be missing here.
 */
export interface GateRegistryInit {
  perceptionConfig?: Partial<KernelPerceptionGateConfig>;
  actionConfig?: Partial<KernelActionGateConfig>;
  rewardConfig?: Partial<KernelRewardGateConfig>;
  budgetConfig?: Partial<KernelBudgetGateConfig>;
  initialBudget?: ReasoningBudget;
  initialAutonomyMode?: AutonomyMode;
}

export interface IGateRegistry {
  getPerceptionGate(): IPerceptionGate;
  getActionGate(): IActionGate;
  getRewardGate(): IRewardGate;
  getBudgetGate(): IBudgetGate;
  initialize(config?: GateRegistryInit): void;
  isInitialized(): boolean;
  reset(): void;
  getAllEventLogs(): {
    perception: ReadonlyArray<CognitiveEvent>;
    action: ReadonlyArray<PolicyViolationEvent>;
    autonomy: ReadonlyArray<AutonomyModeChangedEvent>;
    reward: ReadonlyArray<PolicyViolationEvent>;
    budget: ReadonlyArray<BudgetExhaustedEvent>;
  };
  /** Re-seed the rings from a persisted gate log (CORE.19 C4.3); returns how many events landed. */
  restoreEventLogs(entries: ReadonlyArray<GateLogEntry>): number;
  clearAllEventLogs(): void;
}

/** The four gates a registry owns, by the name each is reached under. */
interface GateSet {
  readonly perception: KernelPerceptionGate;
  readonly action: KernelActionGate;
  readonly reward: KernelRewardGate;
  readonly budget: KernelBudgetGate;
}

export class GateRegistry implements IGateRegistry {
  private gates: GateSet;
  private initialized = false;

  constructor(private readonly measurement?: import('@senars/kernel/measurement').MeasurementPort) {
    this.gates = this.construct();
  }

  /**
   * The one place a gate exists. Construction, configuration and `reset` each used
   * to spell the same four lines, so a fifth gate meant three edits and a reset
   * could leave one of them behind.
   */
  private construct(config?: GateRegistryInit): GateSet {
    const withMeasurement = <T extends object>(gateConfig?: T): T =>
      ({
        ...gateConfig,
        measurement:
          (gateConfig as { measurement?: unknown } | undefined)?.measurement ?? this.measurement,
      }) as T;
    return {
      perception: new KernelPerceptionGate(withMeasurement(config?.perceptionConfig)),
      action: new KernelActionGate(withMeasurement(config?.actionConfig)),
      reward: new KernelRewardGate(withMeasurement(config?.rewardConfig)),
      budget: new KernelBudgetGate(withMeasurement(config?.budgetConfig)),
    };
  }

  /** Phase E (REFACTOR.todo1): attach source reputation to the perception gate. */
  setReputation(reputation: SourceReputation): void {
    this.gates.perception.setReputation(reputation);
  }

  getPerceptionGate(): IPerceptionGate {
    return this.gates.perception;
  }

  getActionGate(): IActionGate {
    return this.gates.action;
  }

  getRewardGate(): IRewardGate {
    return this.gates.reward;
  }

  getBudgetGate(): IBudgetGate {
    return this.gates.budget;
  }

  initialize(config?: GateRegistryInit): void {
    if (this.initialized) return;

    this.gates = this.construct(config);

    if (config?.initialBudget) {
      this.gates.budget.setBudget(config.initialBudget);
    }
    if (config?.initialAutonomyMode) {
      this.gates.action.setAutonomyMode(config.initialAutonomyMode);
    }

    this.initialized = true;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  reset(): void {
    this.gates = this.construct();
    this.initialized = false;
  }

  getAllEventLogs(): {
    perception: ReturnType<KernelPerceptionGate['getEventLog']>;
    action: ReturnType<KernelActionGate['getEventLog']>;
    autonomy: ReturnType<KernelActionGate['getAutonomyLog']>;
    reward: ReturnType<KernelRewardGate['getEventLog']>;
    budget: ReturnType<KernelBudgetGate['getEventLog']>;
  } {
    const { perception, action, reward, budget } = this.gates;
    return {
      perception: perception.getEventLog(),
      action: action.getEventLog(),
      autonomy: action.getAutonomyLog(),
      reward: reward.getEventLog(),
      budget: budget.getEventLog(),
    };
  }

  /**
   * Route a persisted gate log back into the rings it came from (CORE.19 C4.3).
   * The autonomy ring is a state-transition log, so the mode it ends at is
   * restored with it — the one piece of gate state the log implies, so the log
   * and the gate cannot disagree after a restart.
   */
  restoreEventLogs(entries: ReadonlyArray<GateLogEntry>): number {
    const { perception, action, reward, budget } = this.gates;
    let mode: AutonomyMode | undefined;
    let restored = 0;
    for (const { gate, event } of entries) {
      if (gate === 'autonomy') {
        const change = event as AutonomyModeChangedEvent;
        action.restoreAutonomyEvent(change);
        mode = change.payload.newMode;
      } else if (gate === 'perception') perception.restoreEvent(event);
      else if (gate === 'action') action.restoreEvent(event);
      else if (gate === 'reward') reward.restoreEvent(event);
      else budget.restoreEvent(event);
      restored++;
    }
    if (mode) action.setAutonomyMode(mode);
    return restored;
  }

  clearAllEventLogs(): void {
    for (const gate of Object.values(this.gates)) gate.clearEventLog();
  }
}

/** The only way to obtain gates (TODO19 F2, TODO33 §5.P2.7). There is no process-global registry: a singleton with a `reset()` that existed solely for test isolation let a NAR with an isolated registry share the global's budget and autonomy mode with any separately-built `Focus`. Every consumer is handed one. */
export const createGateRegistry = (
  measurement?: import('@senars/kernel/measurement').MeasurementPort
): GateRegistry => new GateRegistry(measurement);
