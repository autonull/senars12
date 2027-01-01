import type { Game, GameOutcome } from '@senars/game/Game';
import { Negotiator } from '@senars/reflex/Negotiator';
import type { Reflex } from '@senars/reflex/Reflex';
import type { DerivationRecord } from '@senars/schemas';
import type { TermTruth } from '@senars/terms/truth';
import { systemClock } from '@senars/util/clock';
import { FOCUS_DEFAULTS } from '@senars/util/constants';
import { actionRuleBelief, type SeededBelief, seedBelief } from './belief-seeding';
import type { PromotedSchema } from './episode-schemas';
import { Focus } from './Focus';
import { syncFocusScope, type GameFocusContext } from './game-focus-context';
import { EpisodeTracker } from './game-focus-episode';
import { PanelLog } from './game-focus-panel';
import { ReflexPrefetcher } from './game-focus-prefetch';
import { stepGameFocus } from './game-focus-stages';
import { GameTraceLog } from './game-focus-trace';
import type {
  GameFocusOptions,
  ReflexPrefetchContext,
  TickPanelEntry,
} from './game-focus-types';
import { VetoTracker } from './game-focus-veto';

export type {
  GameFocusOptions,
  ReflexPrefetchContext,
  TickPanelEntry,
} from './game-focus-types';

/** The GameFocus surface the System One / LM reflex binders need — one place to change. */
export type ReflexBindable = Pick<GameFocus, 'bindReflex'> &
  Partial<Pick<GameFocus, 'setReflexPrefetchContext'>>;

export class GameFocus {
  readonly focus: Focus;
  readonly game: Game;
  private readonly ctx: GameFocusContext;

  constructor(options: GameFocusOptions) {
    const gates = options.gateRegistry;
    const game = options.game;
    const clock = options.focusOptions?.clock ?? systemClock;
    const trace = new GameTraceLog(clock);

    const focus = new Focus({
      id: options.focusId,
      taskCapacity: options.focusOptions?.taskCapacity ?? FOCUS_DEFAULTS.taskCapacity,
      conceptCapacity: options.focusOptions?.conceptCapacity ?? FOCUS_DEFAULTS.conceptCapacity,
      weight: options.focusOptions?.weight ?? 1.0,
      gateRegistry: gates,
      clock,
      rng: options.focusOptions?.rng,
    });

    const negotiator = new Negotiator({
      nalVetoThreshold: 0.8,
      reflexThreshold: -1,
      ...(options.proposers ? { proposers: options.proposers } : {}),
      ...(options.eventBus ? { eventBus: options.eventBus } : {}),
    });

    focus.bindGame(game);

    // Sandboxed game worlds: grant the focus's own scope sandbox-execute autonomy
    // and allow its legal actions through the kernel ActionGate. The global
    // autonomy mode and shared allowlist are untouched (A3 scoped gates).
    const ctx: GameFocusContext = {
      focus,
      game,
      gates,
      negotiator,
      handover: options.handover,
      cognitive: options.cognitive ?? false,
      schemaInduction: options.schemaInduction ?? false,
      clock,
      trace,
      veto: new VetoTracker(),
      panel: new PanelLog(),
      episode: new EpisodeTracker(),
      prefetch: new ReflexPrefetcher(),
      cycle: 0,
      previousPerception: null,
      handoverCount: 0,
      lastTickHandover: false,
    };
    syncFocusScope(ctx);
    trace.init();

    this.ctx = ctx;
    this.focus = focus;
    this.game = game;
  }

  /** Drop this focus's scoped gate entries (lifecycle hygiene, A4). */
  releaseScope(): void {
    this.ctx.gates.getActionGate().removeScope(this.focus.id);
    this.ctx.gates.getBudgetGate().releaseScope(this.focus.id);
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
    return this.ctx.panel.toArray();
  }

  /** E7: recorder-verifiable justification record for every NAL veto. */
  getVetoJustifications(): readonly DerivationRecord[] {
    return this.ctx.veto.getJustifications();
  }

  /** Wire manifold components so semantic reflexes prefetch at the attend stage (C1). */
  setReflexPrefetchContext(context: ReflexPrefetchContext | null): void {
    this.ctx.prefetch.setContext(context);
  }

  getPrefetchCallCount(): number {
    return this.ctx.prefetch.getCallCount();
  }

  async step(budget: number): Promise<{
    focusReport: any;
    gameOutcome: GameOutcome | null;
  }> {
    return stepGameFocus(this.ctx, budget);
  }

  getFocus(): Focus {
    return this.focus;
  }

  getGame(): Game {
    return this.game;
  }

  getCycle(): number {
    return this.ctx.cycle;
  }

  /** E2 handover telemetry. */
  getHandoverCount(): number {
    return this.ctx.handoverCount;
  }

  didLastTickHandover(): boolean {
    return this.ctx.lastTickHandover;
  }

  /** Call at the end of each episode to track veto rate (2C). */
  markEpisodeEnd(): void {
    this.ctx.veto.markEpisodeEnd();
    this.ctx.episode.consolidate(this.focus, this.ctx.schemaInduction);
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
    return this.ctx.veto.getStats();
  }

  /** Reset veto tracking for a new run. */
  resetVetoTracking(): void {
    this.ctx.veto.reset();
  }

  /** G2: schemas promoted so far (advisory beliefs the Negotiator weighs next episode). */
  getPromotedSchemas(): readonly PromotedSchema[] {
    return this.ctx.episode.getPromoted();
  }
}

export function createGameFocus(options: GameFocusOptions): GameFocus {
  return new GameFocus(options);
}
