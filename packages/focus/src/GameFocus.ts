import { join } from 'node:path';
import { PriorityBag } from '@senars/bag';
import { envBool } from '@senars/config';
import { type Game, type GameOutcome, type Perception, perceptionKey } from '@senars/game/Game';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { ConfidenceRouter } from '@senars/lm/system-one/policy';
import type {
  EmbeddingCache,
  EmbeddingPointer,
  JudgmentManifold,
} from '@senars/lm/system-one/types';
import {
  type IProposer,
  type NALDerivation,
  type NegotiationDecision,
  Negotiator,
} from '@senars/reflex/Negotiator';
import type { ActionProposal, LearningEvent, Reflex } from '@senars/reflex/Reflex';
import type { DerivationRecord, ReasoningBudget } from '@senars/schemas';
import { pressureToNumber, recordBagPressure, recordHandover } from '@senars/governance/telemetry';
import type { TermTruth } from '@senars/terms/truth';
import { asBeliefTruth } from '@senars/terms/truth';
import type { NarEventBus } from '@senars/types/events';
import { type Clock, systemClock } from '@senars/util/clock';
import { BoundedRing, maxBy } from '@senars/util/collections';
import { FOCUS_DEFAULTS } from '@senars/util/constants';
import { ensureDirSync } from '@senars/util/fs';
import { makeId } from '@senars/util/id';
import { BaseLedgerEntrySchema, createLedger, type Ledger } from '@senars/util/ledger';
import { clamp, clampSigned, safeRatio, sumBy } from '@senars/util/numeric';
import { z } from 'zod';
import { actionRuleBelief, type SeededBelief, seedBelief } from './belief-seeding';
import { induceEpisodeSchemas, type PromotedSchema } from './episode-schemas';
import { Focus, type FocusOptions } from './Focus';
import { outcomeTasks, proposalTasks } from './task';

const GameTraceEntrySchema = BaseLedgerEntrySchema.extend({
  cycle: z.number(),
  legalActions: z.array(z.number()),
  reflexProposal: z.unknown().nullable(),
  nalDerivations: z.array(z.unknown()),
  negotiatedAction: z.unknown(),
  reward: z.number(),
  terminal: z.boolean(),
  focusWeightDelta: z.number(),
});

type GameTraceLedgerEntry = z.infer<typeof GameTraceEntrySchema>;

export interface GameFocusOptions {
  focusId: string;
  game: Game;
  focusOptions?: Partial<FocusOptions>;
  /** E2: review-band escalation to the game's heuristic baseline (search handover). */
  handover?: {
    router: ConfidenceRouter;
    reviewAction?: 'escalate-baseline' | 'abstain' | 'act';
    minBaselineConfidence?: number;
    baseline: (game: Game, legalActions: string[]) => string | null;
  };
  /** E7 cognitive mode: per-tick thought-stream panel entries + veto justification records. */
  cognitive?: boolean;
  /** G2: promote per-action reward patterns into advisory focus beliefs at episode end. */
  schemaInduction?: boolean;
  /** TODO19 F2: per-instance gate registry (defaults to the process-global singleton). */
  gateRegistry: GateRegistry;
  /** Phase C (REFACTOR.todo3): extra negotiation proposers (e.g. MettaProposer) + bus for contradiction events. */
  proposers?: IProposer[];
  eventBus?: NarEventBus;
}

/** E7: per-tick cognition snapshot for the thought-stream panel. */
export interface TickPanelEntry {
  cycle: number;
  proposalActions: string[];
  nalDerivations: NALDerivation[];
  decision: NegotiationDecision;
  handover: boolean;
  reward: number;
  terminal: boolean;
  focusWeight: number;
}

