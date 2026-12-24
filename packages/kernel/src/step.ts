/**
 * Kernel Step — a single inference step in the NAL engine.
 *
 * A step represents one rule application: premises -> conclusion
 * with truth computation, stamp derivation, and metadata.
 */

import type { Clock } from './env';
import { createDefaultClock } from './env';
import { unionEvidenceRefs, type Stamp } from './stamp';
import type { CompoundTerm, Term } from '@senars/terms/kernel-terms/intern';
import type { TruthOp } from './truth';
import { Truth } from './truth';
import type { TruthValue } from './types';

/** Inference rule identifier. */
export type RuleId = string;

/** Premise for a step. */
export interface Premise {
  term: Term;
  truth: TruthValue;
  stamp: Stamp;
  /** Role in the rule (e.g., 'major', 'minor', 'condition'). */
  role?: string;
}

/** Inference step result. */
export interface StepResult {
  /** The conclusion term. */
  conclusion: Term;
  /** Computed truth value. */
  truth: TruthValue;
  /** Derived stamp. */
  stamp: Stamp;
  /** Rule that was applied. */
  ruleId: RuleId;
  /** Rule category. */
  ruleCategory: RuleCategory;
  /** Premises used. */
  premises: Premise[];
  /** Truth operation used. */
  truthOp: TruthOp;
  /** Step metadata. */
  meta: StepMeta;
}

/** Rule categories. */
export type RuleCategory =
  | 'deduction'
  | 'induction'
  | 'abduction'
  | 'revision'
  | 'comparison'
  | 'analogy'
  | 'resemblance'
  | 'structural'
  | 'temporal'
  | 'meta';

/** Step metadata. */
export interface StepMeta {
  /** Sequence number in derivation. */
  seq: number;
  /** Timestamp. */
  ts: number;
  /** Derivation depth. */
  depth: number;
  /** Whether this step was selected for the bag. */
  selected: boolean;
  /** Priority/urgency. */
  priority: number;
  /** Custom data. */
  custom?: Record<string, unknown>;
}

/** Inference rule definition. */
export interface InferenceRule {
  /** Unique rule ID. */
  id: RuleId;
  /** Human-readable name. */
  name: string;
  /** Rule category. */
  category: RuleCategory;
  /** Number of premises required. */
  arity: number;
  /** Premise roles. */
  premiseRoles: string[];
  /** Truth operation to apply. */
  truthOp: TruthOp;
  /** Condition: check if rule applies to premises. */
  condition: (premises: Premise[]) => boolean;
  /** Build conclusion term from premises. */
  buildConclusion: (premises: Premise[]) => Term | null;
  /** Priority weight (higher = more preferred). */
  priority: number;
  /** Whether rule is built-in (cannot be removed). */
  builtin: boolean;
}

/** Step executor: applies rules to generate steps. */
export class StepExecutor {
  private rules = new Map<RuleId, InferenceRule>();
  // Cached rule lists by arity for fast lookup
  private rulesByArity = new Map<number, InferenceRule[]>();
  // Cached rule lists by category
  private rulesByCategory = new Map<RuleCategory, InferenceRule[]>();
  private seq = 0;
  private clock: Clock;

  constructor(clock?: Clock) {
    this.clock = clock ?? createDefaultClock();
  }

  /** Register a rule. */
  registerRule(rule: InferenceRule): void {
    this.rules.set(rule.id, rule);
    this.#invalidateCaches();
  }

  /** Unregister a rule. */
  unregisterRule(id: RuleId): boolean {
    const result = this.rules.delete(id);
    if (result) this.#invalidateCaches();
    return result;
  }

