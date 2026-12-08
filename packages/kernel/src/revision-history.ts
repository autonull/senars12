/**
 * Kernel RevisionHistory — the generic revert contract (TODO15 §1.6/S2d step 4).
 *
 * Versioned artifact stores (rule table first; heads, knobs, schemas,
 * projections, packs, patches migrate onto this contract) retain committed
 * snapshots so a revert is a lookup rather than a reconstruction: the caller
 * keeps the *current* snapshot and its projection, this class owns *retention*
 * — newest-first capped, duplicates allowed (a revert re-retains its target),
 * `find` returns the latest retention of a revision.
 *
 * The kernel owns retention machinery only; what a snapshot is, how a revert
 * validates, and which error an unknown revision raises stay with each store
 * (the rule table's `RuleTableError` is its own).
 */
import { pushCapped } from '@senars/util/collections';

/** A retained snapshot carries the revision that identifies it. */
export interface RevisionedSnapshot {
  readonly revision: number;
}

export class RevisionHistory<T extends RevisionedSnapshot> {
  private snapshots: T[] = [];

  constructor(
    initial: T,
    private readonly maxRetained: number = Number.POSITIVE_INFINITY
  ) {
    this.snapshots.push(initial);
  }

  /** The newest retained snapshot. */
  get current(): T {
    return this.snapshots[this.snapshots.length - 1]!;
  }

  /** How many snapshots are retained. */
  get size(): number {
    return this.snapshots.length;
  }

  /** Retain a newly committed snapshot, dropping the oldest beyond the cap. */
  retain(snapshot: T): T {
    pushCapped(this.snapshots, snapshot, this.maxRetained);
    return snapshot;
  }

  /** The latest retained snapshot at `revision`, or `undefined` if none is retained. */
  find(revision: number): T | undefined {
    return this.snapshots.findLast((snap) => snap.revision === revision);
  }

  /** Drop all retained snapshots and retain `initial` as the sole history (clear semantics). */
  reset(initial: T): void {
    this.snapshots = [initial];
  }

  /** Retained snapshots, oldest first. */
  retained(): readonly T[] {
    return [...this.snapshots];
  }
}
