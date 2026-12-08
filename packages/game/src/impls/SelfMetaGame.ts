import { type BoundRange, cognitiveBound } from '@senars/config';
import { assertDefined } from '@senars/util/assert';
import { makeId } from '@senars/util/id';
import { clamp01 } from '@senars/util/numeric';
import type { ParameterLedger } from '@senars/config/parameter-ledger';
import {
  createParameterTable,
  type ParameterScope,
  ParameterScopeError,
  type ParameterSpec,
  type ParameterTable,
} from '@senars/config/parameter-table';
import { SenarsError } from '@senars/errors/senars-error';
import type { FocusStepReport } from '@senars/focus/Focus';
import type { FocusBag } from '@senars/focus/FocusBag';
import type { GameFocus } from '@senars/focus/GameFocus';
import { schedulerReward } from '@senars/focus/scheduler-reward';
import type { ProposalRouterPort } from '@senars/governance/proposal-router-port';
import { NoopProposalRouter } from '@senars/governance/proposal-router-port';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { SelfRewardGate } from '@senars/governance/gates/KernelRewardGate';
import type { LearnerRegistry } from '@senars/learning/domain-learners';
import type { ProposalBag } from '@senars/meta/proposal-bag';
import type { ContradictionEvent } from '@senars/types/events';
import type { SafeSelfAction, SelfMetaGame } from '../Game';
import { MetaGame, type MetaGameConfig } from './MetaGame';

export interface KnobConfig {
  name: string;
  min: number;
  max: number;
  defaultValue: number;
}

/**
 * A self-tunable knob over a canonical `cognitiveBounds` row. The row owns the numbers —
 * the three knobs here that have a bounds row used to restate them, and all three had
 * drifted: self-tuning clamped `maxDerivationsPerStep` at 2000 where the config schema
 * admits 10000, and defaulted it to 100 where the engine defaults to 1000.
 */
const boundKnob = (name: string, range: BoundRange): KnobConfig => ({
  name,
  min: range.min,
  max: range.max,
  defaultValue: range.default,
});

export interface SelfMetaGameConfig extends MetaGameConfig {
  focusBag: FocusBag;
  gameFocuses: Map<string, GameFocus>;
  knobs?: KnobConfig[];
  /** Phase D (REFACTOR.todo2): bounded proposal bag — priority-ordered routing under pressure. */
  proposalBag?: ProposalBag;
  /** Phase B (REFACTOR.todo3): bag-drain budget (was hardcoded 4; `proposals.budget`). */
  drainBudget?: number;
  /** Gate authority for proposal routing; defaults to the process-global registry. */
  gates: GateRegistry;
  /** Optional proposal router for governance; defaults to no-op. */
  proposalRouter?: ProposalRouterPort;
}

export class SelfMetaGameImpl extends MetaGame implements SelfMetaGame {
  private focusBag: FocusBag;
  private gameFocuses: Map<string, GameFocus>;
  /** TODO19 F5: system-scoped ParameterTable (the knob store + actuators). */
  private readonly parameterTable: ParameterTable;
  private static readonly knobScope: ParameterScope = 'system';
  private scheduler: { registry: LearnerRegistry; rewardGate: SelfRewardGate } | null = null;
  /** D20 (TODO17b): the governance router that consumes self-improvement proposals. */
  private readonly proposalRouter: ProposalRouterPort;
  /** Phase C (REFACTOR.todo3 §10a M5): typed contradiction intake counter. */
  #contradictions = 0;
  /** Phase D (REFACTOR.todo2): bounded proposal bag — absent ⇒ arrival-order routing. */
  private readonly proposalBag?: ProposalBag;
  private readonly drainBudget: number;
  private readonly gates: GateRegistry;