  #invalidateCaches(): void {
    this.rulesByArity.clear();
    this.rulesByCategory.clear();
  }

  #getRulesByArity(arity: number): InferenceRule[] {
    let cached = this.rulesByArity.get(arity);
    if (!cached) {
      cached = Array.from(this.rules.values()).filter((r) => r.arity === arity);
      this.rulesByArity.set(arity, cached);
    }
    return cached;
  }

  #getRulesByCategory(category: RuleCategory): InferenceRule[] {
    let cached = this.rulesByCategory.get(category);
    if (!cached) {
      cached = Array.from(this.rules.values()).filter((r) => r.category === category);
      this.rulesByCategory.set(category, cached);
    }
    return cached;
  }

  /** Get a rule by ID. */
  getRule(id: RuleId): InferenceRule | undefined {
    return this.rules.get(id);
  }

  /** Get all rules. */
  getAllRules(): InferenceRule[] {
    return Array.from(this.rules.values());
  }

  /** Get rules by category. */
  getRulesByCategory(category: RuleCategory): InferenceRule[] {
    return this.#getRulesByCategory(category);
  }

  /** Execute a single rule on premises. */
  executeRule(
    ruleId: RuleId,
    premises: Premise[],
    options: { priority?: number; customMeta?: Record<string, unknown> } = {}
  ): StepResult | null {
    const rule = this.rules.get(ruleId);
    if (!rule) return null;

    // Check arity
    if (premises.length !== rule.arity) return null;

    // Check condition
    if (!rule.condition(premises)) return null;

    // Build conclusion
    const conclusion = rule.buildConclusion(premises);
    if (!conclusion) return null;

    // Compute truth
    const truthOp = rule.truthOp;
    let truth: TruthValue;

    if (premises.length === 1) {
      const p0 = premises[0]!;
      truth = Truth[
        truthOp as 'negation' | 'conversion' | 'structuralDeduction' | 'structuralReduction'
      ](p0.truth);
    } else if (premises.length === 2) {
      const p0 = premises[0]!;
      const p1 = premises[1]!;
      const binaryOp = Truth[truthOp] as (t1: TruthValue, t2: TruthValue) => TruthValue | null;
      const result = binaryOp(p0.truth, p1.truth);
      if (!result) return null;
      truth = result;
    } else {
      // N-ary: chain binary
      let result = premises[0]!.truth;
      const binaryOp = Truth[truthOp] as (t1: TruthValue, t2: TruthValue) => TruthValue | null;
      for (let i = 1; i < premises.length; i++) {
        const next = binaryOp(result, premises[i]!.truth);
        if (!next) return null;
        result = next;
      }
      truth = result;
    }

    // Derive stamp
    const parentStamps = premises.map((p) => p.stamp);
    const stamp = this.deriveStamp(parentStamps, ruleId);

    this.seq++;

    return {
      conclusion,
      truth,
      stamp,
      ruleId,
      ruleCategory: rule.category,
      premises,
      truthOp,
      meta: {
        seq: this.seq,
        ts: this.clock.now(),
        depth: Math.max(...premises.map((p) => p.stamp.height)) + 1,
        selected: false,
        priority: options.priority ?? rule.priority,
        custom: options.customMeta,
      },
    };
  }

  /** Derive stamp from parent stamps. */
  private deriveStamp(parents: Stamp[], ruleId: string): Stamp {
    if (parents.length === 0) {
      return { id: '', ts: this.clock.now(), parents: [], derivation: [ruleId], height: 0, evidenceRefs: [] };
    }

    const parentIds = parents.map((p) => p.id);
    const maxHeight = Math.max(...parents.map((p) => p.height));
    const allDerivations = [...new Set([...parents.flatMap((p) => p.derivation), ruleId])];

    return {
      id: '', // Will be filled by bag
      ts: this.clock.now(),
      parents: parentIds,
      derivation: allDerivations,
      height: maxHeight + 1,
      evidenceRefs: unionEvidenceRefs(parents.map((p) => p.evidenceRefs)),
    };
  }

  /** Apply all applicable rules to a set of premises. */
  applyAllRules(
    premises: Premise[],
    options: { categories?: RuleCategory[]; limit?: number } = {}
  ): StepResult[] {
    const results: StepResult[] = [];
    const { categories, limit = 100 } = options;

    // Determine which rules to check
    let candidateRules: InferenceRule[];
    if (categories && categories.length === 1) {
      candidateRules = this.#getRulesByCategory(categories[0]!);
    } else {
      candidateRules = Array.from(this.rules.values());
      if (categories) {
        candidateRules = candidateRules.filter((r) => categories.includes(r.category));
      }
    }

    // Filter by arity matching premises
    candidateRules = candidateRules.filter((r) => r.arity === premises.length);

    for (const rule of candidateRules) {
      if (results.length >= limit) break;

      const result = this.executeRule(rule.id, premises);
      if (result) results.push(result);
    }

    // Sort by priority
    results.sort((a, b) => b.meta.priority - a.meta.priority);

    return results.slice(0, limit);
  }

  /** Generate all possible steps from a bag (pairwise). */
  generateSteps(
    bagEntries: Array<{ term: Term; truth: TruthValue; stamp: Stamp }>,
    options: { maxPairs?: number; categories?: RuleCategory[] } = {}
  ): StepResult[] {
    const { maxPairs = 1000, categories } = options;
    const results: StepResult[] = [];

    // Convert to premises once
    const premises: Premise[] = bagEntries.map((e) => ({
      term: e.term,
      truth: e.truth,
      stamp: e.stamp,
    }));

    // Pre-filter binary rules
    let binaryRules = this.#getRulesByArity(2);
    if (categories) {
      binaryRules = binaryRules.filter((r) => categories.includes(r.category));
    }
    if (binaryRules.length === 0) return results;

    // Try all pairs
    let pairs = 0;
    const n = premises.length;

    for (let i = 0; i < n && pairs < maxPairs; i++) {
      const pi = premises[i]!;
      for (let j = i + 1; j < n && pairs < maxPairs; j++) {
        pairs++;
        const pj = premises[j]!;
        const pairPremises: Premise[] = [pi, pj];

        // Check each binary rule
        for (const rule of binaryRules) {
          // Fast arity check already done, check condition
          if (!rule.condition(pairPremises)) continue;

          const result = this.executeRule(rule.id, pairPremises);
          if (result) results.push(result);
        }
      }
    }

    // Sort by priority
    results.sort((a, b) => b.meta.priority - a.meta.priority);

    return results;
  }

  /** Reset sequence counter. */
  resetSequence(): void {
    this.seq = 0;
  }
}

