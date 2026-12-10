/**
 * NAL Notation Codecs — round-trip serialization for multiple formats.
 *
 * Supports: Narsese (native), Prover9/TPTP, SMT-LIB, DIMACS, JSON.
 * All codecs implement encode/decode with round-trip property tests.
 */

import type { Stamp } from '@senars/kernel/stamp';
import {
  type CompoundTerm,
  type ConstantTerm,
  type Term,
  TermOp,
  termInterner,
  type VariableTerm,
} from '@senars/terms/kernel-terms/intern';
import type { TruthValue } from '@senars/kernel/types';

/** Belief with truth and stamp. */
export interface Belief {
  readonly term: Term;
  readonly truth: TruthValue;
  readonly stamp: Stamp;
}

/** NAL codec interface for Belief serialization. */
export interface NalCodec {
  readonly name: string;
  readonly encode: (belief: Belief) => string;
  readonly decode: (input: string) => Belief | null;
  readonly encodeBatch: (beliefs: readonly Belief[]) => string;
  readonly decodeBatch: (input: string) => Belief[];
}

/** Narsese codec (native format). */
export const NARSESE_CODEC: NalCodec = {
  name: 'narsese',

  encode(belief) {
    const termStr = termInterner.format(belief.term);
    const truthStr = `%${belief.truth.f.toFixed(4)};${belief.truth.c.toFixed(4)}%`;
    return `${termStr} ${truthStr}`;
  },

  decode(input) {
    const trimmed = input.trim();
    if (!trimmed) return null;

    // Split on truth value pattern
    const match = /^(.+?)\s*(%[\d.]+;[\d.]+%)\s*$/.exec(trimmed);
    if (!match) return null;

    const termStr = match[1]!.trim();
    const truthStr = match[2]!;

    const term = termInterner.parse(termStr);
    if (!term) return null;

    const truthMatch = /%([\d.]+);([\d.]+)%/.exec(truthStr);
    if (!truthMatch) return null;

    const truth: TruthValue = {
      f: parseFloat(truthMatch[1]!),
      c: parseFloat(truthMatch[2]!),
    };

    return {
      term,
      truth,
      stamp: { id: '', ts: Date.now(), parents: [], derivation: [], height: 0, evidenceRefs: [] },
    };
  },

  encodeBatch(beliefs) {
    return beliefs.map((b) => this.encode(b)).join('\n');
  },

  decodeBatch(input) {
    return input
      .trim()
      .split('\n')
      .map((l) => this.decode(l))
      .filter((b): b is Belief => b !== null);
  },
};

/** JSON codec. */
export const JSON_CODEC: NalCodec = {
  name: 'json',

  encode(belief) {
    return JSON.stringify({
      term: termInterner.format(belief.term),
      truth: belief.truth,
      stamp: {
        id: belief.stamp.id,
        ts: belief.stamp.ts,
        parents: belief.stamp.parents,
        derivation: belief.stamp.derivation,
        height: belief.stamp.height,
        evidenceRefs: belief.stamp.evidenceRefs,
      },
    });
  },

  decode(input) {
    try {
      const data = JSON.parse(input);
      const term = termInterner.parse(data.term);
      if (!term) return null;

      return {
        term,
        truth: data.truth,
        stamp: data.stamp ?? { id: '', ts: Date.now(), parents: [], derivation: [], height: 0, evidenceRefs: [] },
      };
    } catch {
      return null;
    }
  },

  encodeBatch(beliefs) {
    return JSON.stringify(
      beliefs.map((b) => ({
        term: termInterner.format(b.term),
        truth: b.truth,
        stamp: b.stamp,
      }))
    );
  },

  decodeBatch(input) {
    try {
      const data = JSON.parse(input);
      if (!Array.isArray(data)) return [];
      return data.map((d) => this.decode(JSON.stringify(d))).filter((b): b is Belief => b !== null);
    } catch {
      return [];
    }
  },
};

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
      stamp: { id: '', ts: Date.now(), parents: [], derivation: [], height: 0, evidenceRefs: [] },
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

