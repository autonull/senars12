/** Built-in NAL inference rules registered on every StepExecutor. */

import type { CompoundTerm, Term } from '@senars/terms/kernel-terms/intern';
import type { Premise, StepExecutor } from './step';

/** Register the core NAL rules. */
export function registerBuiltinRules(executor: StepExecutor): void {
  // Deduction: S1-->P1, S2-->P2 | P1==S2 => S1-->P2
  executor.registerRule({
    id: 'deduction',
    name: 'Deduction',
    category: 'deduction',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'deduction',
    priority: 100,
    builtin: true,
    condition: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      // Check if predicate of first matches subject of second
      return (
        isInheritance(m.term) &&
        isInheritance(n.term) &&
        termsEqual(getPredicate(m.term), getSubject(n.term))
      );
    },
    buildConclusion: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return createInheritance(
        getSubject(m.term as CompoundTerm),
        getPredicate(n.term as CompoundTerm)
      );
    },
  });

  // Induction: S1-->P, S2-->P => S1-->S2
  executor.registerRule({
    id: 'induction',
    name: 'Induction',
    category: 'induction',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'induction',
    priority: 90,
    builtin: true,
    condition: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return (
        isInheritance(m.term) &&
        isInheritance(n.term) &&
        termsEqual(getPredicate(m.term), getPredicate(n.term))
      );
    },
    buildConclusion: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return createInheritance(
        getSubject(m.term as CompoundTerm),
        getSubject(n.term as CompoundTerm)
      );
    },
  });

  // Abduction: S-->P1, S-->P2 => P1-->P2
  executor.registerRule({
    id: 'abduction',
    name: 'Abduction',
    category: 'abduction',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'abduction',
    priority: 80,
    builtin: true,
    condition: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return (
        isInheritance(m.term) &&
        isInheritance(n.term) &&
        termsEqual(getSubject(m.term), getSubject(n.term))
      );
    },
    buildConclusion: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return createInheritance(
        getPredicate(m.term as CompoundTerm),
        getPredicate(n.term as CompoundTerm)
      );
    },
  });

  // Revision: same term, different evidence
  executor.registerRule({
    id: 'revision',
    name: 'Revision',
    category: 'revision',
    arity: 2,
    premiseRoles: ['belief1', 'belief2'],
    truthOp: 'revision',
    priority: 95,
    builtin: true,
    condition: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return m.term === n.term;
    },
    buildConclusion: (premises) => premises[0]!.term,
  });

  // Comparison & Analogy: S1-->P1, S2-->P2 => (S1*S2)-->(P1*P2) | (S1*S2)<->(P1*P2)
  const twoInheritanceCondition = (premises: Premise[]) =>
    isInheritance(premises[0]!.term) && isInheritance(premises[1]!.term);

  const buildProductPairConclusion =
    (createRelation: (subject: Term, predicate: Term) => Term) => (premises: Premise[]) => {
      const m = premises[0]!;
      const n = premises[1]!;
      const s1 = getSubject(m.term as CompoundTerm);
      const s2 = getSubject(n.term as CompoundTerm);
      const p1 = getPredicate(m.term as CompoundTerm);
      const p2 = getPredicate(n.term as CompoundTerm);
      return createRelation(createProduct(s1, s2), createProduct(p1, p2));
    };

  executor.registerRule({
    id: 'comparison',
    name: 'Comparison',
    category: 'comparison',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'analogy',
    priority: 70,
    builtin: true,
    condition: twoInheritanceCondition,
    buildConclusion: buildProductPairConclusion(createInheritance),
  });

  executor.registerRule({
    id: 'analogy',
    name: 'Analogy',
    category: 'analogy',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'analogy',
    priority: 65,
    builtin: true,
    condition: twoInheritanceCondition,
    buildConclusion: buildProductPairConclusion(createSimilarity),
  });

  // Resemblance: S1-->P, S2-->P => S1<->S2
  executor.registerRule({
    id: 'resemblance',
    name: 'Resemblance',
    category: 'resemblance',
    arity: 2,
    premiseRoles: ['major', 'minor'],
    truthOp: 'resemblance',
    priority: 75,
    builtin: true,
    condition: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return (
        isInheritance(m.term) &&
        isInheritance(n.term) &&
        termsEqual(getPredicate(m.term), getPredicate(n.term))
      );
    },
    buildConclusion: (premises) => {
      const m = premises[0]!;
      const n = premises[1]!;
      return createSimilarity(
        getSubject(m.term as CompoundTerm),
        getSubject(n.term as CompoundTerm)
      );
    },
  });

  // Negation: ~A
  executor.registerRule({
    id: 'negation',
    name: 'Negation',
    category: 'structural',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'negation',
    priority: 50,
    builtin: true,
    condition: () => true,
    buildConclusion: (premises) => createNegation(premises[0]!.term),
  });

  // Conversion: A => A (swap subject/predicate)
  executor.registerRule({
    id: 'conversion',
    name: 'Conversion',
    category: 'structural',
    arity: 1,
    premiseRoles: ['premise'],
    truthOp: 'conversion',
    priority: 55,
    builtin: true,
    condition: (premises) => isInheritance(premises[0]!.term) || isSimilarity(premises[0]!.term),
    buildConclusion: (premises) => {
      const term = premises[0]!.term;
      if (isInheritance(term)) {
        return createInheritance(getPredicate(term), getSubject(term));
      }
      if (isSimilarity(term)) {
        return createSimilarity(getPredicate(term), getSubject(term));
      }
      return null;
    },
  });
}

/** Term helpers for rule conditions. */
function isInheritance(term: Term): term is CompoundTerm {
  return term.op === '-->';
}

function isSimilarity(term: Term): term is CompoundTerm {
  return term.op === '<->';
}

function getSubject(term: CompoundTerm): Term {
  return term.args[0]!;
}

function getPredicate(term: CompoundTerm): Term {
  return term.args[1]!;
}

function termsEqual(a: Term, b: Term): boolean {
  return a === b; // Interned terms
}

function createInheritance(subject: Term, predicate: Term): Term {
  return { op: '-->', args: [subject, predicate], arity: 2, hash: 0, complexity: 0 } as any;
}

function createSimilarity(subject: Term, predicate: Term): Term {
  return { op: '<->', args: [subject, predicate], arity: 2, hash: 0, complexity: 0 } as any;
}

function createProduct(...terms: Term[]): Term {
  return { op: '*', args: terms, arity: terms.length, hash: 0, complexity: 0 } as any;
}

function createNegation(term: Term): Term {
  return { op: '~', args: [term], arity: 1, hash: 0, complexity: 0 } as any;
}