/** Create a step executor with built-in NAL rules. */
export function createStepExecutor(clock?: Clock): StepExecutor {
  const executor = new StepExecutor(clock);

  // Register built-in NAL rules
  registerBuiltinRules(executor);

  return executor;
}

import { registerBuiltinRules } from './builtin-rules';

/** Step recorder for logging/replay. */
export class StepRecorder {
  private steps: StepResult[] = [];
  private maxSteps: number;

  constructor(maxSteps = 10000) {
    this.maxSteps = maxSteps;
  }

  /** Record a step. */
  record(step: StepResult): void {
    this.steps.push(step);
    if (this.steps.length > this.maxSteps) {
      this.steps.shift();
    }
  }

  /** Get all recorded steps. */
  getAll(): StepResult[] {
    return [...this.steps];
  }

  /** Get steps by rule. */
  getByRule(ruleId: RuleId): StepResult[] {
    return this.steps.filter((s) => s.ruleId === ruleId);
  }

  /** Get steps by category. */
  getByCategory(category: RuleCategory): StepResult[] {
    return this.steps.filter((s) => s.ruleCategory === category);
  }

  /** Clear recorded steps. */
  clear(): void {
    this.steps = [];
  }

  /** Get statistics. */
  getStats(): {
    total: number;
    byRule: Record<string, number>;
    byCategory: Record<string, number>;
  } {
    const byRule: Record<string, number> = {};
    const byCategory: Record<string, number> = {};

    for (const step of this.steps) {
      byRule[step.ruleId] = (byRule[step.ruleId] ?? 0) + 1;
      byCategory[step.ruleCategory] = (byCategory[step.ruleCategory] ?? 0) + 1;
    }

    return { total: this.steps.length, byRule, byCategory };
  }
}

/** Create a step recorder. */
export function createStepRecorder(maxSteps?: number): StepRecorder {
  return new StepRecorder(maxSteps);
}
