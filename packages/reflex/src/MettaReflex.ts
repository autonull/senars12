import type { Focus } from '@senars/focus/Focus';
import type { Perception } from '@senars/game/Game';
import type { MettaInput, MettaOptions, MettaOracle, MettaResult } from '@senars/oracles/engines/metta';
import type { ActionProposal, LearningEvent, Reflex } from './Reflex';
import { getOrInsert } from '@senars/util/collections';
import { clamp01 } from '@senars/util/numeric';

export interface MettaReflexOptions {
  mettaOracle: MettaOracle;
  defaultOptions?: MettaOptions;
  id?: string;
}

/**
 * MettaReflex — uses MeTTa pattern matching/rewriting as a reflex proposer.
 * Queries the MeTTa space for applicable rules given the current state.
 * Conforms to the Reflex<string, string> interface.
 *
 * Uses async oracle calls internally but provides synchronous propose()
 * by caching results and updating them in the background.
 */
export class MettaReflex implements Reflex<string, string> {
  readonly id: string;
  private readonly oracle: MettaOracle;
  private readonly defaultOptions: MettaOptions;

  private cachedProposals: Map<string, ActionProposal[]> = new Map();
  private pendingQueries: Map<string, Promise<ActionProposal[]>> = new Map();

  constructor(options: MettaReflexOptions) {
    this.id = options.id ?? 'metta-reflex';
    this.oracle = options.mettaOracle;
    this.defaultOptions = options.defaultOptions ?? { maxSteps: 100, timeoutMs: 5000 };
  }

  propose(state: string, legalActions: string[]): ActionProposal[] {
    const cacheKey = this.getCacheKey(state, legalActions);

    // Return cached proposals if available
    const cached = getOrInsert(this.cachedProposals, cacheKey, () => {
      // Trigger async update if not already pending
      if (!this.pendingQueries.has(cacheKey)) {
        this.pendingQueries.set(cacheKey, this.refreshProposals(state, legalActions, cacheKey));
      }

      // Return empty array on first call (will be populated on next tick)
      return [];
    });
    return cached;
  }

  private async refreshProposals(
    state: string,
    legalActions: string[],
    cacheKey: string
  ): Promise<ActionProposal[]> {
    try {
      const proposals = await this.queryMetta(state, legalActions);
      this.cachedProposals.set(cacheKey, proposals);
      return proposals;
    } catch (error) {
      console.warn('MettaReflex refresh failed:', error);
      return [];
    } finally {
      this.pendingQueries.delete(cacheKey);
    }
  }

  private getCacheKey(state: string, legalActions: string[]): string {
    return `${state}:${legalActions.sort().join(',')}`;
  }

  private async queryMetta(state: string, legalActions: string[]): Promise<ActionProposal[]> {
    const mettaQuery = this.stateToMettaQuery(state, legalActions);

    const input: MettaInput = {
      operation: 'engine.metta',
      args: [mettaQuery, this.defaultOptions],
    };

    const output = await this.oracle.call(input);
    const result = output.value;

    if (!result.success || !result.results) {
      return [];
    }

    return this.mettaResultsToProposals(result.results, legalActions);
  }

  learn(event: LearningEvent): void {
    // MeTTa learning happens through the oracle's space updates
    // This reflex doesn't maintain its own learning state
    // Could be extended to add facts to MeTTa space based on rewards
  }

  private stateToMettaQuery(state: string, legalActions: string[]): string {
    // Convert state and legal actions to a MeTTa pattern matching query
    const actions = legalActions.map((a) => `(action ${a})`).join(' ');
    return `(! (match-space default (state ${state}) ${actions} $result))`;
  }