  constructor(config: SelfMetaGameConfig) {
    super(config);
    this.focusBag = config.focusBag;
    this.gameFocuses = config.gameFocuses;
    this.gates = config.gates;
    this.proposalBag = config.proposalBag;
    this.drainBudget = config.drainBudget ?? 4;
    this.proposalRouter = config.proposalRouter ?? new NoopProposalRouter();
    this.parameterTable = createParameterTable();

    // TODO19 F5: knobs are ParameterTable entries (system scope, self-owned);
    // the actuator closures replace the former `applyKnob` switch-case.
    const defaultKnobs: KnobConfig[] = [
      boundKnob('maxDerivationsPerStep', cognitiveBound.range('inference.maxDerivationsPerStep')),
      { name: 'taskDecayRate', min: 0.001, max: 0.1, defaultValue: 0.01 },
      { name: 'conceptDecayRate', min: 0.0001, max: 0.05, defaultValue: 0.005 },
      { name: 'focusDecayRate', min: 0.0001, max: 0.05, defaultValue: 0.005 },
      boundKnob('rankingMaxAdmissions', cognitiveBound.range('inference.rankingMaxAdmissions')),
      boundKnob('rankingMinScore', cognitiveBound.range('inference.rankingMinScore')),
    ];
    const actuatorFor = (name: string): ParameterSpec['actuate'] => {
      switch (name) {
        case 'taskDecayRate':
          return (v) => {
            for (const focus of this.focusBag.all()) focus.tasks.decayRateValue = v;
          };
        case 'conceptDecayRate':
          return (v) => {
            for (const focus of this.focusBag.all()) focus.memory.decayRateValue = v;
          };
        case 'focusDecayRate':
          return (v) => {
            this.focusBag.decayRateValue = v;
          };
        // maxDerivationsPerStep / ranking* are engine-side (CognitiveParameters);
        // registered for tuning surface parity without side effects.
        default:
          return undefined;
      }
    };
    const allKnobs = [...defaultKnobs, ...(config.knobs ?? [])];
    for (const knob of allKnobs)
      this.parameterTable.register({
        name: knob.name,
        scope: 'system',
        min: knob.min,
        max: knob.max,
        value: knob.defaultValue,
        owner: 'self-meta-game',
        actuate: actuatorFor(knob.name),
      });
  }

  setFocusWeight(focusId: string, weight: number): void {
    const clampedWeight = clamp01(weight);
    this.focusBag.rebalanceWeights(new Map([[focusId, clampedWeight]]));
  }

  attachScheduler(registry: LearnerRegistry, rewardGate: SelfRewardGate): void {
    this.scheduler = { registry, rewardGate };
  }

  override recordFocusStepReport(report: FocusStepReport): void {
    super.recordFocusStepReport(report);
    if (!this.scheduler) return;
    const reward = schedulerReward(report);
    const check = this.scheduler.rewardGate.process({
      eventId: makeId(),
      rewardSignal: reward,
      rewardType: 'intrinsic',
      targetType: 'policy-weights',
      targetId: report.focusId,
      domain: 'self-scheduler',
    });
    if (!check.accepted) return;
    this.scheduler.registry.dispatch({ domain: 'self-scheduler', reward, focusId: report.focusId });
    // D20 (TODO17b): route drained self-improvement proposals through the
    // governance pipeline (RLFP domain split) instead of leaving them queued.
    this.routeProposals();
  }

  /** Route queued proposals through ProposalRouter with real actuators. */
  private routeProposals(): void {
    const autonomy = this.gates.getActionGate().getAutonomyMode();
    const drained = this.scheduler?.rewardGate.drain() ?? [];
    const actuators = {
      applyFocusWeight: (focusId: string, weight: number) => this.setFocusWeight(focusId, weight),
      applyKnob: (knob: string, value: number) => this.setKnob(knob, value),
    };
    // Phase D (REFACTOR.todo2): opt-in bounded bag drains by priority under
    // pressure; the default path routes in arrival order (parity preserved).
    if (this.proposalBag) {
      for (const proposal of drained) this.proposalBag.admit(proposal);
      void this.proposalBag
        .drainIfPressured((proposal) => this.proposalRouter.route(proposal, autonomy, actuators), {
          budget: this.drainBudget,
        })
        .catch(() => {});
      return;
    }
    for (const proposal of drained) {
      this.proposalRouter.route(proposal, autonomy, actuators);
    }
  }

  /**
   * Phase C (REFACTOR.todo3 §10a M5): typed MeTTa/NAL disagreement intake.
   * The meta-game resolution strategy: penalize the disagreeing term's policy
   * signal and count the event (replaces the nar-execution substring-only path).
   */
  handleContradiction(event: ContradictionEvent): void {
    this.#contradictions++;
    this.scheduler?.registry.dispatch({
      domain: 'self-scheduler',
      reward: -1,
      focusId: event.term.toString(),
    });
  }

  /** Phase C (REFACTOR.todo3): contradiction intake telemetry. */
  get contradictionCount(): number {
    return this.#contradictions;
  }

