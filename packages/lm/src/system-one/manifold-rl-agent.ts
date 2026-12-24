import type { ReasoningBudget } from '@senars/schemas';
import { QTable, ucb } from '@senars/util/bandit';
import { maxBy } from '@senars/util/collections';
import { flooredRatio } from '@senars/util/numeric';
import { ambientRng, nextInt } from '@senars/util/random';
import { type Game, type GameOutcome, perceptionKey } from '@senars/game/Game';
import type { Decider } from './decide';
import type { JudgmentDataset } from './distill';
import { recordReflexOutcome } from './reflex-label-source';
import type {
  EmbeddingCache,
  EmbeddingPointer,
  EvaluateProposition,
  JudgmentManifold,
} from './types';

/** Fixed width of the per-action decision feature vector (TODO27 manifold reward head). */
export const DECISION_FEATURE_DIM = 8;

/** Per-action feature row emitted at decide() time: [value, valueAbstained, valueFitted, feasibility, feasibilityFitted, risk, riskFitted, valueMargin]. */
export interface DecisionFeatureRow {
  action: string;
  features: number[];
}

/** Taken-action row joined with its realized reward at step() time. */
export interface LabeledDecisionRow extends DecisionFeatureRow {
  reward: number;
  stateId: string;
}

/** Structural scorer over DECISION_FEATURE_DIM features (satisfied by TrainedLinearHead). */
export interface RewardHeadScorer {
  score(embedding: Float32Array, action: string): number;
}

/** Pure extractor: raw judgment triple → feature vector. Missing/abstained judgments contribute 0 score. */
export function decisionFeatures(
  triple: {
    value?: EvaluateProposition;
    feasibility?: EvaluateProposition;
    risk?: EvaluateProposition;
  },
  meanValue: number
): number[] {
  const raw = (p?: EvaluateProposition): { score: number; abstained: boolean; fitted: boolean } =>
    p && !p.abstained && p.kind === 'evaluate'
      ? { score: p.score, abstained: false, fitted: p.calibration?.fitted === true }
      : { score: 0, abstained: true, fitted: false };
  const v = raw(triple.value);
  const f = raw(triple.feasibility);
  const r = raw(triple.risk);
  return [
    v.score,
    v.abstained ? 1 : 0,
    v.fitted ? 1 : 0,
    f.score,
    f.fitted ? 1 : 0,
    r.score,
    r.fitted ? 1 : 0,
    v.score - meanValue,
  ];
}

export interface ManifoldRLAgentOptions {
  cache: EmbeddingCache;
  manifold: JudgmentManifold;
  budget: ReasoningBudget;
  dataset?: JudgmentDataset;
  policy?: 'eps-greedy' | 'ucb';
  epsilon?: number;
  ucbC?: number;
  /** Mask infeasible actions — engages only when the head is fitted (Z2). */
  feasibilityMask?: boolean;
  /** Deny actions whose risk exceeds this floor — engages only when fitted (Z2). */
  riskFloor?: number;
  labelOutcomes?: boolean;
  /** Exploration RNG — injectable for deterministic tests (defaults to `ambientRng`). */
  rng?: () => number;
  /** TODO23 Phase 6: unified decision facade — final selection re-judged via
   *  `choose()` (contrastive penalties + vetoes on top of head eligibility).
   *  Optional; default path is unchanged. */
  decider?: Decider;
  /** Contrastive verification floor for decider-backed selection (0 = no vetoing). */
  verificationFloor?: number;
  /** Emit per-action feature rows at decide() time (default off; no behavior change). */
  onDecisionFeatures?: (rows: DecisionFeatureRow[]) => void;
  /** Emit the taken action's feature row joined with its reward at step() time (default off). */
  onLabeledDecision?: (row: LabeledDecisionRow) => void;
  /** Learned combiner over decision features; when present, replaces raw value in selection scoring. */
  rewardHead?: RewardHeadScorer;
}

export interface ManifoldRLDecision<A = number> {
  action: A;
  outcome: GameOutcome;
  values: Map<string, number>;
  feasible: Map<string, boolean>;
  risks: Map<string, number>;
  policySource: 'manifold' | 'exploration' | 'fallback';
}

/**
 * Pure-System-One RL agent (C3): drives a `Game` using ONLY the EmbeddingCache,
 * JudgmentManifold and JudgmentDataset — no NAR, no RuleProcessor, no kernel
 * gates. The Judgment Manifold is proven to be a general decision API.
 */
