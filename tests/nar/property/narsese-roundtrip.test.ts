import { readFileSync } from 'node:fs';
import type { OperatorKey, Term } from '@senars/terms';
import { OPERATORS, serializeTerm, TermBuilder, termsEqual } from '@senars/terms';
import { termParser } from '@senars/terms/impls/parser-peggy';
import * as fc from 'fast-check';

/** Parser-safe atom names (Narsese atoms: letters/digits, no reserved chars). */
const atomNameArb = fc
  .string({ minLength: 1, maxLength: 8 })
  .filter((s) => /^[a-zA-Z][a-zA-Z0-9]*$/.test(s));

const atomArb = atomNameArb.map((s) => TermBuilder.atom(s)!);

/**
 * Generator bounds. Two levels of nesting and three members: past that the
 * property stops being about canonical form and starts being about the
 * parser's stack, so the cap is named rather than discovered.
 */
const MAX_DEPTH = 2;
const MAX_ARITY = 3;

/** Kinds that take one argument whatever their declared arity. */
const UNARY_KINDS = new Set<OperatorKey>(['negation', 'setExt', 'setInt']);

/**
 * Every kind that can sit at a nested node of each arity, read off the
 * operator table: a fixed-arity kind answers only for its declared arity,
 * a variadic kind for every arity from 2 to {@link MAX_ARITY} (a one-member
 * variadic folds to its member, so it cannot witness its own kind).
 * The previous hand map was keyed by arity alone and kept only the last
 * kind written per arity, so nested nodes were only ever products and
 * intension sets while the comment claimed otherwise (TODO17 S5).
 */
const KINDS_BY_ARITY = ((): Map<number, OperatorKey[]> => {
  const byArity = new Map<number, OperatorKey[]>();
  const push = (arity: number, kind: OperatorKey): void => {
    byArity.set(arity, [...(byArity.get(arity) ?? []), kind]);
  };
  for (const kind of Object.keys(OPERATORS) as OperatorKey[]) {
    const op = OPERATORS[kind];
    if (op.nary) for (let arity = 2; arity <= MAX_ARITY; arity++) push(arity, kind);
    else push(op.arity, kind);
  }
  return byArity;
})();

/**
 * Atoms at the leaves and compounds above them, two levels deep.
 *
 * This used to be atoms only, and that was the gate's blind spot: a failure that
 * needs a compound to reach it cannot be seen by a generator that never builds
 * one. With atomic arguments no product ever held a statement, so the printed
 * form of an operation with more than one argument was never tried at all.
 *
 * It is capped at two levels for the reason it was once capped at one: that is
 * where the property stops being about canonical form and starts being about
 * the parser's stack. The cap is named rather than discovered, and it is no
 * longer hiding a hole — a three-member conjunction now serialises to the
 * prefix form `(&,a,b,c)` and reads back, which is what made arity 3 worth
 * generating at all.
 */
const nestedAt = (depth: number): fc.Arbitrary<Term> =>
  depth === 0
    ? atomArb
    : fc
        .integer({ min: 1, max: MAX_ARITY })
        .chain((arity) =>
          fc.tuple(
            fc.constantFrom(...(KINDS_BY_ARITY.get(arity) ?? [])),
            fc.array(nestedAt(depth - 1), { minLength: arity, maxLength: arity })
          )
        )
        .map(([kind, args]) => TermBuilder.compound(kind, args));

const nestedArb: fc.Arbitrary<Term> = nestedAt(MAX_DEPTH);

/**
 * One arbitrary per kind `OPERATORS` declares. It used to be a hand-written list
 * of the five kinds that round-tripped, which is why six kinds nobody noticed
 * could not be read back from their own output — the generator was the bug.
 */
const KIND_ARBS = new Map<OperatorKey, fc.Arbitrary<Term>>(
  (Object.keys(OPERATORS) as OperatorKey[]).map((kind) => [
    kind,
    fc
      .constant(UNARY_KINDS.has(kind) ? 1 : Math.max(OPERATORS[kind].arity, 2))
      .chain((arity) => fc.array(nestedArb, { minLength: arity, maxLength: arity }))
      .map((args) => TermBuilder.compound(kind, args)),
  ])
);

const termArb: fc.Arbitrary<Term> = nestedArb;

describe('Narsese round-trip (property)', () => {
  it.each([...KIND_ARBS.keys()])('%s reads back as itself', (kind) => {
    fc.assert(
      fc.property(KIND_ARBS.get(kind)!, (t) => {
        const serialized = serializeTerm(t);
        const reparsed = termParser.parse(serialized);
        expect(serializeTerm(reparsed)).toBe(serialized);
        // The builder canonicalises before serialisation (dedupe, fold,
        // contradiction, double-negation), so the term reaching the writer
        // may not wear the requested kind — conj(x,x) is x, and reads back
        // as x. Round-trip must preserve the canonical term, not the
        // pre-canonical request (TODO17 S5, seed-201 counterexample).
        expect(reparsed.kind).toBe(t.kind);
      }),
      { numRuns: 50 }
    );
  });

  it('every term round-trips, nested compounds included', () => {
    fc.assert(
      fc.property(termArb, (t) => {
        const serialized = serializeTerm(t);
        expect(termsEqual(t, termParser.parse(serialized))).toBe(true);
      }),
      { numRuns: 200 }
    );
  });

  it('the grammar names no kind the operator table lacks', () => {
    const grammar = readFileSync(
      new URL('../../../packages/terms/src/narsese.peggy', import.meta.url),
      'utf8'
    );
    const mapped = [...grammar.matchAll(/'[^']+'\s*:\s*'([^']+)'/g)].map(([, kind]) => kind);
    expect(mapped.length).toBeGreaterThan(0);
    for (const kind of mapped) expect(OPERATORS).toHaveProperty(kind as OperatorKey);
  });

  it('serialization is deterministic', () => {
    fc.assert(
      fc.property(termArb, (t) => {
        expect(serializeTerm(t)).toBe(serializeTerm(t));
      }),
      { numRuns: 100 }
    );
  });

  // Seed-201 counterexample, pinned: duplicate arguments dedupe under
  // canonicalisation and the one-member conjunction folds to its member,
  // so the canonical term is a setInt wearing no conjunction kind at all.
  it('duplicate-arg conjunction canonicalises to its member and reads back', () => {
    const member = TermBuilder.setInt(TermBuilder.atom('a'));
    const t = TermBuilder.conjunction(member, member);
    expect(t.kind).toBe('setInt');

    const reparsed = termParser.parse(serializeTerm(t));
    expect(serializeTerm(reparsed)).toBe(serializeTerm(t));
    expect(reparsed.kind).toBe(t.kind);
  });
});
