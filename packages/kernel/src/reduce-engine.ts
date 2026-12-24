/**
 * Kernel Reduce engine — reduction rule registry.
 */

import type { Term } from '@senars/terms/kernel-terms/intern';

/** Reduction rule. */
export interface ReductionRule {
  /** Rule name. */
  name: string;
  /** Pattern to match. */
  match: (term: Term) => boolean;
  /** Reduce the term. */
  reduce: (term: Term) => Term | null;
  /** Priority (higher = applied first). */
  priority: number;
}

/** Reduction result. */
export interface ReductionResult {
  /** Reduced term. */
  term: Term;
  /** Rules applied. */
  rulesApplied: string[];
  /** Whether any reduction occurred. */
  reduced: boolean;
}

/** Reducer engine. */
export class Reducer {
  private rules: ReductionRule[] = [];

  /** Add a reduction rule. */
  addRule(rule: ReductionRule): void {
    this.rules.push(rule);
    this.rules.sort((a, b) => b.priority - a.priority);
  }

  /** Remove a rule by name. */
  removeRule(name: string): boolean {
    const idx = this.rules.findIndex((r) => r.name === name);
    if (idx >= 0) {
      this.rules.splice(idx, 1);
      return true;
    }
    return false;
  }

  /** Reduce a term fully (until fixed point). */
  reduce(term: Term, maxIterations = 100): ReductionResult {
    let current = term;
    const rulesApplied: string[] = [];
    let reduced = false;

    for (let i = 0; i < maxIterations; i++) {
      let changed = false;

      for (const rule of this.rules) {
        if (rule.match(current)) {
          const result = rule.reduce(current);
          if (result && result !== current) {
            current = result;
            rulesApplied.push(rule.name);
            changed = true;
            reduced = true;
            break; // Restart from highest priority
          }
        }
      }

      if (!changed) break;
    }

    return { term: current, rulesApplied, reduced };
  }

  /** Reduce a term once (single pass). */
  reduceOnce(term: Term): ReductionResult {
    for (const rule of this.rules) {
      if (rule.match(term)) {
        const result = rule.reduce(term);
        if (result && result !== term) {
          return { term: result, rulesApplied: [rule.name], reduced: true };
        }
      }
    }
    return { term, rulesApplied: [], reduced: false };
  }

  /** Get all rules. */
  getRules(): ReductionRule[] {
    return [...this.rules];
  }

  /** Clear all rules. */
  clearRules(): void {
    this.rules = [];
  }
}

