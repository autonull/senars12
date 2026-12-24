import { z } from 'zod';
import { BaseLedgerEntrySchema } from '@senars/util/ledger';
import type { Game, GameOutcome, Perception } from '@senars/game/Game';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { ConfidenceRouter } from '@senars/lm/system-one/policy';
import type { EmbeddingCache, JudgmentManifold } from '@senars/lm/system-one/types';
import type {
  IProposer,
  NALDerivation,
  NegotiationDecision,
} from '@senars/reflex/Negotiator';
import type { ActionProposal, Reflex } from '@senars/reflex/Reflex';
import type { ReasoningBudget } from '@senars/schemas';
import type { NarEventBus } from '@senars/types/events';
import type { FocusOptions } from './Focus';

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

export type GameTraceLedgerEntry = z.infer<typeof GameTraceEntrySchema>;
export { GameTraceEntrySchema };

export interface GameTraceInput {
  cycle: number;
  legalActions: number[];
  reflexProposal: ActionProposal | null;
  nalDerivations: NALDerivation[];
  negotiatedAction: NegotiationDecision;
  reward: number;
  terminal: boolean;
  focusWeightDelta: number;
}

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
export interface TickState {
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
export const FOCUS_LOG_CAPACITY = 2000;

/** String form of a legal action for reflex proposals: object actions name themselves by `type`. */
export const legalActionString = (action: unknown): string =>
  typeof action === 'object' &&
  action !== null &&
  typeof (action as { type?: unknown }).type === 'string'
    ? (action as { type: string }).type
    : String(action);
