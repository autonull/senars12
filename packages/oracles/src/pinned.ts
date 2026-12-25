/**
 * Pinned Oracle — the pin, replay, budget, and stats protocol shared by every oracle.
 *
 * Subclasses implement `execute`, `isAvailable`, and (when they charge a resource)
 * `budgetFallback`. `call` lives here once instead of in every oracle.
 */

import { type BudgetResource, type BudgetSlice, consume } from '@senars/budget/budget';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleRegistry } from './oracle';
import type {
  Oracle,
  OracleConfig,
  OracleInput,
  OracleMeta,
  OracleOutput,
  OracleStats,
} from './oracle-types';
import type { OraclePinStore } from './pins';

/** Attach a pin store (when present) and register every oracle. */
export function registerPinnedOracles<T extends PinnedOracle<any, any>>(
  registry: OracleRegistry,
  oracles: T[],
  pinStore?: OraclePinStore
): T[] {
  for (const oracle of oracles) {
    if (pinStore) oracle.setPinStore(pinStore);
    registry.register(oracle);
  }
  return oracles;
}

/** Oracle template over the pin/replay/budget/stats protocol. */
export abstract class PinnedOracle<I extends OracleInput, R> implements Oracle<I, R> {
  public readonly operation: OracleConfig['operation'];
  public readonly provider: string;
  public readonly version?: string;
  public readonly budgetResource?: BudgetResource;

  protected defaultBudgetSlice?: BudgetSlice;

  constructor(config: OracleConfig) {
    this.operation = config.operation;
    this.provider = config.provider;
    this.version = config.version;
    this.budgetResource = config.budgetResource;
    this.defaultBudgetSlice = config.budgetSlice;
  }
  protected readonly stats: OracleStats = {
    totalCalls: 0,
    successfulCalls: 0,
    failedCalls: 0,
    pinnedCalls: 0,
    totalDurationMs: 0,
  };

  private pinStore: OraclePinStore | null = null;
  private isReplay = false;

  /** Set the pin store for deterministic replay. */
  setPinStore(store: OraclePinStore): void {
    this.pinStore = store;
  }

  /** Enable/disable replay mode. */
  setReplayMode(replay: boolean): void {
    this.isReplay = replay;
  }

  getStats(): OracleStats {
    return { ...this.stats };
  }

  async call(input: I, budgetSlice?: BudgetSlice): Promise<OracleOutput<R>> {
    const callId = crypto.randomUUID();
    const startTs = Date.now();
    this.stats.totalCalls++;

    const budgetError = this.chargeBudget(budgetSlice);
    if (budgetError) {
      this.stats.failedCalls++;
      return {
        value: this.budgetFallback(budgetError),
        meta: {
          callId,
          ts: startTs,
          durationMs: 0,
          provider: this.provider,
          version: this.version,
          pinned: false,
          error: budgetError,
        },
      };
    }

    try {
      const pinned = await this.readPin(input);
      if (pinned !== null) {
        this.stats.pinnedCalls++;
        this.stats.successfulCalls++;
        return {
          value: pinned,
          meta: {
            callId,
            ts: startTs,
            durationMs: 0,
            provider: this.provider,
            version: this.version,
            pinned: true,
          },
        };
      }

      const value = await this.execute(input);
      this.stats.successfulCalls++;
      await this.writePin(input, value);

      return {
        value,
        meta: {
          callId,
          ts: startTs,
          durationMs: Date.now() - startTs,
          provider: this.provider,
          version: this.version,
          pinned: false,
          ...this.metaExtras(value),
        },
      };
    } catch (e) {
      this.stats.failedCalls++;
      throw e;
    } finally {
      this.stats.totalDurationMs += Date.now() - startTs;
    }
  }

  protected abstract execute(input: I): Promise<R>;
  abstract isAvailable(): Promise<boolean>;

  /** Value returned when the budget slice refuses the call. */
  protected budgetFallback(error: string): R {
    throw new SenarsError(error, 'BUDGET_EXCEEDED');
  }

  /** Extra meta fields for a resolved value (e.g. token usage). */
  protected metaExtras(_value: R): Partial<OracleMeta> {
    return {};
  }

  private chargeBudget(budgetSlice?: BudgetSlice): string | undefined {
    const slice = budgetSlice ?? this.defaultBudgetSlice;
    if (!slice || !this.budgetResource) return undefined;
    return consume(slice, this.budgetResource, 1)
      ? undefined
      : `Budget exhausted for ${this.budgetResource}`;
  }

  private async readPin(input: I): Promise<R | null> {
    if (!this.isReplay || !this.pinStore) return null;
    return (await this.pinStore.getPin(
      this.operation,
      input.args,
      this.provider,
      this.version,
      input.context
    )) as R | null;
  }

  private async writePin(input: I, value: R): Promise<void> {
    if (this.isReplay || !this.pinStore) return;
    await this.pinStore.pin(
      this.operation,
      this.pinStore.hashInput(input.args),
      this.provider,
      this.version,
      input.context,
      value
    );
  }
}
