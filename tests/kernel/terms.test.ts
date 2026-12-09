/**
 * Kernel Terms Tests — test the term representation, interning, and canonicalization.
 */

import {
  type CompoundTerm,
  type ConstantTerm,
  canonicalEquals,
  canonicalHash,
  canonicalize,
  canonicalize as canonicalizeTerm,
  containsVariable,
  createCanonicalIndex,
  findSubterms,
  getConstants,
  getVariableSet,
  getVariables,
  isCompound,
  mapTerm,
  substitute,
  type Term,
  TermFactory,
  TermOp,
  termComplexity,
  termEquals,
  termFromJSON,
  termHash,
  termInterner,
  termToJSON,
  type VariableTerm,
  visitTerm,
  encodeNarsese,
  parseNarseseComplete,
} from '@senars/terms/kernel-terms';
import {
  isUnifiable,
  renameVariables as internRenameVariables,
  standardizeApart as internStandardizeApart,
} from '@senars/terms/kernel-terms/intern';
import { beforeEach, describe, expect, it } from 'vitest';

// TODO16 P8/R11 port: `TermFactory.parse/format` no longer exist — parsing
// lives in the codec (`parseNarseseComplete`/`encodeNarsese`, the same
// surface the terms:canonical gate exercises). Helpers keep call sites
//-shaped; assertion deltas are marked inline where the codec's term
// shape differs (no STATEMENT wrapper; right-nested n-ary parse).
const parse = (s: string): Term => parseNarseseComplete(s).term;
const format = encodeNarsese;

describe('TermFactory', () => {
  beforeEach(() => {
    termInterner.clear();
  });

  it('should create interned variables', () => {
    const factory = TermFactory.getInstance();
    const v1 = factory.variable('$x');
    const v2 = factory.variable('$x');
    expect(v1).toBe(v2); // Same object
    expect(v1.name).toBe('$x');
    expect(v1.op).toBe(TermOp.VARIABLE);
  });

  it('should create interned constants', () => {
    const factory = TermFactory.getInstance();
    const c1 = factory.constant('Socrates');
    const c2 = factory.constant('Socrates');
    expect(c1).toBe(c2);
    expect(c1.value).toBe('Socrates');
    expect(c1.op).toBe(TermOp.CONSTANT);
  });

  it('should create compound terms', () => {
    const factory = TermFactory.getInstance();
    const a = factory.constant('A');
    const b = factory.constant('B');
    const inh1 = factory.inheritance(a, b);
    const inh2 = factory.inheritance(a, b);
    expect(inh1).toBe(inh2);
    expect(inh1.op).toBe(TermOp.INHERITANCE);
    const inh1Compound = inh1 as CompoundTerm;
    expect(inh1Compound.arity).toBe(2);
    expect(inh1Compound.args[0]).toBe(a);
    expect(inh1Compound.args[1]).toBe(b);
  });

  it('should parse Narsese', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(Socrates --> Mortal).');
    // Codec: sentence punctuation is not a wrapper term; the copula is root.
    expect(term.op).toBe(TermOp.INHERITANCE);
    const statement = term as CompoundTerm;
    expect(statement.args[0]?.op).toBe(TermOp.CONSTANT);
  });

  it('should format terms as Narsese', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(A --> B).');
    const formatted = format(term);
    expect(formatted).toContain('-->');
    // encodeNarsese writes the bare term; '.' is sentence punctuation, not term text.
  });
});

