import type { Term } from '@senars/terms';
import { termKey } from '@senars/terms';
import type { BeliefTruth } from '@senars/terms/truth';
import { BoundedRing, rankBy } from '@senars/util/collections';

export interface RevisionEntry {
  /**
   * `termKey` of the revised term. The log is keyed, never rendered: nothing
   * reads this as text, so it carries the canonical structural identity rather
   * than a serialized form that two distinct terms can share.
   */
  termKey: string;
  truth: BeliefTruth;
  stampId: string;
  timestamp: number;
  source: 'input' | 'derivation' | 'revision' | 'inference';
}

/** Bounded, monotonic timestamp log of concept revisions (D17). */
export class RevisionLog {
  private readonly entries: BoundedRing<RevisionEntry>;
  private lastTimestamp = 0;

  constructor(capacity: number) {
    this.entries = new BoundedRing<RevisionEntry>(capacity);
  }

  record(entry: RevisionEntry): void {
    const timestamp = Math.max(entry.timestamp, this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;
    // D17: bounded revision log (drop-oldest).
    this.entries.push({ ...entry, timestamp });
  }

  clear(): void {
    this.entries.clear();
    this.lastTimestamp = 0;
  }

  forTerm(term: Term): RevisionEntry[] {
    const key = termKey(term);
    return rankBy(
      this.entries.filter((entry) => entry.termKey === key),
      (entry) => entry.timestamp
    );
  }
}