/** SMT-LIB codec. */
export const SMTLIB_CODEC: NalCodec = {
  name: 'smtlib',

  encode(belief) {
    const formula = termToSMTLIB(belief.term);
    const truth = `(assert (and ${formula} (>= f ${belief.truth.f.toFixed(4)}) (<= c ${belief.truth.c.toFixed(4)})))`;
    return truth;
  },

  decode(input) {
    // Simplified SMT-LIB parsing
    const match = /\(assert\s+\(and\s+(.+?)\s+\(>= f ([\d.]+)\)\s+\(<= c ([\d.]+)\)\)\)/.exec(
      input
    );
    if (!match) return null;

    const formula = match[1]!.trim();
    const term = smtlibToTerm(formula);
    if (!term) return null;

    const truth: TruthValue = {
      f: parseFloat(match[2]!),
      c: parseFloat(match[3]!),
    };

    return {
      term,
      truth,
      stamp: { id: '', ts: Date.now(), parents: [], derivation: [], height: 0, evidenceRefs: [] },
    };
  },

  encodeBatch(beliefs) {
    return `(and\n${beliefs.map((b) => `  ${this.encode(b)}`).join('\n')}\n)`;
  },

  decodeBatch(input) {
    // For batch, we expect multiple assertions
    const assertions = input.match(/\(assert\s+\(and\s+.+?\)\)/g) ?? [];
    return assertions.map((a) => this.decode(a)).filter((b): b is Belief => b !== null);
  },
};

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

/** Convert NAL term to SMT-LIB. */
function termToSMTLIB(term: Term): string {
  switch (term.op) {
    case TermOp.CONSTANT:
      return `(declare-const ${(term as ConstantTerm).value} Bool)`;
    case TermOp.VARIABLE:
      return `(declare-const ${(term as VariableTerm).name} Bool)`;
    case TermOp.INHERITANCE: {
      const args = (term as CompoundTerm).args;
      return `(=> ${termToSMTLIB(args[0]!)} ${termToSMTLIB(args[1]!)})`;
    }
    case TermOp.SIMILARITY: {
      const args = (term as CompoundTerm).args;
      return `(= ${termToSMTLIB(args[0]!)} ${termToSMTLIB(args[1]!)})`;
    }
    case TermOp.CONJUNCTION: {
      const args = (term as CompoundTerm).args;
      return `(and ${args.map(termToSMTLIB).join(' ')})`;
    }
    case TermOp.DISJUNCTION: {
      const args = (term as CompoundTerm).args;
      return `(or ${args.map(termToSMTLIB).join(' ')})`;
    }
    case TermOp.NEGATION: {
      const args = (term as CompoundTerm).args;
      return `(not ${termToSMTLIB(args[0]!)})`;
    }
    default:
      return termInterner.format(term);
  }
}

/** Convert SMT-LIB formula to NAL term. */
function smtlibToTerm(formula: string): Term | null {
  // The formula is in SMT-LIB prefix notation with declare-const wrappers
  // We need to parse it and convert to Narsese
  try {
    // Remove declare-const wrappers: (declare-const name Bool) -> name
    let narseseFormula = formula.replace(/\(declare-const\s+(\w+)\s+Bool\)/g, '$1');

    // Check if the formula is already in Narsese format (infix notation)
    // This happens for term ops not explicitly handled by termToSMTLIB
    const narseseOperators = [
      '==>',
      '<=>',
      '<->',
      '-->',
      '|>',
      ';',
      '*',
      '||',
      '|~',
      '@',
      '#',
      '&',
      '|',
      '~',
    ];
    const looksLikeNarsese = narseseOperators.some((op) => narseseFormula.includes(op));

    if (looksLikeNarsese) {
      // Parse directly as Narsese
      return termInterner.parse(narseseFormula.trim());
    }

    // Convert SMT-LIB operators to Narsese
    // (=> A B) -> (A --> B)
    // (= A B) -> (A <-> B)
    // (and A B ...) -> (A & B & ...)
    // (or A B ...) -> (A | B | ...)
    // (not A) -> ~A

    // This is a simplified converter for the specific patterns we generate
    // A full implementation would need a proper SMT-LIB parser
    narseseFormula = convertSMTLIBToNarsese(narseseFormula);

    return termInterner.parse(narseseFormula);
  } catch {
    return null;
  }
}

/** Convert SMT-LIB prefix notation to Narsese infix notation. */
function convertSMTLIBToNarsese(smtlib: string): string {
  // Handle nested expressions recursively
  // This is a simplified converter for our specific output format

  // First, handle the simplest case: just a constant
  if (/^\w+$/.test(smtlib.trim())) {
    return smtlib.trim();
  }

  // Parse the SMT-LIB expression
  const parsed = parseSMTLIBExpr(smtlib.trim());
  if (!parsed) return smtlib;

  return formatNarseseFromAST(parsed);
}

interface SMTLIBExpr {
  type: 'const' | 'var' | 'app';
  name?: string;
  op?: string;
  args?: SMTLIBExpr[];
}