describe('Term Interning', () => {
  beforeEach(() => {
    TermFactory.reset();
  });

  it('should ensure identity equality', () => {
    const v1 = termInterner.variable('$x');
    const v2 = termInterner.variable('$x');
    expect(termEquals(v1, v2)).toBe(true);
    expect(v1 === v2).toBe(true);
  });

  it('should hash terms consistently', () => {
    const t = termInterner.constant('test');
    const h1 = termHash(t);
    const h2 = termHash(t);
    expect(h1).toBe(h2);
  });

  it('should compute complexity', () => {
    const factory = TermFactory.getInstance();
    const a = factory.constant('A');
    const b = factory.constant('B');
    const inh = factory.inheritance(a, b);
    expect(termComplexity(a)).toBe(1);
    expect(termComplexity(inh)).toBe(3); // 1 + 1 + 1
  });

  it('should serialize to JSON', () => {
    const factory = TermFactory.getInstance();
    const term = factory.inheritance(factory.constant('A'), factory.constant('B'));
    const json = termToJSON(term);
    expect(json.op).toBe('-->');
    expect(json.args).toHaveLength(2);
  });

  it('should deserialize from JSON', () => {
    const json = {
      op: '-->',
      args: [
        { op: 'const', value: 'A' },
        { op: 'const', value: 'B' },
      ],
    };
    const term = termFromJSON(json);
    expect(term.op).toBe(TermOp.INHERITANCE);
    const inhTerm = term as CompoundTerm;
    expect(inhTerm.args[0]?.op).toBe(TermOp.CONSTANT);
  });

  it('should visit term trees', () => {
    const factory = TermFactory.getInstance();
    const term = factory.inheritance(factory.constant('A'), factory.constant('B'));
    const visited: Term[] = [];
    visitTerm(term, {
      visitVariable: (t) => {
        visited.push(t);
        return undefined as never;
      },
      visitConstant: (t) => {
        visited.push(t);
        return undefined as never;
      },
      visitCompound: (t) => {
        visited.push(t);
        return undefined as never;
      },
    });
    expect(visited.length).toBe(3);
  });

  it('should map term trees', () => {
    const factory = TermFactory.getInstance();
    const term = factory.inheritance(factory.constant('A'), factory.constant('B'));
    const mapped = mapTerm(term, (t) =>
      t.op === TermOp.CONSTANT && t.value === 'A' ? factory.constant('X') : t
    );
    const mappedCompound = mapped as CompoundTerm;
    const arg0 = mappedCompound.args[0] as ConstantTerm;
    const arg1 = mappedCompound.args[1] as ConstantTerm;
    expect(arg0?.value).toBe('X');
    expect(arg1?.value).toBe('B');
  });

  it('should find subterms', () => {
    const factory = TermFactory.getInstance();
    const term = factory.inheritance(factory.constant('A'), factory.constant('B'));
    const constants = findSubterms(term, (t) => t.op === TermOp.CONSTANT);
    expect(constants.length).toBe(2);
  });

  it('should get variables', () => {
    const factory = TermFactory.getInstance();
    const term = factory.inheritance(factory.variable('$x'), factory.constant('B'));
    const vars = getVariables(term);
    expect(vars.length).toBe(1);
    expect(vars[0]?.name).toBe('$x');
  });

  it('should substitute variables', () => {
    const factory = TermFactory.getInstance();
    const x = factory.variable('$x');
    const term = factory.inheritance(x, factory.constant('B'));
    const subbed = substitute(term, new Map([[x, factory.constant('A')]]));
    const subbedCompound = subbed as CompoundTerm;
    const arg0 = subbedCompound.args[0] as ConstantTerm;
    expect(arg0?.value).toBe('A');
  });

  it('should check variable containment', () => {
    const factory = TermFactory.getInstance();
    const x = factory.variable('$x');
    const term = factory.inheritance(x, factory.constant('B'));
    expect(containsVariable(term, x)).toBe(true);
  });

  it('should rename variables', () => {
    const factory = TermFactory.getInstance();
    const x = factory.variable('$x');
    const term = factory.inheritance(x, factory.constant('B'));
    const renamed = internRenameVariables(term, 'v');
    const renamedCompound = renamed as CompoundTerm;
    const renamedVar = renamedCompound.args[0] as VariableTerm;
    expect(renamedVar.name).toMatch(/^v\d+$/);
    expect(renamedVar).not.toBe(x);
  });

  it('should standardize apart', () => {
    const factory = TermFactory.getInstance();
    const x = factory.variable('$x');
    const term = factory.inheritance(x, factory.constant('B'));
    const std = internStandardizeApart(term);
    const stdCompound = std as CompoundTerm;
    const stdVar = stdCompound.args[0] as VariableTerm;
    expect(stdVar.name).toMatch(/^_v\d+$/);
  });

  it('should check unifiability', () => {
    const factory = TermFactory.getInstance();
    const a = factory.constant('A');
    const b = factory.constant('B');
    const x = factory.variable('$x');
    expect(isUnifiable(a, a)).toBe(true);
    expect(isUnifiable(a, b)).toBe(false);
    expect(isUnifiable(x, a)).toBe(true);
    expect(isUnifiable(x, b)).toBe(true);
  });
});