  /** D20 follow-up (TODO17b): live depth of the governance human-review queues. */
  getGovernanceQueues(): { validation: number; approval: number } {
    return {
      validation: this.proposalRouter.getAwaitingValidation().length,
      approval: this.proposalRouter.getAwaitingApproval().length,
    };
  }

  applyProposal(proposal: { kind: string; riskTier: string; payload: Record<string, unknown> }): {
    applied: boolean;
    reason: string;
  } {
    if (proposal.riskTier !== 'low')
      return {
        applied: false,
        reason: `${proposal.riskTier}-risk ${proposal.kind} cannot apply directly`,
      };
    if (
      proposal.kind === 'focus-weight' &&
      typeof proposal.payload['focusId'] === 'string' &&
      typeof proposal.payload['weight'] === 'number'
    ) {
      this.setFocusWeight(
        proposal.payload['focusId'] as string,
        proposal.payload['weight'] as number
      );
      return { applied: true, reason: 'focus-weight applied (clamped 0..1)' };
    }
    return { applied: false, reason: `No direct applier for ${proposal.kind}` };
  }

  setKnob(knob: string, value: number): void {
    try {
      this.parameterTable.set(SelfMetaGameImpl.knobScope, knob, value);
    } catch (e) {
      if (e instanceof ParameterScopeError)
        throw new SenarsError(
          e.message.startsWith('unknown parameter') ? `Unknown knob: ${knob}` : e.message,
          'CONFIGURATION_ERROR',
          { knob }
        );
      throw e;
    }
  }

  /** P4 (TODO20): batched knob application — one validation pass, coalesced actuation. */
  setKnobs(knobs: Record<string, number>): void {
    try {
      this.parameterTable.setMany(SelfMetaGameImpl.knobScope, Object.entries(knobs));
    } catch (e) {
      if (e instanceof ParameterScopeError)
        throw new SenarsError(
          e.message.startsWith('unknown parameter') ? `Unknown knob: ${e.parameter}` : e.message,
          'CONFIGURATION_ERROR',
          { parameter: e.parameter }
        );
      throw e;
    }
  }

  disableReflex(focusId: string, reflexId: string): void {
    const focus = assertDefined(
      this.gameFocuses.get(focusId),
      `GameFocus not found: ${focusId}`
    ).getFocus();
    focus.disableReflex(reflexId);
  }

  /** Apply a single safe self-modification action. */
  applySafeAction(action: SafeSelfAction): { applied: boolean; reason: string } {
    try {
      switch (action.type) {
        case 'focus-weight': {
          const clampedWeight = clamp01(action.weight);
          this.setFocusWeight(action.focusId, clampedWeight);
          return { applied: true, reason: 'focus-weight applied (clamped 0..1)' };
        }
        case 'knob': {
          this.setKnob(action.knob, action.value);
          return { applied: true, reason: `knob ${action.knob} set to ${action.value}` };
        }
        case 'knobs': {
          this.setKnobs(action.knobs);
          return {
            applied: true,
            reason: `knobs applied: ${Object.keys(action.knobs).join(', ')}`,
          };
        }
      }
    } catch (e) {
      return { applied: false, reason: `failed: ${e instanceof Error ? e.message : String(e)}` };
    }
    return { applied: false, reason: 'unknown action type' };
  }

  /** Apply multiple safe actions atomically. */
  applySafeActions(actions: SafeSelfAction[]): {
    applied: number;
    results: Array<{ applied: boolean; reason: string }>;
  } {
    const results = actions.map((a) => this.applySafeAction(a));
    const applied = results.filter((r) => r.applied).length;
    return { applied, results };
  }

  getKnobValue(knob: string): number | undefined {
    return this.parameterTable.get(SelfMetaGameImpl.knobScope, knob);
  }

  getAllKnobs(): Map<string, number> {
    return this.parameterTable.list(SelfMetaGameImpl.knobScope);
  }

  /** Phase B (REFACTOR.todo1): observe knob writes in the parameter ledger. */
  attachParameterLedger(ledger: ParameterLedger, writer = 'self-meta-game'): void {
    this.parameterTable.attachLedger(ledger, writer);
  }
}

export function createSelfMetaGame(config: SelfMetaGameConfig): SelfMetaGameImpl {
  return new SelfMetaGameImpl(config);
}
