/**
 * TPTP/Prover9 codec (first-order logic format).
 */

import {
  type CompoundTerm,
  type ConstantTerm,
  type Term,
  TermOp,
  termInterner,
  type VariableTerm,
} from '@senars/terms/kernel-terms/intern';
import type { TruthValue } from '@senars/kernel/types';
import { emptyStamp } from './stamp';
import type { Belief, NalCodec } from './types';

/** TPTP/Prover9 codec (first-order logic format). */
export const TPTP_CODEC: NalCodec = {
  name: 'tptp',

  encode(belief) {
    const formula = termToTPTP(belief.term);
    const truth = `, [${belief.truth.f.toFixed(4)}, ${belief.truth.c.toFixed(4)}]`;
    return `cnf(belief_${belief.stamp.id || '0'}, axiom, ${formula}${truth}).`;
  },

  decode(input) {
    // Simplified TPTP parsing - real implementation would be more robust
    // Allow optional trailing dot after closing paren
    const match = /cnf\([^,]+,\s*axiom,\s*([^,]+)(?:,\s*\[([\d.]+),\s*([\d.]+)\])?\)\.?/.exec(
      input
    );
    if (!match) return null;

    const formula = match[1]!.trim();
    const term = tptpToTerm(formula);
    if (!term) return null;

    const truth: TruthValue = {
      f: match[2] ? parseFloat(match[2]!) : 1.0,
      c: match[3] ? parseFloat(match[3]!) : 0.9,
    };

    return {
      term,
      truth,
      stamp: emptyStamp(),
    };
  },

  encodeBatch(beliefs) {
    return beliefs
      .map((b, i) => this.encode({ ...b, stamp: { ...b.stamp, id: b.stamp.id || String(i) } }))
      .join('\n');
  },

  decodeBatch(input) {
    return input
      .trim()
      .split('\n')
      .map((l) => this.decode(l))
      .filter((b): b is Belief => b !== null);
  },
};

/** Convert NAL term to TPTP formula. */
function termToTPTP(term: Term): string {
  switch (term.op) {
    case TermOp.CONSTANT:
      return (term as ConstantTerm).value.toLowerCase();
    case TermOp.VARIABLE:
      return (term as VariableTerm).name.toUpperCase();
    case TermOp.INHERITANCE: {
      const args = (term as CompoundTerm).args;
      return `(${termToTPTP(args[0]!)} => ${termToTPTP(args[1]!)})`;
    }
    case TermOp.SIMILARITY: {
      const args = (term as CompoundTerm).args;
      return `(${termToTPTP(args[0]!)} <=> ${termToTPTP(args[1]!)})`;
    }
    case TermOp.CONJUNCTION: {
      const args = (term as CompoundTerm).args;
      return `(${args.map(termToTPTP).join(' & ')})`;
    }
    case TermOp.DISJUNCTION: {
      const args = (term as CompoundTerm).args;
      return `(${args.map(termToTPTP).join(' | ')})`;
    }
    case TermOp.NEGATION: {
      const args = (term as CompoundTerm).args;
      return `~${termToTPTP(args[0]!)}`;
    }
    // IMPLICATION, PRODUCT, PREDICTION, SEQUENTIAL, etc. fall through to default
    // which uses Narsese format for faithful round-trip
    default:
      return termInterner.format(term);
  }
}

/** Convert TPTP formula to NAL term. */
function tptpToTerm(formula: string): Term | null {
  // Convert TPTP operators to Narsese operators
  // Use negative lookbehind to avoid replacing ==> (NAL implication)
  const narseseFormula = formula
    .replace(/<=>/g, '<->') // equivalence -> similarity
    .replace(/(?<!=)=>/g, '-->') // TPTP implication -> NAL inheritance (not preceded by =)
    // Note: &, |, ~ are the same in both
    .replace(/\s+/g, ' ') // normalize whitespace
    .trim();

  try {
    return termInterner.parse(narseseFormula);
  } catch {
    return null;
  }
}