  private mettaResultsToProposals(
    results: MettaResult['results'],
    legalActions: string[]
  ): ActionProposal[] {
    const proposals: ActionProposal[] = [];
    const actionSet = new Set(legalActions);

    for (const result of results) {
      // Type guard for expression atoms
      if (result.kind !== 'expression') continue;
      if (result.operator?.kind !== 'symbol') continue;
      if (result.operator.value !== 'propose') continue;

      const args = result.args;
      if (!args || args.length < 2) continue;

      // Explicit type assertion since TypeScript doesn't narrow array element types
      const actionAtom = args[0] as
        | { kind: 'symbol'; value: string }
        | { kind: 'number'; value: number }
        | { kind: 'expression'; operator: any; args: any[] }
        | { kind: 'variable'; name: string }
        | { kind: 'grounded'; type: string; value: string };
      const confidenceAtom = args[1] as
        | { kind: 'symbol'; value: string }
        | { kind: 'number'; value: number }
        | { kind: 'expression'; operator: any; args: any[] }
        | { kind: 'variable'; name: string }
        | { kind: 'grounded'; type: string; value: string };

      // Type guards for symbol and number atoms
      if (actionAtom.kind !== 'symbol') continue;
      if (confidenceAtom.kind !== 'number') continue;

      const action = actionAtom.value;
      const confidence = confidenceAtom.value ?? 0.5;

      if (actionSet.has(action) && typeof confidence === 'number') {
        proposals.push({
          action,
          value: confidence,
          confidence: clamp01(confidence),
          source: this.id,
        });
      }
    }

    return proposals;
  }
}

/**
 * MettaGame — a Game implementation that uses MeTTa space as memory.
 * The MeTTa space stores patterns, rules, and facts that can be queried
 * for decision making.
 */
export interface MettaGameOptions {
  mettaOracle: MettaOracle;
  initialSpace?: string;
}

export class MettaGame {
  private readonly oracle: MettaOracle;
  private readonly space: string;

  constructor(options: MettaGameOptions) {
    this.oracle = options.mettaOracle;
    this.space = options.initialSpace ?? 'default';
  }

  async observe(perception: Perception): Promise<void> {
    // Store perception features as MeTTa facts
    const features = perception.features;
    if (features) {
      for (const [key, value] of Object.entries(features)) {
        await this.addFact(`(observed ${key} ${value})`);
      }
    }
  }

  async decide(perception: Perception): Promise<string | null> {
    // Query MeTTa for the best action
    const stateId = perception.stateId ?? 'unknown';
    const query = `(! (match-space ${this.space} (situation ${stateId}) $action $confidence))`;

    try {
      const input: MettaInput = {
        operation: 'engine.metta',
        args: [query, { maxSteps: 50, timeoutMs: 3000, space: this.space }],
      };

      const output = await this.oracle.call(input);
      const result = output.value;

      if (result.success && result.results.length > 0) {
        const topResult = result.results[0]!;
        // Type guard for expression atoms
        if (topResult.kind === 'expression') {
          if (topResult.args.length >= 1) {
            const actionAtom = topResult.args[0]!;
            if (actionAtom.kind === 'symbol') {
              return actionAtom.value;
            }
          }
        }
      }
    } catch (error) {
      console.warn('MettaGame decide failed:', error);
    }

    return null;
  }

  async addFact(fact: string): Promise<boolean> {
    try {
      const input: MettaInput = {
        operation: 'engine.metta',
        args: [`(= ${fact})`, { space: this.space, maxSteps: 10 }],
      };

      const output = await this.oracle.call(input);
      return output.value.success;
    } catch {
      return false;
    }
  }

  async addRule(pattern: string, action: string, confidence: number = 0.8): Promise<boolean> {
    const rule = `(=> ${pattern} (propose ${action} ${confidence}))`;
    return this.addFact(rule);
  }

  async learnFromOutcome(action: string, reward: number): Promise<void> {
    // Update rule confidence based on reward
    const updateQuery = `(update-confidence ${action} ${reward})`;
    await this.addFact(updateQuery);
  }

  getSpace(): string {
    return this.space;
  }
}
