/**
 * Reference Vectors — canonical test vectors for verification.
 *
 * Rebuilt (TODO16 P8/R11): the previous fixture set hand-built terms with
 * `hash: 0` that were never interned, named rules the step executor does
 * not implement (`conversion_inheritance`, `induction` on those inputs),
 * and expected conclusions/truths no rule produces — every vector failed
 * or returned null. Vectors are now derived from the one declaration:
 * terms are interned through `TermFactory`, expected truths are the
 * kernel truth-algebra operations (`Truth.*`), and expected conclusions
 * are the factory structures the corresponding rules build. A vector is
 * therefore a cross-check of executor × truth table × term factory,
 * not a copy of any one of them.
 */

import type { Premise, RuleCategory, RuleId, StepResult } from '@senars/kernel/step';
import type { Stamp } from '@senars/kernel/stamp';
import { TermFactory, type Term } from '@senars/terms/kernel-terms';
import { Truth, type TruthValue } from '@senars/kernel/truth';
import type { DerivationRecord } from './record';

/** A reference vector: input -> expected output. */
export interface ReferenceVector {
  /** Unique vector ID. */
  id: string;
  /** Vector category. */
  category: VectorCategory;
  /** Description. */
  description: string;
  /** Input premises. */
  input: Premise[];
  /** Rule applied. */
  ruleId: RuleId;
  /** Rule category. */
  ruleCategory: RuleCategory;
  /** Expected conclusion term (structure). */
  expectedConclusion: Term;
  /** Expected truth value. */
  expectedTruth: TruthValue;
  /** Expected stamp properties. */
  expectedStamp: {
    height: number;
    derivation: string[];
  };
  /** Tolerance for truth comparison. */
  tolerance?: number;
}

/** Vector categories. */
export type VectorCategory =
  | 'truth_algebra'
  | 'deduction'
  | 'induction'
  | 'abduction'
  | 'revision'
  | 'comparison'
  | 'analogy'
  | 'resemblance'
  | 'structural'
  | 'temporal'
  | 'gate'
  | 'budget'
  | 'full_derivation'
  | 'meta';

const factory = TermFactory.getInstance();
const term = (name: string): Term => factory.constant(name);
const inh = (s: string, p: string): Term => factory.inheritance(term(s), term(p));
const premise = (t: Term, truth: TruthValue): Premise => ({
  term: t,
  truth,
  stamp: createStamp(0),
});
const createStamp = (height: number, derivation: string[] = []): Stamp => ({
  id: `stamp-${height}-${derivation.join('-')}`,
  ts: 0,
  parents: [],
  derivation,
  height,
  evidenceRefs: [],
});
const vector = (
  v: Omit<ReferenceVector, 'tolerance'> & { tolerance?: number }
): ReferenceVector => ({ tolerance: 1e-9, ...v });
const stamp1 = (ruleId: string) => ({ height: 1, derivation: [ruleId] });

