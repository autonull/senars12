/**
 * DIMACS codec (CNF format for SAT solvers) and CNF conversion.
 */

import {
  type CompoundTerm,
  type Term,
  TermOp,
  termInterner,
} from '@senars/terms/kernel-terms/intern';
import type { NalCodec } from './types';

/** DIMACS codec (CNF format for SAT solvers). */
export const DIMACS_CODEC: NalCodec = {
  name: 'dimacs',

  encode(belief) {
    // DIMACS only handles CNF clauses - simplified representation
    const cnf = termToCNF(belief.term);
    const lines = [
      `p cnf ${cnf.variables} ${cnf.clauses.length}`,
      ...cnf.clauses.map((cl) => cl.map((l) => l.toString()).join(' ') + ' 0'),
      `c truth ${belief.truth.f.toFixed(4)} ${belief.truth.c.toFixed(4)}`,
    ];
    return lines.join('\n');
  },

  decode(input) {
    // DIMACS carries only CNF clauses (plus a truth comment on encode);
    // the original NAL term cannot be reconstructed, so this codec is
    // encode-only: decode reports null — undecodable — rather than
    // inventing a belief the clauses do not determine.
    void input;
    return null;
  },

  encodeBatch(beliefs) {
    return beliefs.map((b) => this.encode(b)).join('\n');
  },

  decodeBatch(input) {
    return [];
  },
};

/** CNF representation for DIMACS. */
interface CNFResult {
  readonly variables: number;
  readonly clauses: readonly number[][];
}

/** Convert NAL term to CNF for DIMACS. */
function termToCNF(term: Term): CNFResult {
  // Simplified - real implementation would do proper CNF conversion
  const vars = new Map<string, number>();
  let nextVar = 1;

  function getVar(t: Term): number {
    const key = termInterner.format(t);
    if (!vars.has(key)) {
      vars.set(key, nextVar++);
    }
    return vars.get(key)!;
  }

  function toCNF(t: Term): number[][] {
    switch (t.op) {
      case TermOp.INHERITANCE: {
        const args = (t as CompoundTerm).args;
        return [[-getVar(args[0]!), getVar(args[1]!)]];
      }
      case TermOp.CONJUNCTION: {
        const args = (t as CompoundTerm).args;
        return args.flatMap(toCNF);
      }
      case TermOp.DISJUNCTION: {
        const args = (t as CompoundTerm).args;
        return [args.map((a) => getVar(a))];
      }
      default:
        return [[getVar(t)]];
    }
  }

  return { variables: vars.size, clauses: toCNF(term) };
}
