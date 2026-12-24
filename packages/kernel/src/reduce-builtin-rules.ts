/**
 * Built-in kernel reduction rules and default reducer factory.
 */

import { termInterner, type CompoundTerm, Term, TermOp } from '@senars/terms/kernel-terms/intern';
import { Reducer } from './reduce-engine';
import {
  getArgs,
  getArity,
  getBinaryArgs,
  getFirstArg,
  isConstant,
} from './reduce-helpers';

/** Create a reducer with built-in rules. */
export function createReducer(): Reducer {
  const reducer = new Reducer();

  const rule = (
    name: string,
    priority: number,
    match: (term: Term) => boolean,
    reduce: (term: Term) => Term | null
  ) => reducer.addRule({ name, priority, match, reduce });

  // Double negation elimination: ~~A -> A
  rule(
    'double_negation',
    100,
    (t) => t.op === TermOp.NEGATION && getArgs(t)?.[0]?.op === TermOp.NEGATION,
    (t) => getFirstArg(getFirstArg(t) as CompoundTerm)
  );

  // Double conversion elimination (inheritance): (A-->B)--> -> A-->B
  rule(
    'double_conversion_inheritance',
    90,
    (t) => {
      const args = getArgs(t);
      return !!(
        t.op === TermOp.INHERITANCE &&
        args &&
        args.length >= 2 &&
        args[0]?.op === TermOp.INHERITANCE &&
        isConstant(args[1]!)
      );
    },
    (t) => getFirstArg(t)
  );

  // Helper: tautology A op A -> A
  const tautology = (op: TermOp, name: string) =>
    rule(name, 80, (t) => t.op === op && getArgs(t)?.[0] === getArgs(t)?.[1], (t) => getFirstArg(t));

  // Helper: contradiction/tautology with negation A op ~A -> constant
  const negationTautology = (
    op: TermOp,
    name: string,
    constant: 'TRUE' | 'FALSE'
  ) =>
    rule(name, 80, (t) => {
      const args = getArgs(t);
      return !!(
        t.op === op &&
        args &&
        args.length >= 2 &&
        ((args[0]?.op === TermOp.NEGATION && getArgs(args[0])?.[0] === args[1]) ||
          (args[1]?.op === TermOp.NEGATION && getArgs(args[1])?.[0] === args[0]))
      );
    }, () => termInterner.constant(constant));

  // Helper: absorption A op (A op2 B) -> A
  const absorption = (
    outerOp: TermOp,
    innerOp: TermOp,
    name: string
  ) =>
    rule(name, 70, (t) => {
      const args = getArgs(t);
      return (
        t.op === outerOp &&
        !!args &&
        args.length >= 2 &&
        args[1]?.op === innerOp &&
        (getArgs(args[1]) ?? []).some((a) => a === args[0])
      );
    }, (t) => getFirstArg(t));

  // Tautology elimination: A & A -> A
  tautology(TermOp.CONJUNCTION, 'tautology_conjunction');

  // Contradiction elimination: A & ~A -> FALSE
  negationTautology(TermOp.CONJUNCTION, 'contradiction_conjunction', 'FALSE');

  // Identity elimination: A | A -> A
  tautology(TermOp.DISJUNCTION, 'tautology_disjunction');

  // Tautology: A | ~A -> TRUE
  negationTautology(TermOp.DISJUNCTION, 'tautology_disjunction_negation', 'TRUE');

  // Absorption: A & (A | B) -> A
  absorption(TermOp.CONJUNCTION, TermOp.DISJUNCTION, 'absorption_conjunction');

  // Absorption: A | (A & B) -> A
  absorption(TermOp.DISJUNCTION, TermOp.CONJUNCTION, 'absorption_disjunction');

  // Helper: distribution A op (B op2 C) -> (A op B) op2 (A op C)
  const distribution = (
    outerOp: TermOp,
    innerOp: TermOp,
    resultOp: TermOp,
    name: string
  ) =>
    rule(name, 60, (t) => {
      if (t.op !== outerOp) return false;
      const args = getArgs(t) ?? [];
      // Require a non-innerOp factor and a binary innerOp
      return (
        args.some((a) => a.op === innerOp) &&
        args.some((a) => a.op !== innerOp) &&
        args.filter((a) => a.op === innerOp).every((a) => (getArgs(a) ?? []).length === 2)
      );
    }, (t) => {
      const args = getArgs(t)!;
      const innerArg = args.find((a) => a.op === innerOp)!;
      const otherArg = args.find((a) => a.op !== innerOp)!;
      const innerArgs = getArgs(innerArg)!;
      const i1 = innerArgs[0]!;
      const i2 = innerArgs[1]!;
      return termInterner.compound(
        resultOp,
        termInterner.compound(outerOp === TermOp.CONJUNCTION ? TermOp.CONJUNCTION : TermOp.DISJUNCTION, otherArg, i1),
        termInterner.compound(outerOp === TermOp.CONJUNCTION ? TermOp.CONJUNCTION : TermOp.DISJUNCTION, otherArg, i2)
      );
    });

  // Helper: De Morgan ~(A op B) -> ~A op' ~B
  const deMorgan = (innerOp: TermOp, resultOp: TermOp, name: string) =>
    rule(name, 90, (t) => t.op === TermOp.NEGATION && getArgs(t)?.[0]?.op === innerOp, (t) => {
      const inner = getArgs(t)![0] as CompoundTerm;
      const args = getArgs(inner)!;
      const a = args[0]!;
      const b = args[1]!;
      return termInterner.compound(
        resultOp,
        termInterner.negation(a),
        termInterner.negation(b)
      );
    });

  // Distribution: A & (B | C) -> (A & B) | (A & C)
  distribution(
    TermOp.CONJUNCTION,
    TermOp.DISJUNCTION,
    TermOp.DISJUNCTION,
    'distribution_conjunction_over_disjunction'
  );

  // Distribution: A | (B & C) -> (A | B) & (A | C)
  distribution(
    TermOp.DISJUNCTION,
    TermOp.CONJUNCTION,
    TermOp.CONJUNCTION,
    'distribution_disjunction_over_conjunction'
  );

  // De Morgan: ~(A & B) -> ~A | ~B
  deMorgan(TermOp.CONJUNCTION, TermOp.DISJUNCTION, 'de_morgan_conjunction');

  // De Morgan: ~(A | B) -> ~A & ~B
  deMorgan(TermOp.DISJUNCTION, TermOp.CONJUNCTION, 'de_morgan_disjunction');

  // Implication elimination: (A ==> B) -> (~A | B)
  rule(
    'implication_elimination',
    85,
    (t) => t.op === TermOp.IMPLICATION,
    (t) => {
      const args = getArgs(t)!;
      const ante = args[0]!;
      const conseq = args[1]!;
      return termInterner.disjunction(termInterner.negation(ante), conseq);
    }
  );

  // Equivalence elimination: (A <=> B) -> (A ==> B) & (B ==> A)
  rule(
    'equivalence_elimination',
    85,
    (t) => t.op === TermOp.EQUIVALENCE,
    (t) => {
      const args = getArgs(t)!;
      const left = args[0]!;
      const right = args[1]!;
      return termInterner.conjunction(
        termInterner.implication(left, right),
        termInterner.implication(right, left)
      );
    }
  );

  // Flatten nested: (A op B) op C -> A op B op C
  const flatten = (op: TermOp, name: string, priority: number) =>
    rule(
      `flatten_${name}`,
      priority,
      (t) => t.op === op && (getArgs(t) ?? []).some((a) => a.op === op),
      (t) => {
        const flattened: Term[] = [];
        const collect = (x: Term) =>
          x.op === op ? (getArgs(x) ?? []).forEach(collect) : flattened.push(x);
        (getArgs(t) ?? []).forEach(collect);
        return termInterner.compound(op, ...flattened);
      }
    );

  flatten(TermOp.CONJUNCTION, 'conjunction', 75);
  flatten(TermOp.DISJUNCTION, 'disjunction', 75);
  flatten(TermOp.PRODUCT, 'product', 75);

  // Sort commutative arguments for canonical form
  rule(
    'sort_commutative',
    50,
    (t) =>
      [
        TermOp.CONJUNCTION,
        TermOp.DISJUNCTION,
        TermOp.SIMILARITY,
        TermOp.EQUIVALENCE,
        TermOp.PRODUCT,
      ].includes(t.op) && (getArity(t) ?? 0) > 1,
    (t) => {
      const args = getArgs(t)!;
      const sorted = [...args].sort((a, b) => termInterner.getHash(a) - termInterner.getHash(b));
      return args.every((a, i) => a === sorted[i]) ? null : termInterner.compound(t.op, ...sorted);
    }
  );

  // Eliminate TRUE/FALSE
  const elim = (op: TermOp, opName: string, value: 'TRUE' | 'FALSE', priority: number) =>
    rule(
      `eliminate_${value.toLowerCase()}_${opName}`,
      priority,
      (t) =>
        t.op === op &&
        (getArgs(t) ?? []).some(
          (a) => a.op === TermOp.CONSTANT && isConstant(a) && a.value === value
        ),
      (t) => {
        const args = getArgs(t)!;
        const filtered = args.filter(
          (a) => !(a.op === TermOp.CONSTANT && isConstant(a) && a.value === value)
        );
        return filtered.length === 1 ? filtered[0]! : termInterner.compound(op, ...filtered);
      }
    );

  elim(TermOp.CONJUNCTION, 'conjunction', 'TRUE', 70);
  elim(TermOp.DISJUNCTION, 'disjunction', 'FALSE', 70);

  // FALSE in conjunction -> FALSE
  rule(
    'false_conjunction',
    70,
    (t) =>
      t.op === TermOp.CONJUNCTION &&
      (getArgs(t) ?? []).some(
        (a) => a.op === TermOp.CONSTANT && isConstant(a) && a.value === 'FALSE'
      ),
    () => termInterner.constant('FALSE')
  );

  // TRUE in disjunction -> TRUE
  rule(
    'true_disjunction',
    70,
    (t) =>
      t.op === TermOp.DISJUNCTION &&
      (getArgs(t) ?? []).some(
        (a) => a.op === TermOp.CONSTANT && isConstant(a) && a.value === 'TRUE'
      ),
    () => termInterner.constant('TRUE')
  );

  return reducer;
}
