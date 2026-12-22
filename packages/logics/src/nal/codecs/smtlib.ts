/**
 * SMT-LIB codec and term conversion.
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
      stamp: emptyStamp(),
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
