/** Term/Prolog conversion helpers for faculty engine programs. */

import { TermOp, termInterner, type CompoundTerm, type Term, type VariableTerm } from '@senars/terms/kernel-terms/intern';

/** Unwrap a Term|Task faculty slot to its kernel Term. */
export const asTerm = (value: Term | { term: Term }): Term =>
  typeof (value as Term).op === 'string' ? (value as Term) : (value as { term: Term }).term;

/** Prolog variable name for a kernel variable name (tau-prolog `Var` ids). */
export const prologVarName = (name: string): string => {
  const clean = name.replace(/^[?$#*%]+/, '').replace(/[^A-Za-z0-9_]/g, '_');
  if (!clean) return '_Var';
  return /^[A-Z_]/.test(clean) ? clean : clean[0]!.toUpperCase() + clean.slice(1);
};

/** Prolog atom literal for a constant value. */
export const prologAtom = (value: string): string => {
  if (/^[a-z][A-Za-z0-9_]*$/.test(value) || /^-?\d+(\.\d+)?$/.test(value)) return value;
  return `'${value.replace(/'/g, "''")}'`;
};

/** Compound-op functor names, shared by program and query derivation. */
export const OP_FUNCTORS: Readonly<Partial<Record<TermOp, string>>> = {
  [TermOp.INHERITANCE]: 'inheritance',
  [TermOp.SIMILARITY]: 'similarity',
  [TermOp.IMPLICATION]: 'implication',
  [TermOp.PREDICTIVE_IMPLICATION]: 'predictive_implication',
  [TermOp.EQUIVALENCE]: 'equivalence',
  [TermOp.CONJUNCTION]: 'conjunction',
  [TermOp.DISJUNCTION]: 'disjunction',
  [TermOp.NEGATION]: 'negation',
  [TermOp.PRODUCT]: 'product',
  [TermOp.PREDICTION]: 'prediction',
};

export const functorOf = (op: TermOp): string =>
  OP_FUNCTORS[op] ?? `term_${op.replace(/[^A-Za-z0-9]/g, '_')}`;

/** Kernel term → Prolog term string (facts, rules and queries alike). */
export const termToProlog = (term: Term): string => {
  if (term.op === TermOp.VARIABLE) return prologVarName((term as VariableTerm).name);
  if (term.op === TermOp.CONSTANT) return prologAtom(term.value);
  const compound = term as CompoundTerm;
  return `${functorOf(compound.op)}(${compound.args.map(termToProlog).join(', ')})`;
};

/** Flatten conjunction facts for program derivation. */
export const flattenConjunction = (term: Term): Term[] =>
  term.op === TermOp.CONJUNCTION
    ? (term as CompoundTerm).args.flatMap(flattenConjunction)
    : [term];

/** Rebuild a kernel term from a tau-prolog binding value. */
export const termFromPrologValue = (value: unknown): Term => {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return termInterner.constant(String(value));
  }
  if (value && typeof value === 'object') {
    const v = value as { type?: string; name?: string; args?: unknown[] };
    if (v.type === 'compound') {
      return termInterner.compound(
        TermOp.PRODUCT,
        termInterner.constant(v.name ?? '?'),
        ...(v.args ?? []).map(termFromPrologValue)
      );
    }
    if (v.type === 'var') return termInterner.variable(v.name ?? '_');
  }
  return termInterner.constant(String(value));
};

/** Apply solution bindings to the query term, yielding the conclusion term. */
export const applyBindings = (term: Term, bindings: Record<string, unknown>): Term => {
  if (term.op === TermOp.VARIABLE) {
    const key = prologVarName((term as VariableTerm).name);
    return key in bindings ? termFromPrologValue(bindings[key]) : term;
  }
  if (term.op === TermOp.CONSTANT) return term;
  const compound = term as CompoundTerm;
  return termInterner.compound(
    compound.op,
    ...compound.args.map((arg) => applyBindings(arg, bindings))
  );
};

/** Faculty engine configuration. */
