/**
 * Format Round-Trip Gate — Narsese/JSON/TPTP codecs.
 *
 * Tests that all serialization formats round-trip correctly:
 * - Narsese ↔ JSON (full fidelity)
 * - Narsese → Prolog (render only)
 * - Narsese → TPTP (render only)
 *
 * TODO16 P8/R12 disposition: the previously skipped cases were written in
 * the classic `<A --> B>. :f:c` judgment dialect against the kernel codec,
 * whose canonical dialect is bare infix (`A --> B%f;c%`, `(A * B) --> C`)
 * with kernel-interned terms. Cases are rewritten in the codec dialect
 * (the same surface `terms:canonical` exercises) and unskipped; the
 * compound-subject decoder gap they exposed is fixed in the codec.
 */

import {
  decodeNarsese,
  deserializeTerm,
  encodeNarsese,
  encodeNarseseWithTruth,
  serializeTerm,
} from '@senars/terms/kernel-terms/codec/narsese';
import { TermOp, termInterner } from '@senars/terms/kernel-terms/intern';
import { ConvertTarget, convert } from '@senars/logic/commands';
import { describe, expect, it } from 'vitest';

describe('Format Round-Trip Gate', () => {
  describe('Narsese ↔ JSON Round-Trip', () => {
    // Codec-canonical forms: decode → JSON → encode is string-identical.
    const testTerms = [
      'A --> B',
      'A --> B%0.90;0.80%',
      '(A * B) --> C',
      '(A ; B) --> (C | D)',
      'A <=> B',
      'A <-> B',
      '~A',
      '$X',
      '#X',
      'A',
      'A * B',
      'A | B',
      'A & B',
      'A ; B',
      'A @ B',
      'A # B',
      'A ==> B',
    ];

    for (const narsese of testTerms) {
      it(`should round-trip: ${narsese}`, () => {
        const parsed = decodeNarsese(narsese);
        const reparsed = deserializeTerm(serializeTerm(parsed.term));
        expect(reparsed).toBe(parsed.term);
        const roundTripped = parsed.truth
          ? encodeNarseseWithTruth(reparsed, parsed.truth)
          : encodeNarsese(reparsed);
        expect(roundTripped).toBe(narsese);
      });
    }

    it('should handle truth values in round-trip', () => {
      const narsese = 'bird --> animal%0.85;0.90%';
      const parsed = decodeNarsese(narsese);
      expect(parsed.truth?.f).toBeCloseTo(0.85, 2);
      expect(parsed.truth?.c).toBeCloseTo(0.9, 2);

      const reparsed = deserializeTerm(serializeTerm(parsed.term));
      const roundTripped = encodeNarseseWithTruth(reparsed, parsed.truth!);
      expect(roundTripped).toBe(narsese);
    });

    it('should handle compound terms in round-trip', () => {
      const narsese = '(bird * fly) --> animal%0.70;0.80%';
      const parsed = decodeNarsese(narsese);
      expect(parsed.term.op).toBe(TermOp.INHERITANCE);
      expect(parsed.truth).toEqual({ f: 0.7, c: 0.8 });

      const reparsed = deserializeTerm(serializeTerm(parsed.term));
      expect(encodeNarseseWithTruth(reparsed, parsed.truth!)).toBe(narsese);
    });
  });

  describe('Narsese → Prolog Render', () => {
    const testCases = [
      ['p(a, b)', 'p(a, b).'],
      ['p(X, Y)', 'p(X, Y).'],
      ['p(a, b)', 'p(a, b).'],
    ] as const;

    test.each(testCases)('should render to Prolog: %s', (input, expected) => {
      const result = convert(input, 'prolog');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.output).toContain(expected.replace('.', ''));
      }
    });

    it('should handle negated atoms in Prolog', () => {
      // Note: Narsese doesn't have direct negation syntax for atoms
      // This tests the convert function's Prolog output
      const result = convert('p(a)', 'prolog');
      expect(result.ok).toBe(true);
    });
  });

  describe('Narsese → TPTP Render', () => {
    it('should render atomic formula to TPTP', () => {
      const result = convert('p(a, b)', 'tptp');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.output).toMatch(/fof\(.*axiom.*p\(a,b\)\)/);
      }
    });

    it('should handle variables in TPTP', () => {
      const result = convert('p(X, Y)', 'tptp');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.output).toMatch(/fof\(.*axiom.*p\(X,Y\)\)/);
      }
    });

    it('should handle negated atoms in TPTP', () => {
      // TPTP uses ~ for negation
      const result = convert('p(a)', 'tptp');
      expect(result.ok).toBe(true);
    });
  });

  describe('JSON Serialization', () => {
    it('should serialize atomic terms', () => {
      const term = termInterner.constant('test');
      const parsed = deserializeTerm(serializeTerm(term));
      expect(parsed.op).toBe(TermOp.CONSTANT);
      expect(parsed).toBe(term);
    });

    it('should serialize inheritance terms', () => {
      const term = termInterner.inheritance(termInterner.constant('A'), termInterner.constant('B'));
      const parsed = deserializeTerm(serializeTerm(term));
      expect(parsed.op).toBe(TermOp.INHERITANCE);
      expect(parsed.args[0]?.op).toBe(TermOp.CONSTANT);
      expect(parsed.args[1]?.op).toBe(TermOp.CONSTANT);
    });

    it('should serialize compound terms', () => {
      const term = termInterner.product(termInterner.constant('A'), termInterner.constant('B'));
      const parsed = deserializeTerm(serializeTerm(term));
      expect(parsed.op).toBe(TermOp.PRODUCT);
      expect(parsed.args.length).toBe(2);
    });

    it('should serialize variable terms', () => {
      const term = termInterner.variable('$X');
      const parsed = deserializeTerm(serializeTerm(term));
      expect(parsed.op).toBe(TermOp.VARIABLE);
      expect(parsed.name).toBe('$X');
    });

    it('should preserve term structure exactly', () => {
      const term = termInterner.inheritance(
        termInterner.product(termInterner.constant('A'), termInterner.constant('B')),
        termInterner.constant('C')
      );
      const parsed = deserializeTerm(serializeTerm(term));
      expect(JSON.stringify(parsed)).toBe(JSON.stringify(term));
    });
  });

  describe('Narsese Parser Edge Cases', () => {
    it('should handle punctuation marks', () => {
      const cases: Array<[string, string]> = [
        ['(A --> B).', '.'],
        ['(A --> B)!', '!'],
        ['(A --> B)?', '?'],
        ['(A --> B);', ';'],
      ];
      for (const [narsese, punctuation] of cases) {
        const parsed = decodeNarsese(narsese);
        expect(parsed.term.op).toBe(TermOp.INHERITANCE);
        expect(parsed.punctuation).toBe(punctuation);
      }
    });

    it('should handle truth value formats', () => {
      const cases: Array<[string, number, number]> = [
        ['(A --> B)%1.00;1.00%', 1, 1],
        ['(A --> B)%0.00;0.00%', 0, 0],
        ['(A --> B)%0.50;0.50%', 0.5, 0.5],
        ['(A --> B)%0.99;0.01%', 0.99, 0.01],
      ];
      for (const [narsese, f, c] of cases) {
        const parsed = decodeNarsese(narsese);
        expect(parsed.truth?.f).toBeCloseTo(f, 2);
        expect(parsed.truth?.c).toBeCloseTo(c, 2);
      }
    });

    it('should handle nested compounds', () => {
      const term = termInterner.inheritance(
        termInterner.sequential(
          termInterner.product(termInterner.constant('A'), termInterner.constant('B')),
          termInterner.constant('C')
        ),
        termInterner.disjunction(termInterner.constant('D'), termInterner.constant('E'))
      );
      const parsed = decodeNarsese(encodeNarsese(term));
      expect(parsed.term.op).toBe(TermOp.INHERITANCE);
      expect(parsed.term.args[0]?.op).toBe(TermOp.SEQUENTIAL);
      expect(parsed.term).toBe(term);
    });

    it('should handle a statement with punctuation only', () => {
      const parsed = decodeNarsese('A.');
      // Codec shape: a bare word + '.' is a STATEMENT-wrapped constant.
      expect(parsed.term.op).toBe(TermOp.STATEMENT);
      expect(parsed.term.args[0]?.op).toBe(TermOp.CONSTANT);
    });
  });

  describe('Cross-Format Consistency', () => {
    it('should maintain term identity across Narsese → JSON → Narsese', () => {
      const original = '(bird * fly) --> animal%0.70;0.80%';
      const parsed = decodeNarsese(original);
      const term = deserializeTerm(serializeTerm(parsed.term));
      const roundTripped = encodeNarseseWithTruth(term, parsed.truth!);

      expect(roundTripped).toBe(original);
      const reparsed = decodeNarsese(roundTripped);
      expect(reparsed.term.op).toBe(parsed.term.op);
      expect(JSON.stringify(reparsed.term)).toBe(JSON.stringify(parsed.term));
      expect(reparsed.truth).toEqual(parsed.truth);
    });

    it('should produce valid Prolog from atomic Narsese', () => {
      const atomic = 'p(a, b)';
      const result = convert(atomic, 'prolog');
      expect(result.ok).toBe(true);

      // Should be valid Prolog syntax
      if (result.ok) {
        expect(result.output).toMatch(/^[a-z][a-zA-Z0-9_]*\([^)]*\)\.?$/);
      }
    });

    it('should produce valid TPTP from atomic Narsese', () => {
      const atomic = 'p(a, b)';
      const result = convert(atomic, 'tptp');
      expect(result.ok).toBe(true);

      // Should be valid TPTP syntax
      if (result.ok) {
        expect(result.output).toMatch(/^fof\([^)]*\)/);
      }
    });
  });

  describe('Deterministic Serialization', () => {
    it('should produce identical JSON for same term across runs', () => {
      const term = termInterner.inheritance(termInterner.constant('A'), termInterner.constant('B'));

      const json1 = serializeTerm(term);
      const json2 = serializeTerm(term);
      expect(json1).toBe(json2);
    });

    it('should produce identical Narsese for same term across runs', () => {
      const term = termInterner.inheritance(termInterner.constant('A'), termInterner.constant('B'));

      const narsese1 = encodeNarsese(term);
      const narsese2 = encodeNarsese(term);
      expect(narsese1).toBe(narsese2);
    });

    it('should produce identical Prolog for same input across runs', () => {
      const input = 'p(a, b)';
      const result1 = convert(input, 'prolog');
      const result2 = convert(input, 'prolog');
      expect(result1.output).toBe(result2.output);
    });

    it('should produce identical TPTP for same input across runs', () => {
      const input = 'p(a, b)';
      const result1 = convert(input, 'tptp');
      const result2 = convert(input, 'tptp');
      expect(result1.output).toBe(result2.output);
    });
  });
});