/** G1: per-tick state threaded through the named step stages. */
interface TickState {
  focusReport: any;
  reflexProposals: Array<{ reflex: Reflex; proposals: ActionProposal[] }>;
  proposals: ActionProposal[];
  proposalActions: string[];
  nalDerivations: NALDerivation[];
  bestReflexProposal: ActionProposal | null;
  decision: NegotiationDecision;
  legalActions: Array<string | number>;
  /** String-normalized legal actions: numeric actions (bandit/gridworld) must
   *  not reach reflexes typed for strings (and 0 must not be falsy). */
  legalActionStrings: string[];
  /** Observation snapshotted once per tick — the world is static until `actStage`.
   *  Stages read it rather than re-observing: `observe()` rebuilds the board. */
  observation: Perception;
  prevWeight: number;
  deliveringReflexes: Set<Reflex>;
  gameOutcome: GameOutcome | null;
  /** Review-band yield (block/abstain): panel recorded, tick ends early. */
  yielded: boolean;
  /** Kernel-gate or firewall denial: panel + perception advance suppressed. */
  suppressPanel: boolean;
  /** True once any reflex proposed this tick (gates panel recording). */
  proposed: boolean;
  perceptionPair: { previousPerception: Perception; nextPerception: Perception } | null;
}

/** Components needed to prefetch semantic reflex judgments at the attend stage (C1). */
export interface ReflexPrefetchContext {
  manifold: JudgmentManifold;
  embeddingCache: EmbeddingCache;
  budget: ReasoningBudget;
}

/** AIKR bound for the unbounded-by-tick focus logs (audit tails stay inspectable). */
const FOCUS_LOG_CAPACITY = 2000;

/** The GameFocus surface the System One / LM reflex binders need — one place to change. */
export type ReflexBindable = Pick<GameFocus, 'bindReflex'> &
  Partial<Pick<GameFocus, 'setReflexPrefetchContext'>>;

/** String form of a legal action for reflex proposals: object actions name themselves by `type`. */
const legalActionString = (action: unknown): string =>
  typeof action === 'object' &&
  action !== null &&
  typeof (action as { type?: unknown }).type === 'string'
    ? (action as { type: string }).type
    : String(action);

export class GameFocus {
  readonly focus: Focus;
  readonly game: Game;
  private readonly negotiator: Negotiator;
  private readonly handover: GameFocusOptions['handover'];
  private readonly cognitive: boolean;
  private readonly schemaInduction: boolean;
  private readonly clock: Clock;
  private readonly panelLog = new BoundedRing<TickPanelEntry>(FOCUS_LOG_CAPACITY);
  private readonly vetoJustifications = new BoundedRing<DerivationRecord>(FOCUS_LOG_CAPACITY);
  private episodeHistory: Array<{ action: string; reward: number }> = [];
  private promotedSchemas: PromotedSchema[] = [];
  private handoverCount = 0;
  private lastTickHandover = false;
  private cycle = 0;
  private previousPerception: Perception | null = null;

  // Veto tracking (2C)
  private vetoCount = 0;
  private vetoDetails: Array<{
    cycle: number;
    action: string;
    vetoReason: string;
    derivation: { action: string; truth: TermTruth; source: string };
  }> = [];
  private episodeVetoCounts: number[] = [];
  private currentEpisodeVetos = 0;

  private readonly gates: GateRegistry;

  constructor(options: GameFocusOptions) {
    this.gates = options.gateRegistry;
    this.game = options.game;
    this.handover = options.handover;
    this.cognitive = options.cognitive ?? false;
    this.schemaInduction = options.schemaInduction ?? false;
    this.clock = options.focusOptions?.clock ?? systemClock;

    this.focus = new Focus({
      id: options.focusId,
      taskCapacity: options.focusOptions?.taskCapacity ?? FOCUS_DEFAULTS.taskCapacity,
      conceptCapacity: options.focusOptions?.conceptCapacity ?? FOCUS_DEFAULTS.conceptCapacity,
      weight: options.focusOptions?.weight ?? 1.0,
      gateRegistry: this.gates,
      clock: this.clock,
    });

    this.negotiator = new Negotiator({
      nalVetoThreshold: 0.8,
      reflexThreshold: -1,
      ...(options.proposers ? { proposers: options.proposers } : {}),
      ...(options.eventBus ? { eventBus: options.eventBus } : {}),
    });

    this.focus.bindGame(this.game);

    // Sandboxed game worlds: grant the focus's own scope sandbox-execute autonomy
    // and allow its legal actions through the kernel ActionGate. The global
    // autonomy mode and shared allowlist are untouched (A3 scoped gates).
    this.syncScope();

    // Initialize game trace ledger if enabled
    if (this.gameTraceEnabled) {
      try {
        const logDir = 'logs';
        ensureDirSync(logDir);
        (this as any).#gameTraceLedger = createLedger<GameTraceLedgerEntry>(
          logDir,
          GameTraceEntrySchema
        );
      } catch {
        this.gameTraceEnabled = false;
      }
    }