export class ManifoldRLAgent {
  readonly #cache: EmbeddingCache;
  readonly #manifold: JudgmentManifold;
  readonly #budget: ReasoningBudget;
  readonly #dataset?: JudgmentDataset;
  readonly #policy: 'eps-greedy' | 'ucb';
  readonly #epsilon: number;
  readonly #ucbC: number;
  readonly #feasibilityMask: boolean;
  readonly #riskFloor: number;
  readonly #labelOutcomes: boolean;
  readonly #rng: () => number;
  readonly #decider?: Decider;
  readonly #verificationFloor: number;
  readonly #onDecisionFeatures?: (rows: DecisionFeatureRow[]) => void;
  readonly #onLabeledDecision?: (row: LabeledDecisionRow) => void;
  readonly #rewardHead?: RewardHeadScorer;
  /** Exposure, not utility: the manifold's value heads are the estimate, this
   *  is only what UCB needs its denominator from. */
  readonly #visits = new QTable();

  constructor(options: ManifoldRLAgentOptions) {
    this.#cache = options.cache;
    this.#manifold = options.manifold;
    this.#budget = options.budget;
    this.#dataset = options.dataset;
    this.#policy = options.policy ?? 'eps-greedy';
    this.#epsilon = options.epsilon ?? 0.1;
    this.#ucbC = options.ucbC ?? 0.5;
    this.#feasibilityMask = options.feasibilityMask ?? true;
    this.#riskFloor = options.riskFloor ?? 0.8;
    this.#labelOutcomes = options.labelOutcomes ?? true;
    this.#rng = options.rng ?? ambientRng;
    this.#decider = options.decider;
    this.#verificationFloor = options.verificationFloor ?? 0;
    this.#onDecisionFeatures = options.onDecisionFeatures;
    this.#onLabeledDecision = options.onLabeledDecision;
    this.#rewardHead = options.rewardHead;
  }

