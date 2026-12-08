/**
 * TODO19 F5: the unified parameter table with ownership. Collapses the three
 * parallel tables (SelfMetaGame's knob switch-case, CognitiveParameters
 * bounds/PARAMETER_SPACE, and per-game config) into one abstraction: every
 * parameter is `{ scope, min, max, value, owner }` and actuates through an
 * owner-supplied closure. Game-local tables are scopes of the same thing;
 * system knobs are unreachable outside the SelfMetaGame (scope enforcement,
 * C3/Phase-B benches).
 */

import { SenarsError } from '@senars/errors';
import { joinKey, splitKey } from '@senars/util/collections';
import { clamp } from '@senars/util/numeric';

import { RevisionHistory } from '@senars/kernel/revision-history';
import type { ParameterLedger, ParameterRecord } from './parameter-ledger';

export type ParameterScope = 'system' | `game:${string}`;

export interface ParameterSpec {
  name: string;
  scope: ParameterScope;
  min: number;
  max: number;
  value: number;
  /** The subsystem that owns/actuates this parameter (e.g. 'self-meta-game'). */
  owner: string;
  /** Applied on every accepted `set`; clamping happens before the call. */
  actuate?: (value: number) => void;
}

export class ParameterScopeError extends SenarsError {
  constructor(
    message: string,
    readonly scope: ParameterScope,
    readonly parameter: string,
    options?: ErrorOptions
  ) {
    super(message, 'VALIDATION_ERROR', { scope, parameter }, options);
    this.name = 'ParameterScopeError';
  }
}

/** Retained knob revisions (mirrors the rule-table cap; revert is a lookup, not a reconstruction). */
export const PARAMETER_HISTORY_MAX = 50;

/** One committed knob state: every registered parameter's value at `revision`. */
export interface ParameterSnapshot {
  readonly revision: number;
  readonly values: ReadonlyMap<string, number>;
}

export class ParameterTable {
  private readonly entries = new Map<string, ParameterSpec>();
  private readonly key = (scope: ParameterScope, name: string) => joinKey(scope, name);
  private ledger?: ParameterLedger;
  private ledgerWriter = 'parameter-table';
  private history?: RevisionHistory<ParameterSnapshot>;
  private revisionCounter = 0;

  /** Phase B (REFACTOR.todo1): observe accepted writes into the shared ledger. */
  attachLedger(ledger: ParameterLedger, writer = 'parameter-table'): void {
    this.ledger = ledger;
    this.ledgerWriter = writer;
  }

  #recordChange(
    spec: ParameterSpec,
    name: string,
    oldValue: number,
    newValue: number,
    trigger: ParameterRecord['trigger'] = 'setMany'
  ): void {
    if (!this.ledger || oldValue === newValue) return;
    const record: ParameterRecord = {
      writer: this.ledgerWriter,
      scope: spec.scope,
      parameter: name,
      oldValue,
      newValue,
      at: Date.now(),
      trigger,
    };
    this.ledger.record(record);
  }

  /** Current values of every registered parameter, keyed by scope-joined key. */
  private snapshotValues(): Map<string, number> {
    return new Map(Array.from(this.entries, ([key, spec]) => [key, spec.value]));
  }

  /** Seed revision 0 (registration-time values) on the first changing commit. */
  private seedHistory(): void {
    this.history ??= new RevisionHistory(
      { revision: 0, values: this.snapshotValues() },
      PARAMETER_HISTORY_MAX
    );
  }

  /** The latest committed revision (0 = seeded registration values, before any change). */
  get revision(): number {
    return this.revisionCounter;
  }

  /**
   * Roll every parameter back to a retained revision (S2d step 4 contract):
   * values are restored and actuated as one commit under a NEW revision —
   * history is append-only, so the target snapshot itself stays findable.
   * Parameters registered after the target revision are left untouched.
   */
  revert(revision: number): number {
    const target = this.history?.find(revision);
    if (!target) {
      throw new SenarsError(`no retained knob revision r${revision}`, 'OPERATION_ERROR', {
        revision,
      });
    }
    for (const [key, value] of target.values) {
      const spec = this.entries.get(key);
      if (!spec || spec.value === value) continue;
      const oldValue = spec.value;
      spec.value = value;
      spec.actuate?.(value);
      this.#recordChange(spec, spec.name, oldValue, value, 'revert');
    }
    this.revisionCounter++;
    this.history!.retain({ revision: this.revisionCounter, values: this.snapshotValues() });
    return this.revisionCounter;
  }

  register(spec: ParameterSpec): void {
    const key = this.key(spec.scope, spec.name);
    const existing = this.entries.get(key);
    this.entries.set(key, { ...spec, value: clamp(spec.value, spec.min, spec.max) });
    if (existing?.actuate) existing.actuate(this.entries.get(key)!.value);
  }

  /** Set a parameter value; the caller's scope must match the parameter's scope. */
  set(callerScope: ParameterScope, name: string, value: number): number {
    return this.setMany(callerScope, [[name, value]])[0]!;
  }

  /**
   * P4 (TODO20): batched write — validates and clamps all updates first (all-or-
   * nothing on scope errors), then actuates each accepted parameter exactly once.
   * Cuts per-write actuator churn when callers apply several knobs per tick.
   */
  setMany(callerScope: ParameterScope, updates: Array<[string, number]>): number[] {
    const applied: Array<{ spec: ParameterSpec; value: number }> = [];
    for (const [name, value] of updates) {
      const spec = this.entries.get(this.key(callerScope, name));
      if (!spec) {
        const foreign = this.entries.get(this.key('system', name));
        if (foreign && callerScope !== 'system')
          throw new ParameterScopeError(
            `scope "${callerScope}" cannot tune system parameter "${name}" (owner: ${foreign.owner})`,
            callerScope,
            name
          );
        throw new ParameterScopeError(`unknown parameter: ${name}`, callerScope, name);
      }
      applied.push({ spec, value: clamp(value, spec.min, spec.max) });
    }
    const anyChanged = applied.some(({ spec, value }) => spec.value !== value);
    if (anyChanged) this.seedHistory();
    const results = applied.map(({ spec, value }) => {
      const oldValue = spec.value;
      const changed = oldValue !== value;
      spec.value = value;
      if (changed) {
        spec.actuate?.(spec.value);
        this.#recordChange(spec, spec.name, oldValue, value);
      }
      return spec.value;
    });
    if (anyChanged) {
      this.revisionCounter++;
      this.history!.retain({ revision: this.revisionCounter, values: this.snapshotValues() });
    }
    return results;
  }

  get(scope: ParameterScope, name: string): number | undefined {
    return this.entries.get(this.key(scope, name))?.value;
  }

  list(scope?: ParameterScope): Map<string, number> {
    const out = new Map<string, number>();
    for (const [key, spec] of this.entries)
      if (!scope || spec.scope === scope) out.set(splitKey(key, 2)[1]!, spec.value);
    return out;
  }
}

export const createParameterTable = (): ParameterTable => new ParameterTable();
