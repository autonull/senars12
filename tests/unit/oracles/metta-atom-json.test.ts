/**
 * MeTTa atom JSON conversion — shared AtomKind-driven seam used by the oracle.
 */
import { AtomKind, atomToJson, expr, num, str, sym, varr } from '@senars/metta/types/ast';
import { createMettaOracle } from '@senars/oracles/engines/metta';
import { describe, expect, it } from 'vitest';

describe('MeTTa atom JSON conversion', () => {
  it('maps every atom kind by AtomKind, not numeric case order', () => {
    expect(atomToJson(sym('bird'))).toEqual({ kind: 'symbol', value: 'bird' });
    expect(atomToJson(varr('x'))).toEqual({ kind: 'variable', name: 'x' });
    expect(atomToJson(num(42))).toEqual({ kind: 'number', value: 42 });
    expect(atomToJson(str('hello'))).toEqual({ kind: 'string', value: 'hello' });
    expect(atomToJson(expr(sym('+'), num(2), num(3)))).toEqual({
      kind: 'expression',
      operator: { kind: 'symbol', value: '+' },
      args: [
        { kind: 'number', value: 2 },
        { kind: 'number', value: 3 },
      ],
    });
    expect(
      atomToJson({ kind: AtomKind.Grounded, op: 'add', args: [num(1), num(2)] })
    ).toEqual({
      kind: 'grounded',
      op: 'add',
      args: [
        { kind: 'number', value: 1 },
        { kind: 'number', value: 2 },
      ],
    });
  });

  it('recurses through nested expressions', () => {
    expect(atomToJson(expr(sym('propose'), expr(sym('do'), sym('a')), num(0.8)))).toEqual({
      kind: 'expression',
      operator: { kind: 'symbol', value: 'propose' },
      args: [
        {
          kind: 'expression',
          operator: { kind: 'symbol', value: 'do' },
          args: [{ kind: 'symbol', value: 'a' }],
        },
        { kind: 'number', value: 0.8 },
      ],
    });
  });

  it('serializes evaluated MeTTa oracle results', async () => {
    const oracle = createMettaOracle();
    const output = await oracle.call({
      operation: 'engine.metta',
      args: ['(+ 2 3)'],
    });
    expect(output.value.success).toBe(true);
    expect(output.value.results).toEqual([{ kind: 'number', value: 5 }]);
  });
});