    this.initGameTrace();
  }

  private logGameTrace(entry: {
    cycle: number;
    legalActions: number[];
    reflexProposal: ActionProposal | null;
    nalDerivations: NALDerivation[];
    negotiatedAction: NegotiationDecision;
    reward: number;
    terminal: boolean;
    focusWeightDelta: number;
  }): void {
    if (!this.gameTraceEnabled) return;
    const ledger = (this as any).#gameTraceLedger as Ledger<GameTraceLedgerEntry> | null;
    if (ledger) {
      ledger.append({ ...entry, at: this.clock() } as GameTraceLedgerEntry);
    }
  }

  /** Refresh this focus's scoped autonomy + allowlist from the current legal actions. */
  private syncScope(): void {
    const actionGate = this.gates.getActionGate();
    actionGate.removeScope(this.focus.id);
    actionGate.setScopeAutonomy(this.focus.id, 'sandbox-execute');
    for (const a of this.game.legalActions(this.game.state()))
      actionGate.addScopedOperation(this.focus.id, legalActionString(a));
  }

  /** Drop this focus's scoped gate entries (lifecycle hygiene, A4). */
  releaseScope(): void {
    this.gates.getActionGate().removeScope(this.focus.id);
    this.gates.getBudgetGate().releaseScope(this.focus.id);
  }

  bindReflex(reflex: Reflex): void {
    this.focus.bindReflex(reflex);
  }

  /** E7: seed a rule belief `(action ==> consequence)` into the focus's task bag. */
  seedRule(action: string, consequence: string, truth: TermTruth, priority?: number): void {
    seedBelief(this.focus, actionRuleBelief(action, consequence, truth, priority));
  }

  /** E7: seed a raw Narsese belief (Self-Concept-Vocabulary pattern). */
  seedBelief(belief: SeededBelief): void {
    seedBelief(this.focus, belief);
  }

  /** E7: per-tick cognition snapshots (cognitive mode only). */
  getPanelLog(): readonly TickPanelEntry[] {
    return this.panelLog.toArray();
  }

  /** E7: recorder-verifiable justification record for every NAL veto. */
  getVetoJustifications(): readonly DerivationRecord[] {
    return this.vetoJustifications.toArray();
  }

  private recordPanel(entry: TickPanelEntry): void {
    if (this.cognitive) this.panelLog.push(entry);
  }

  /** E7: build a DerivationRecord for a veto from the matched NAL derivation. */
  private buildVetoJustification(
    cycle: number,
    action: string,
    derivation: NALDerivation
  ): DerivationRecord {
    const premise = derivation.premise ?? action;
    const premiseTruth = asBeliefTruth(derivation.truth);
    const stepId = makeId();
    const derived = {
      frequency: premiseTruth.frequency * premiseTruth.frequency,
      confidence: premiseTruth.confidence * premiseTruth.confidence,
    };
    return {
      derivationId: makeId(),
      taskId: makeId(),
      goalTerm: `veto(${action})`,
      steps: [
        {
          stepId,
          ruleId: 'deduction',
          ruleCategory: 'logic',
          premises: [premise, premise],
          conclusion: `veto(${action})`,
          truth: derived,
          premiseTruths: [premiseTruth, premiseTruth],
          evidenceLineage: [],
          independence: 'independent',
        },
      ],
      finalTruth: derived,
      totalCycles: 0,
      maxDepthReached: 0,
      timestamp: Date.now() + cycle,
      engine: 'nar',
    };
  }

  private reflexPrefetchContext: ReflexPrefetchContext | null = null;
  private prefetchCalls = 0;

  /** Wire manifold components so semantic reflexes prefetch at the attend stage (C1). */
  setReflexPrefetchContext(context: ReflexPrefetchContext | null): void {
    this.reflexPrefetchContext = context;
  }

  getPrefetchCallCount(): number {
    return this.prefetchCalls;
  }

  private async prefetchForReflexes(t: TickState): Promise<void> {
    if (!this.reflexPrefetchContext) return;
    const { manifold, embeddingCache, budget } = this.reflexPrefetchContext;
    const { observation, legalActionStrings: legalActions } = t;
    // One embedding for the whole stage, and only if some reflex asks for one:
    // `observation` is fixed across the loop, so serializing it per reflex wrote
    // the same text under a freshly-allocated string and read back the same
    // pointer every time.
    let embedded: Promise<EmbeddingPointer> | undefined;
    const embed = (): Promise<EmbeddingPointer> =>
      (embedded ??= embeddingCache.write(perceptionKey(observation)));
    for (const reflex of this.focus.reflexes) {
      const p = reflex as { prefetch?: unknown };
      if (typeof p.prefetch === 'function') {
        await (
          p.prefetch as (
            stateId: string,
            context: unknown,
            legalActions: string[],
            manifold: JudgmentManifold,
            budget: ReasoningBudget,
            observation?: Perception
          ) => Promise<void>
        )(observation.stateId, await embed(), legalActions, manifold, budget, observation);
        this.prefetchCalls++;
      }
    }
  }

  private gameTraceEnabled = envBool('SENARS_GAME_TRACE');
  readonly #gameTraceLedger: Ledger<GameTraceLedgerEntry> | null = null;

  private initGameTrace(): void {
    if (!this.gameTraceEnabled) return;
    // Ledger is initialized in constructor
  }

  async step(budget: number): Promise<{
    focusReport: any;
    gameOutcome: GameOutcome | null;
  }> {
    this.cycle++;
    const gate = this.beginTick();
    if (!gate.granted)
      return { focusReport: { terminated: gate.terminationReason }, gameOutcome: null };

    const t = await this.perceiveStage(budget);
    if (!this.proposeStage(t)) return this.endTick(t);

    this.negotiateStage(t);
    if (!t.yielded) this.actStage(t);
    this.learnStage(t);
    return this.endTick(t);
  }

  /** Shared per-tick state threaded through the stage methods (G1). */
  private tickState(): TickState {
    return {
      focusReport: null,
      reflexProposals: [],
      proposals: [],
      proposalActions: [],
      nalDerivations: [],
      bestReflexProposal: null,
      decision: {
        action: null,
        actionExecuted: null,
        vetoedBy: null,
        confidence: 0,
        source: 'none',
        arbitration: 'nal-veto',
      },
      legalActions: [],
      legalActionStrings: [],
      observation: { stateId: '', features: {} } as Perception,
      prevWeight: 0,
      deliveringReflexes: new Set(),
      gameOutcome: null,
      yielded: false,
      suppressPanel: false,
      proposed: false,
      perceptionPair: null,
    };
  }

  /** BUDGET: renew the per-focus scope and check the `nal-step` budget. */
  private beginTick(): { granted: true } | { granted: false; terminationReason: unknown } {
    // Game loops budget per step (the `step(budget)` contract), not per focus
    // lifetime — renew the scope so long-running training isn't starved.
    this.gates.getBudgetGate().createScope(this.focus.id);
    const budgetCheck = this.gates
      .getBudgetGate()
      .check({ operation: 'nal-step', estimatedCost: 1, scopeId: this.focus.id });
    return budgetCheck.granted
      ? { granted: true }
      : { granted: false, terminationReason: budgetCheck.terminationReason };
  }

  /** PERCEPTION: the Focus step admits game observations as tasks, then ATTEND prefetch (C1). */
  private async perceiveStage(budget: number): Promise<TickState> {
    const t = this.tickState();
    t.observation = this.game.observe();
    t.legalActions = this.game.legalActions(this.game.state()) as Array<string | number>;
    t.legalActionStrings = t.legalActions.map(legalActionString);
    t.focusReport = await this.focus.step(budget);
    await this.attendStage(t);
    return t;
  }

  /** ATTEND: prefetch semantic reflex judgments before the synchronous propose contract (C1). */
  private async attendStage(t: TickState): Promise<void> {
    await this.prefetchForReflexes(t);
  }

  /** PROPOSAL: collect from every bound reflex and merge best-of (A2). Returns false when no reflex proposed. */
  private proposeStage(t: TickState): boolean {
    t.reflexProposals = this.focus.reflexes
      .map((reflex) => ({
        reflex,
        proposals: reflex.propose(t.observation, t.legalActionStrings),
      }))
      .filter((entry) => entry.proposals.length > 0);
    if (t.reflexProposals.length === 0) return false;
    t.proposed = true;

    // Merge per action as max(value × confidence) with per-reflex provenance;
    // over a single reflex the merge is the identity (behavior unchanged).
    const merged = new Map<string, ActionProposal>();
    for (const { proposals } of t.reflexProposals) {
      for (const p of proposals) {
        const incumbent = merged.get(p.action);
        if (!incumbent || p.value * p.confidence > incumbent.value * incumbent.confidence)
          merged.set(p.action, p);
      }
    }
    t.proposals = [...merged.values()];
    t.proposalActions = t.proposals.map((p) => p.action);

    // Convert proposals to goals and add to focus tasks
    const goals = proposalTasks(t.proposals, this.clock);
    for (const goal of goals) {
      this.focus.tasks.add(goal);
    }
    t.focusReport.projected.actions += goals.length;
    return true;
  }

  /** NEGOTIATION: NAL derivations, resolution, and the E2 handover (may yield the tick). */
  private negotiateStage(t: TickState): void {
    for (const proposal of t.proposals) {
      t.nalDerivations.push(...this.focus.getNALDerivations(proposal.action));
    }
    t.bestReflexProposal = maxBy(t.proposals, (p) => p.value * p.confidence) ?? null;
    const decision = this.negotiator.resolve(t.proposals, t.nalDerivations);
    recordBagPressure('focus.tasks', pressureToNumber(this.focus.tasks.pressure()));
    recordBagPressure('focus.memory', pressureToNumber(this.focus.memory.pressure()));

    // HANDOVER (E2): review-band decisions escalate to the heuristic baseline
    // (PlayJev handover pattern); block band yields the tick (AIKR), never a
    // forced bad move.
    this.lastTickHandover = false;
    t.decision = decision;
    if (this.handover && t.decision.actionExecuted) {
      const band = this.handover.router.route({ top: { p: t.decision.confidence } });
      const reviewAction = this.handover.reviewAction ?? 'escalate-baseline';
      if (band === 'block' || (band === 'review' && reviewAction === 'abstain')) {
        this.recordPanel(this.panelEntry(t, false, 0, false));
        t.yielded = true;
        return;
      }
      if (band === 'review') {
        const baseline = this.handover.baseline(this.game, t.legalActionStrings);
        if (baseline && t.legalActionStrings.includes(baseline)) {
          t.decision = {
            ...t.decision,
            action: baseline,
            actionExecuted: baseline,
            vetoedBy: null,
          };
          this.handoverCount++;
          this.lastTickHandover = true;
          recordHandover();
        }
      }
    }

    // Weight snapshot and the delivering set for learning fan-out.
    t.prevWeight = this.focus.weight;
    t.deliveringReflexes =
      t.decision.action != null
        ? new Set(t.reflexProposals.map((entry) => entry.reflex))
        : new Set<Reflex>();
  }

  /** AUTHORIZE/ACT/VALIDATE: kernel gate → world mutation → reward firewall. */
  private actStage(t: TickState): void {
    if (t.decision.actionExecuted) {
      const auth = this.gates.getActionGate().authorize({
        proposalId: makeId(),
        operation: `game:${this.focus.id}:${t.decision.actionExecuted}`,
        args: {},
      });
      if (!auth.authorized) {
        const learningEvent = this.negotiator.createLearningEvent(
          this.focus,
          { ...t.decision, actionExecuted: null, vetoedBy: auth.vetoReason ?? 'kernel-gate' },
          {
            reward: 0,
            terminal: false,
            // The gate refused before `game.step`, so the world is the one the
            // tick opened with — reading it back from the game rebuilt the grid
            // to produce the value `t.observation` already holds, and the
            // re-read assigned `previousPerception` its own unchanged value.
            perception: t.observation,
            previousPerception: this.previousPerception,
          }
        );
        for (const reflex of t.deliveringReflexes) reflex.learn(learningEvent);
        t.suppressPanel = true;
        return;
      }
      const previousPerception = this.game.observe();
      const action = this.parseAction(t.decision.actionExecuted);
      // Fallback-after-veto (nal arm): the trap was still vetoed — book it.
      if (t.decision.vetoedBy) this.trackVeto(t);
      t.gameOutcome = this.game.step(action);
      const nextPerception = this.game.observe();
      this.syncScope();
      t.perceptionPair = { previousPerception, nextPerception };

      // REWARD: epistemic firewall — reward may only tune policy, never truth
      const firewall = this.gates.getRewardGate().process({
        eventId: makeId(),
        rewardSignal: clampSigned(t.gameOutcome.reward),
        rewardType: 'extrinsic',
        targetType: 'policy-weights',
        targetId: this.focus.id,
        domain: 'external-reflex',
      });
      if (!firewall.accepted) t.suppressPanel = true;
    } else if (t.decision.action) {
      this.trackVeto(t);
    }
  }

  /** LEARN: fan learning events to every proposing reflex; trace + panel close the tick. */
  private learnStage(t: TickState): void {
    if (t.suppressPanel || !t.proposed) return;
    if (t.decision.actionExecuted && t.gameOutcome && t.perceptionPair) {
      // REWARD: Convert outcome to beliefs
      const rewardBeliefs = outcomeTasks(t.gameOutcome, this.clock);
      for (const belief of rewardBeliefs) {
        this.focus.tasks.add(belief);
      }
      t.focusReport.projected.rewards += rewardBeliefs.length;

      // LEARNING: every reflex that proposed the executed action learns (A2 fan-out)
      const learningEvent = this.negotiator.createLearningEvent(this.focus, t.decision, {
        reward: t.gameOutcome.reward,
        terminal: t.gameOutcome.terminal,
        perception: t.perceptionPair.nextPerception,
        previousPerception: t.perceptionPair.previousPerception,
      });
      for (const reflex of t.deliveringReflexes) reflex.learn(learningEvent);
      this.episodeHistory.push({ action: t.decision.action!, reward: t.gameOutcome.reward });

      this.logGameTrace({
        cycle: this.cycle,
        legalActions: t.legalActions as number[],
        reflexProposal: t.bestReflexProposal,
        nalDerivations: t.nalDerivations,
        negotiatedAction: t.decision,
        reward: t.gameOutcome.reward,
        terminal: t.gameOutcome.terminal,
        focusWeightDelta: this.focus.weight - t.prevWeight,
      });
    } else if (t.decision.action) {
      const learningEvent = this.negotiator.createLearningEvent(this.focus, t.decision, {
        reward: 0,
        terminal: false,
        perception: t.perceptionPair?.nextPerception ?? t.observation,
        previousPerception: this.previousPerception,
      });
      for (const reflex of t.deliveringReflexes) reflex.learn(learningEvent);

      this.logGameTrace({
        cycle: this.cycle,
        legalActions: t.legalActions as number[],
        reflexProposal: t.bestReflexProposal,
        nalDerivations: t.nalDerivations,
        negotiatedAction: t.decision,
        reward: 0,
        terminal: false,
        focusWeightDelta: this.focus.weight - t.prevWeight,
      });
    }
  }

  /** G2: promote the episode's worst/best action patterns into advisory beliefs. */
  private consolidateEpisode(): void {
    if (!this.schemaInduction) {
      this.episodeHistory = [];
      return;
    }
    const schemas = induceEpisodeSchemas(this.episodeHistory);
    for (const schema of schemas) {
      if (this.promotedSchemas.some((p) => p.action === schema.action && p.kind === schema.kind))
        continue;
      this.promotedSchemas.push(schema);
      this.seedBelief(
        actionRuleBelief(
          schema.action,
          schema.kind === 'bad' ? 'bad_outcome' : 'good_outcome',
          schema.kind === 'bad' ? { f: 0.1, c: 0.9 } : { f: 0.9, c: 0.9 }
        )
      );
    }
    this.episodeHistory = [];
  }

  /** G2: schemas promoted so far (advisory beliefs the Negotiator weighs next episode). */
  getPromotedSchemas(): readonly PromotedSchema[] {
    return this.promotedSchemas;
  }

  /** Veto bookkeeping (2C) — counters, details, and the E7 justification record. */
  private trackVeto(t: TickState): void {
    this.vetoCount++;
    this.currentEpisodeVetos++;
    const vetoDerivation =
      t.nalDerivations.find(
        (d) => d.action === t.decision.action && d.truth.f < 0.3 && d.truth.c >= 0.8
      ) ?? t.nalDerivations[0];
    this.vetoDetails.push({
      cycle: this.cycle,
      action: t.decision.action!,
      vetoReason: t.decision.vetoedBy ?? 'unknown',
      derivation: vetoDerivation
        ? {
            action: vetoDerivation.action,
            truth: vetoDerivation.truth,
            source: vetoDerivation.source,
          }
        : { action: '', truth: { f: 0, c: 0 }, source: 'none' },
    });
    if (vetoDerivation)
      this.vetoJustifications.push(
        this.buildVetoJustification(this.cycle, t.decision.action!, vetoDerivation)
      );
  }

  private panelEntry(
    t: TickState,
    handover: boolean,
    reward: number,
    terminal: boolean
  ): TickPanelEntry {
    return {
      cycle: this.cycle,
      proposalActions: t.proposalActions,
      nalDerivations: t.nalDerivations,
      decision: t.decision,
      handover,
      reward,
      terminal,
      focusWeight: this.focus.weight,
    };
  }

  /** PANEL/consolidate: thought-stream entry + perception advance for completed ticks. */
  private endTick(t: TickState): { focusReport: any; gameOutcome: GameOutcome | null } {
    if (t.proposed && !t.suppressPanel) {
      this.recordPanel(
        this.panelEntry(
          t,
          this.lastTickHandover,
          t.gameOutcome?.reward ?? 0,
          t.gameOutcome?.terminal ?? false
        )
      );
      this.previousPerception = t.perceptionPair?.nextPerception ?? t.observation;
    }
    return { focusReport: { ...t.focusReport, cycle: this.cycle }, gameOutcome: t.gameOutcome };
  }

  getFocus(): Focus {
    return this.focus;
  }

  getGame(): Game {
    return this.game;
  }

  getCycle(): number {
    return this.cycle;
  }

  /** E2 handover telemetry. */
  getHandoverCount(): number {
    return this.handoverCount;
  }

  didLastTickHandover(): boolean {
    return this.lastTickHandover;
  }

  /** Call at the end of each episode to track veto rate (2C). */
  markEpisodeEnd(): void {
    this.episodeVetoCounts.push(this.currentEpisodeVetos);
    this.currentEpisodeVetos = 0;
    this.consolidateEpisode();
    // Decay epsilon on reflexes
    for (const reflex of this.focus.reflexes) {
      if (typeof (reflex as any).onEpisodeEnd === 'function') {
        (reflex as any).onEpisodeEnd();
      }
    }
  }

  /** Get veto statistics (2C). */
  getVetoStats(): {
    totalVetos: number;
    episodeVetoCounts: number[];
    vetoRate: number;
    vetoDetails: Array<{
      cycle: number;
      action: string;
      vetoReason: string;
      derivation: { action: string; truth: TermTruth; source: string };
    }>;
  } {
    const totalEpisodes = this.episodeVetoCounts.length + (this.currentEpisodeVetos > 0 ? 1 : 0);
    const totalVetosInEpisodes =
      sumBy(this.episodeVetoCounts, (count) => count) + this.currentEpisodeVetos;
    return {
      totalVetos: this.vetoCount,
      episodeVetoCounts: [...this.episodeVetoCounts, this.currentEpisodeVetos].filter((v) => v > 0),
      vetoRate: safeRatio(totalVetosInEpisodes, totalEpisodes),
      vetoDetails: [...this.vetoDetails],
    };
  }

  /** Reset veto tracking for a new run. */
  resetVetoTracking(): void {
    this.vetoCount = 0;
    this.vetoDetails = [];
    this.episodeVetoCounts = [];
    this.currentEpisodeVetos = 0;
    this.vetoJustifications.clear();
  }

  private parseAction(actionStr: string): any {
    // Try to parse as number for GridWorld
    const num = parseInt(actionStr, 10);
    if (!isNaN(num)) return num;
    // Return as-is for string actions
    return actionStr;
  }
}

export function createGameFocus(options: GameFocusOptions): GameFocus {
  return new GameFocus(options);
}