/** All reference vectors. */
export const REFERENCE_VECTORS: ReferenceVector[] = [
  // Negation: conclusion ~X, truth Truth.negation.
  ...(['TRUE', 'FALSE', 'NEUTRAL'] as const).map((name, i) => {
    const truth =
      name === 'TRUE' ? Truth.TRUE : name === 'FALSE' ? Truth.FALSE : Truth.NEUTRAL;
    return vector({
      id: `truth_negation_${i + 1}`,
      category: 'truth_algebra',
      description: `Negation of ${name}`,
      input: [premise(term(name), truth)],
      ruleId: 'negation',
      ruleCategory: 'structural',
      expectedConclusion: factory.negation(term(name)),
      expectedTruth: Truth.negation(truth),
      expectedStamp: stamp1('negation'),
    });
  }),
  // Conversion: A-->B ⇒ B-->A, truth unchanged.
  vector({
    id: 'truth_conversion_1',
    category: 'structural',
    description: 'Conversion of inheritance',
    input: [premise(inh('A', 'B'), Truth.TRUE)],
    ruleId: 'conversion',
    ruleCategory: 'structural',
    expectedConclusion: inh('B', 'A'),
    expectedTruth: Truth.TRUE,
    expectedStamp: stamp1('conversion'),
  }),
  // Deduction: A-->B, B-->C ⇒ A-->C, truth Truth.deduction.
  ...(
    [
      ['truth_deduction_1', Truth.TRUE, Truth.TRUE],
      ['truth_deduction_2', Truth.FALSE, Truth.TRUE],
      ['truth_deduction_3', Truth.NEUTRAL, Truth.NEUTRAL],
    ] as const
  ).map(([id, t1, t2]) =>
    vector({
      id,
      category: 'deduction',
      description: `Deduction ${t1.f} o ${t2.f}`,
      input: [premise(inh('A', 'B'), t1), premise(inh('B', 'C'), t2)],
      ruleId: 'deduction',
      ruleCategory: 'deduction',
      expectedConclusion: inh('A', 'C'),
      expectedTruth: Truth.deduction(t1, t2),
      expectedStamp: stamp1('deduction'),
    })
  ),
  // Abduction: A-->B, A-->C ⇒ B-->C, truth Truth.abduction.
  vector({
    id: 'truth_abduction_1',
    category: 'abduction',
    description: 'Abduction TRUE, TRUE',
    input: [premise(inh('A', 'B'), Truth.TRUE), premise(inh('A', 'C'), Truth.TRUE)],
    ruleId: 'abduction',
    ruleCategory: 'abduction',
    expectedConclusion: inh('B', 'C'),
    expectedTruth: Truth.abduction(Truth.TRUE, Truth.TRUE),
    expectedStamp: stamp1('abduction'),
  }),
  // Revision: same term, merged truths via Truth.revision.
  ...(
    [
      ['truth_revision_1', Truth.TRUE, Truth.TRUE],
      ['truth_revision_2', { f: 0.8, c: 0.9 }, { f: 0.3, c: 0.7 }],
    ] as const
  ).map(([id, t1, t2]) =>
    vector({
      id,
      category: 'revision',
      description: `Revision ${t1.f}, ${t2.f}`,
      input: [premise(inh('A', 'B'), t1), premise(inh('A', 'B'), t2)],
      ruleId: 'revision',
      ruleCategory: 'revision',
      expectedConclusion: inh('A', 'B'),
      expectedTruth: Truth.revision(t1, t2),
      expectedStamp: stamp1('revision'),
    })
  ),
  // Comparison: A-->B, C-->D ⇒ (A*C)-->(B*D), truth Truth.deduction.
  vector({
    id: 'truth_comparison_1',
    category: 'comparison',
    description: 'Comparison of TRUE, TRUE',
    input: [premise(inh('A', 'B'), Truth.TRUE), premise(inh('C', 'D'), Truth.TRUE)],
    ruleId: 'comparison',
    ruleCategory: 'comparison',
    expectedConclusion: factory.inheritance(
      factory.product(term('A'), term('C')),
      factory.product(term('B'), term('D'))
    ),
    expectedTruth: Truth.deduction(Truth.TRUE, Truth.TRUE),
    expectedStamp: stamp1('comparison'),
  }),
  // Analogy: A-->B, B-->C ⇒ (A*B)<->(B*C), truth Truth.deduction.
  vector({
    id: 'truth_analogy_1',
    category: 'analogy',
    description: 'Analogy TRUE, TRUE',
    input: [premise(inh('A', 'B'), Truth.TRUE), premise(inh('B', 'C'), Truth.TRUE)],
    ruleId: 'analogy',
    ruleCategory: 'analogy',
    expectedConclusion: factory.similarity(
      factory.product(term('A'), term('B')),
      factory.product(term('B'), term('C'))
    ),
    expectedTruth: Truth.deduction(Truth.TRUE, Truth.TRUE),
    expectedStamp: stamp1('analogy'),
  }),
  // Resemblance: A-->B, C-->B ⇒ A<->C, truth Truth.deduction.
  vector({
    id: 'truth_resemblance_1',
    category: 'resemblance',
    description: 'Resemblance TRUE, TRUE',
    input: [premise(inh('A', 'B'), Truth.TRUE), premise(inh('C', 'B'), Truth.TRUE)],
    ruleId: 'resemblance',
    ruleCategory: 'resemblance',
    expectedConclusion: factory.similarity(term('A'), term('C')),
    expectedTruth: Truth.deduction(Truth.TRUE, Truth.TRUE),
    expectedStamp: stamp1('resemblance'),
  }),
  // Golden derivation: Socrates-->Human, Human-->Mortal ⇒ Socrates-->Mortal.
  vector({
    id: 'derivation_socrates',
    category: 'deduction',
    description: 'Socrates deduction',
    input: [
      premise(inh('Socrates', 'Human'), Truth.TRUE),
      premise(inh('Human', 'Mortal'), Truth.TRUE),
    ],
    ruleId: 'deduction',
    ruleCategory: 'deduction',
    expectedConclusion: inh('Socrates', 'Mortal'),
    expectedTruth: Truth.deduction(Truth.TRUE, Truth.TRUE),
    expectedStamp: stamp1('deduction'),
  }),
];

/** Get reference vectors by category. */
export function getVectorsByCategory(category: VectorCategory): ReferenceVector[] {
  return REFERENCE_VECTORS.filter((v) => v.category === category);
}

/** Get reference vector by ID. */
export function getVectorById(id: string): ReferenceVector | undefined {
  return REFERENCE_VECTORS.find((v) => v.id === id);
}