  /** One joint judgeBatch: reflex_value (per action) + feasibility (mask) + risk (floor). */
  async decide<S, A extends number | string>(
    game: Game<S, A>
  ): Promise<{
    action: A;
    values: Map<string, number>;
    feasible: Map<string, boolean>;
    risks: Map<string, number>;
    pointer: EmbeddingPointer;
    stateId: string;
    featureRows: DecisionFeatureRow[];
  }> {
    const observation = game.observe();
    const stateId = observation.stateId;
    const stateDigest = perceptionKey(observation);
    const pointer = await this.#cache.write(stateDigest);

    const legalActions = game.legalActions(game.state());
    const queries = legalActions.flatMap((action) => [
      {
        kind: 'evaluate' as const,
        instruction: `Evaluate value of action ${String(action)}`,
        rubric: 'reflex_value' as const,
        axis: 'teleological' as const,
      },
      {
        kind: 'evaluate' as const,
        instruction: `Assess feasibility of action ${String(action)}`,
        rubric: 'feasibility' as const,
        axis: 'teleological' as const,
      },
      {
        kind: 'evaluate' as const,
        instruction: `Assess risk of action ${String(action)}`,
        rubric: 'risk' as const,
        axis: 'teleological' as const,
      },
    ]);

    const propositions = await this.#manifold.judgeBatch(pointer, queries, this.#budget);

    const values = new Map<string, number>();
    const feasible = new Map<string, boolean>();
    const risks = new Map<string, number>();
    const triples: Array<{
      value?: EvaluateProposition;
      feasibility?: EvaluateProposition;
      risk?: EvaluateProposition;
    }> = [];
    let valuesFitted = false;
    legalActions.forEach((action: A, i: number) => {
      const key = String(action);
      const value = propositions[i * 3] as EvaluateProposition | undefined;
      const feasibility = propositions[i * 3 + 1] as EvaluateProposition | undefined;
      const risk = propositions[i * 3 + 2] as EvaluateProposition | undefined;
      triples.push({ value, feasibility, risk });
      if (value && !value.abstained && value.kind === 'evaluate') {
        values.set(key, value.score);
        valuesFitted = valuesFitted || value.calibration?.fitted === true;
      }
      // Z2: mask/floor engage only when the head reports calibrated weights
      if (
        this.#feasibilityMask &&
        feasibility &&
        !feasibility.abstained &&
        feasibility.kind === 'evaluate' &&
        feasibility.calibration?.fitted === true
      ) {
        feasible.set(key, feasibility.score >= 0.5);
      }
      if (
        this.#riskFloor > 0 &&
        risk &&
        !risk.abstained &&
        risk.kind === 'evaluate' &&
        risk.calibration?.fitted === true
      ) {
        risks.set(key, risk.score);
      }
    });

    const rawValue = (p?: EvaluateProposition): number =>
      p && !p.abstained && p.kind === 'evaluate' ? p.score : 0;
    const meanValue =
      flooredRatio(
      triples.reduce((sum, t) => sum + rawValue(t.value), 0),
      triples.length
    );
    const featureRows: DecisionFeatureRow[] = legalActions.map((action, i) => ({
      action: String(action),
      features: decisionFeatures(triples[i]!, meanValue),
    }));
    this.#onDecisionFeatures?.(featureRows);

    // Phase 6: when a Decider is supplied, the eligible set is finalized through
    // the unified choose() API (contrastive penalties + verification vetoes);
    // an abstain falls back to the incumbent head-driven selection.
    if (this.#decider && valuesFitted) {
      const viaChoose = await this.#selectViaChoose(
        stateDigest,
        this.#eligible(legalActions, feasible, risks)
      );
      if (viaChoose !== undefined) {
        return { action: viaChoose, values, feasible, risks, pointer, stateId, featureRows };
      }
    }
    const action = this.#select(
      legalActions,
      values,
      feasible,
      risks,
      stateId,
      valuesFitted,
      featureRows
    );
    return { action, values, feasible, risks, pointer, stateId, featureRows };
  }

  async #selectViaChoose<A extends number | string>(
    stateDigest: string,
    candidates: readonly A[]
  ): Promise<A | undefined> {
    if (candidates.length === 0) return undefined;
    const result = await this.#decider!.choose({
      context: stateDigest,
      candidates: candidates.map(String),
      budget: this.#budget,
      verificationFloor: this.#verificationFloor,
    });
    if (result.selected === undefined) return undefined;
    return candidates.find((a) => String(a) === result.selected);
  }

  /** Z2 eligibility: infeasible or over-risk actions are dropped; empty ⇒ all legal. */
  #eligible<A extends number | string>(
    legalActions: readonly A[],
    feasible: Map<string, boolean>,
    risks: Map<string, number>
  ): A[] {
    const eligible = legalActions.filter((a) => {
      const key = String(a);
      if (feasible.get(key) === false) return false;
      const risk = risks.get(key);
      return risk === undefined || risk <= this.#riskFloor;
    });
    return eligible.length > 0 ? [...eligible] : [...legalActions];
  }

  #select<A extends number | string>(
    legalActions: readonly A[],
    values: Map<string, number>,
    feasible: Map<string, boolean>,
    risks: Map<string, number>,
    stateId: string,
    valuesFitted: boolean,
    featureRows: DecisionFeatureRow[]
  ): A {
    // Z2: unfitted value heads are not load-bearing — uniform exploration
    if (!valuesFitted) {
      return legalActions[nextInt(this.#rng, legalActions.length)]!;
    }
    const candidates = this.#eligible(legalActions, feasible, risks);

    if (this.#rng() < this.#epsilon) {
      return candidates[nextInt(this.#rng, candidates.length)]!;
    }

    const ucbScore = ucb(this.#ucbC);
    const { totalVisits } = this.#visits;
    const scoreOf = (a: A): number => {
      const key = String(a);
      let base = values.get(key) ?? 0;
      if (this.#rewardHead) {
        const row = featureRows.find((r) => r.action === key);
        if (row) {
          const scored = this.#rewardHead.score(new Float32Array(row.features), key);
          if (Number.isFinite(scored)) base = scored;
        }
      }
      if (this.#policy !== 'ucb') return base;
      const { count } = this.#visits.read(stateId, key);
      return ucbScore({ value: base, count }, totalVisits);
    };

    return maxBy(candidates, scoreOf)!;
  }

  /** Step the game with a manifold decision; records outcome labels (C4). */
  async step<S, A extends number | string>(game: Game<S, A>): Promise<ManifoldRLDecision<A>> {
    const { action, values, feasible, risks, pointer, stateId, featureRows } = await this.decide(
      game
    );
    const outcome = game.step(action);

    this.#visits.visit(stateId, String(action));

    if (this.#onLabeledDecision) {
      const taken = featureRows.find((r) => r.action === String(action));
      if (taken) {
        this.#onLabeledDecision({ ...taken, features: [...taken.features], reward: outcome.reward, stateId });
      }
    }

    if (this.#dataset && this.#labelOutcomes) {
      recordReflexOutcome(this.#dataset, {
        stateDigest: stateId,
        action: String(action),
        reward: outcome.reward,
        source: 'manifold-rl-agent',
        embedding: this.#cache.read(pointer),
      });
    }
    return { action, outcome, values, feasible, risks, policySource: 'manifold' };
  }

  /** Run one episode; returns cumulative reward. */
  async runEpisode<S, A extends number | string>(
    game: Game<S, A> & { reset?: () => void },
    maxSteps = 100
  ): Promise<number> {
    game.reset?.();
    let totalReward = 0;
    for (let i = 0; i < maxSteps; i++) {
      const decision = await this.step(game);
      totalReward += decision.outcome.reward;
      if (decision.outcome.terminal) break;
    }
    return totalReward;
  }
}