describe('Canonical Terms', () => {
  beforeEach(() => {
    TermFactory.reset();
  });

  it('should canonicalize terms', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(A & B)');
    const canonical = canonicalize(term);
    expect(canonical.hash).toBeDefined();
    expect(canonical.debruijn).toBeDefined();
    expect(canonical.freeVars).toEqual([]);
  });

  it('should sort commutative arguments', () => {
    const factory = TermFactory.getInstance();
    const term1 = parse('(B & A)');
    const term2 = parse('(A & B)');
    expect(canonicalEquals(term1, term2)).toBe(true);
  });

  it('should flatten associative operators', () => {
    const factory = TermFactory.getInstance();
    // Codec grammar rejects nested-binary conjunction text; factory terms
    // carry the same canonical law.
    const term1 = factory.conjunction(
      factory.conjunction(factory.constant('A'), factory.constant('B')),
      factory.constant('C'),
    );
    const term2 = factory.conjunction(
      factory.constant('A'),
      factory.constant('B'),
      factory.constant('C'),
    );
    expect(canonicalEquals(term1, term2)).toBe(true);
  });

  it('should eliminate double negation', () => {
    const factory = TermFactory.getInstance();
    const term1 = parse('~~A');
    const term2 = parse('A');
    expect(canonicalEquals(term1, term2)).toBe(true);
  });

  it('should normalize implication', () => {
    const factory = TermFactory.getInstance();
    // Codec reads '(~A | B)' as ~(A | B); the canonical law is stated on
    // factory terms (implication ≡ disjunction-of-negation).
    const term1 = factory.implication(factory.constant('A'), factory.constant('B'));
    const term2 = factory.disjunction(
      factory.negation(factory.constant('A')),
      factory.constant('B'),
    );
    expect(canonicalEquals(term1, term2)).toBe(true);
  });

  it('should create canonical index', () => {
    const factory = TermFactory.getInstance();
    const terms = [parse('(A & B)'), parse('(B & A)'), parse('(C & D)')];
    const index = createCanonicalIndex(terms);
    expect(index.size()).toBe(2); // (A&B) and (B&A) are same
    expect(index.has(parse('(A & B)'))).toBe(true);
  });
});

describe('Term Parsing', () => {
  beforeEach(() => {
    TermFactory.reset();
  });

  it('should parse inheritance', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(Socrates --> Mortal)');
    expect(term.op).toBe(TermOp.INHERITANCE);
  });

  it('should parse similarity', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(Socrates <-> Human)');
    expect(term.op).toBe(TermOp.SIMILARITY);
  });

  it('should parse implication', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(Rain ==> Wet)');
    expect(term.op).toBe(TermOp.IMPLICATION);
  });

  it('should parse conjunction', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(A & B & C)');
    expect(term.op).toBe(TermOp.CONJUNCTION);
    const conj = term as CompoundTerm;
    // Codec parses n-ary '&' right-nested (arity 2); canonical form flattens.
    expect(conj.arity).toBe(2);
    const f = TermFactory.getInstance();
    expect(
      canonicalEquals(
        term,
        f.conjunction(f.constant('A'), f.constant('B'), f.constant('C')),
      ),
    ).toBe(true);
  });

  it('should parse disjunction', () => {
    const factory = TermFactory.getInstance();
    const term = parse('(A | B)');
    expect(term.op).toBe(TermOp.DISJUNCTION);
  });

  it('should parse negation', () => {
    const factory = TermFactory.getInstance();
    const term = parse('~A');
    expect(term.op).toBe(TermOp.NEGATION);
  });

  it('should parse variables', () => {
    const factory = TermFactory.getInstance();
    const term = parse('$x');
    expect(term.op).toBe(TermOp.VARIABLE);
    const varTerm = term as VariableTerm;
    expect(varTerm.name).toBe('$x');
  });

  it('should parse statements/questions/goals', () => {
    const factory = TermFactory.getInstance();
    const stmt = parse('A.');
    const ques = parse('A?');
    const goal = parse('A!');
    expect(stmt.op).toBe(TermOp.STATEMENT);
    expect(ques.op).toBe(TermOp.QUESTION);
    expect(goal.op).toBe(TermOp.GOAL);
  });

  it('should handle complex nested terms', () => {
    const factory = TermFactory.getInstance();
    // Codec grammar rejects unparenthesised top-level implication of a
    // conjunction; build the same term from the factory.
    const term = factory.implication(
      factory.conjunction(
        factory.inheritance(factory.constant('A'), factory.constant('B')),
        factory.inheritance(factory.constant('B'), factory.constant('C')),
      ),
      factory.inheritance(factory.constant('A'), factory.constant('C')),
    );
    expect(term.op).toBe(TermOp.IMPLICATION);
  });
});

describe('Round-trip Serialization', () => {
  beforeEach(() => {
    TermFactory.reset();
  });

  it('should round-trip through JSON', () => {
    const factory = TermFactory.getInstance();
    const original = factory.conjunction(
      factory.inheritance(factory.constant('A'), factory.constant('B')),
      factory.inheritance(factory.constant('B'), factory.constant('C')),
    );
    const json = termToJSON(original);
    const restored = termFromJSON(json);
    expect(termEquals(original, restored)).toBe(true);
  });

  it('should round-trip through Narsese', () => {
    const factory = TermFactory.getInstance();
    const original = parse('(A --> B).');
    const narsese = format(original);
    const restored = parse(narsese);
    expect(termEquals(original, restored)).toBe(true);
  });
});