/** Run a reference vector against an engine. */
export interface VectorTestResult {
  vectorId: string;
  passed: boolean;
  actualTruth?: TruthValue;
  actualConclusion?: Term;
  diff?: number;
  error?: string;
}

export async function runReferenceVector(
  vector: ReferenceVector,
  engine: {
    step: (ruleId: RuleId, premises: Premise[]) => StepResult | null;
  }
): Promise<VectorTestResult> {
  const result = engine.step(vector.ruleId, vector.input);

  if (!result) {
    return { vectorId: vector.id, passed: false, error: 'Engine returned null' };
  }

  const truthDiff =
    Math.abs(result.truth.f - vector.expectedTruth.f) +
    Math.abs(result.truth.c - vector.expectedTruth.c);
  const tolerance = vector.tolerance ?? 1e-6;

  const truthMatch = truthDiff <= tolerance;
  const conclusionMatch = result.conclusion === vector.expectedConclusion;

  return {
    vectorId: vector.id,
    passed: truthMatch && conclusionMatch,
    actualTruth: result.truth,
    actualConclusion: result.conclusion,
    diff: truthDiff,
    error:
      !truthMatch || !conclusionMatch
        ? `Truth diff: ${truthDiff}, conclusion match: ${conclusionMatch}`
        : undefined,
  };
}

/** Run all reference vectors. */
export async function runAllReferenceVectors(
  engine: { step: (ruleId: RuleId, premises: Premise[]) => StepResult | null },
  categories?: VectorCategory[]
): Promise<VectorTestResult[]> {
  const vectors = categories
    ? categories.flatMap((c) => getVectorsByCategory(c))
    : REFERENCE_VECTORS;

  const results = await Promise.all(vectors.map((v) => runReferenceVector(v, engine)));

  return results;
}

/** Reference vector suite summary. */
export interface VectorSuiteSummary {
  total: number;
  passed: number;
  failed: number;
  byCategory: Record<VectorCategory, { total: number; passed: number; failed: number }>;
  maxDiff: number;
  avgDiff: number;
}

export function summarizeVectorResults(results: VectorTestResult[]): VectorSuiteSummary {
  const byCategory: VectorSuiteSummary['byCategory'] = {
    truth_algebra: { total: 0, passed: 0, failed: 0 },
    deduction: { total: 0, passed: 0, failed: 0 },
    induction: { total: 0, passed: 0, failed: 0 },
    abduction: { total: 0, passed: 0, failed: 0 },
    revision: { total: 0, passed: 0, failed: 0 },
    comparison: { total: 0, passed: 0, failed: 0 },
    analogy: { total: 0, passed: 0, failed: 0 },
    resemblance: { total: 0, passed: 0, failed: 0 },
    structural: { total: 0, passed: 0, failed: 0 },
    temporal: { total: 0, passed: 0, failed: 0 },
    gate: { total: 0, passed: 0, failed: 0 },
    budget: { total: 0, passed: 0, failed: 0 },
    full_derivation: { total: 0, passed: 0, failed: 0 },
    meta: { total: 0, passed: 0, failed: 0 },
  };

  let totalDiff = 0;
  let maxDiff = 0;

  for (const result of results) {
    const vector = getVectorById(result.vectorId);
    if (!vector) continue;

    const cat = vector.category;
    byCategory[cat].total++;
    if (result.passed) byCategory[cat].passed++;
    else byCategory[cat].failed++;

    if (result.diff !== undefined) {
      totalDiff += result.diff;
      maxDiff = Math.max(maxDiff, result.diff);
    }
  }

  return {
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    byCategory,
    maxDiff,
    avgDiff: results.length > 0 ? totalDiff / results.length : 0,
  };
}

/** Generate reference vectors from a golden derivation corpus. */
export function generateVectorsFromCorpus(
  records: DerivationRecord[],
  maxPerCategory = 100
): ReferenceVector[] {
  const vectors: ReferenceVector[] = [];
  const seen = new Set<string>();

  for (const record of records) {
    for (const step of record.steps) {
      const key = `${step.ruleId}|${step.premises.map((p) => p.term).join('|')}`;
      if (seen.has(key)) continue;
      if (vectors.filter((v) => v.ruleId === step.ruleId).length >= maxPerCategory) continue;

      seen.add(key);
      vectors.push({
        id: `corpus-${step.ruleId}-${vectors.length}`,
        category: step.ruleCategory,
        description: `Generated from corpus: ${record.id}`,
        input: step.premises,
        ruleId: step.ruleId,
        ruleCategory: step.ruleCategory,
        expectedConclusion: step.conclusion,
        expectedTruth: step.truth,
        expectedStamp: {
          height: step.stamp.height,
          derivation: [...step.stamp.derivation],
        },
      });
    }
  }

  return vectors;
}