/** Parse a simple SMT-LIB expression. */
function parseSMTLIBExpr(input: string): SMTLIBExpr | null {
  const trimmed = input.trim();

  // Constant or variable
  if (/^\w+$/.test(trimmed)) {
    return { type: 'const', name: trimmed };
  }

  // Parenthesized expression: (op arg1 arg2 ...)
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    const content = trimmed.slice(1, -1).trim();
    const tokens = tokenizeSMTLIB(content);
    if (tokens.length === 0) return null;

    const op = tokens[0]!;
    const args = tokens
      .slice(1)
      .map(parseSMTLIBExpr)
      .filter((a): a is SMTLIBExpr => a !== null);

    return { type: 'app', op, args };
  }

  return null;
}

/** Tokenize SMT-LIB content (split by whitespace, respecting parentheses). */
function tokenizeSMTLIB(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let depth = 0;

  for (const ch of input) {
    if (ch === '(') {
      if (depth === 0 && current.trim()) {
        tokens.push(current.trim());
        current = '';
      }
      depth++;
      current += ch;
    } else if (ch === ')') {
      depth--;
      current += ch;
      if (depth === 0) {
        tokens.push(current.trim());
        current = '';
      }
    } else if (/\s/.test(ch) && depth === 0) {
      if (current.trim()) {
        tokens.push(current.trim());
        current = '';
      }
    } else {
      current += ch;
    }
  }

  if (current.trim()) {
    tokens.push(current.trim());
  }

  return tokens;
}

/** Format Narsese from parsed SMT-LIB AST. */
function formatNarseseFromAST(expr: SMTLIBExpr): string {
  if (expr.type === 'const' || expr.type === 'var') {
    return expr.name ?? '';
  }

  if (expr.type === 'app' && expr.op && expr.args) {
    const opMap: Record<string, string> = {
      '=>': '-->',
      '=': '<->',
      and: '&',
      or: '|',
      not: '~',
    };

    const narseseOp = opMap[expr.op] ?? expr.op;
    const formattedArgs = expr.args.map(formatNarseseFromAST);

    if (expr.op === 'not' && formattedArgs.length === 1) {
      return `~${formattedArgs[0]!}`;
    }

    if (formattedArgs.length === 2) {
      return `(${formattedArgs[0]!} ${narseseOp} ${formattedArgs[1]!})`;
    }

    if (formattedArgs.length > 2) {
      // For n-ary ops like and/or, chain them
      return `(${formattedArgs.join(` ${narseseOp} `)})`;
    }

    return formattedArgs[0] ?? '';
  }

  return '';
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

/** All available codecs. */
export const CODECS = {
  narsese: NARSESE_CODEC,
  json: JSON_CODEC,
  tptp: TPTP_CODEC,
  smtlib: SMTLIB_CODEC,
  dimacs: DIMACS_CODEC,
} as const;

/** Get codec by name. */
export function getCodec(name: keyof typeof CODECS): NalCodec {
  return CODECS[name];
}

/** Test round-trip property for a codec. */
export function testRoundTrip(
  codec: NalCodec,
  beliefs: readonly Belief[]
): { passed: number; failed: number; errors: string[] } {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const belief of beliefs) {
    try {
      const encoded = codec.encode(belief);
      const decoded = codec.decode(encoded);

      if (!decoded) {
        failed++;
        errors.push(`Decode returned null for ${codec.name}: ${encoded}`);
        continue;
      }

      // Check term equality (interned)
      const termEqual = belief.term === decoded.term;
      // Check truth equality within epsilon
      const truthEqual =
        Math.abs(belief.truth.f - decoded.truth.f) < 1e-9 &&
        Math.abs(belief.truth.c - decoded.truth.c) < 1e-9;

      if (termEqual && truthEqual) {
        passed++;
      } else {
        failed++;
        errors.push(
          `Round-trip mismatch for ${codec.name}: termEqual=${termEqual}, truthEqual=${truthEqual}`
        );
      }
    } catch (e) {
      failed++;
      errors.push(`Round-trip error for ${codec.name}: ${e}`);
    }
  }

  return { passed, failed, errors };
}

/** Test all codecs round-trip. */
export function testAllCodecs(
  beliefs: readonly Belief[]
): Record<string, { passed: number; failed: number; errors: string[] }> {
  const results: Record<string, { passed: number; failed: number; errors: string[] }> = {};

  for (const [name, codec] of Object.entries(CODECS)) {
    if (name === 'dimacs') continue; // DIMACS doesn't support full round-trip
    results[name] = testRoundTrip(codec, beliefs);
  }

  return results;
}
