import { AtomKind, atomToString, expr, num, str, sym, varr } from '@senars/metta/types/ast';
import { describe, expect, it } from 'vitest';

describe('MeTTa atom formatting', () => {
  it('formats every atom kind consistently', () => {
    expect(atomToString(sym('bird'))).toBe('bird');
    expect(atomToString(varr('x'))).toBe('$x');
    expect(atomToString(num(42))).toBe('42');
    expect(atomToString(str('hello'))).toBe('"hello"');
    expect(atomToString(expr(sym('+'), num(2), num(3)))).toBe('(+ 2 3)');
    expect(
      atomToString({ kind: AtomKind.Grounded, op: 'add', args: [num(1), num(2)] })
    ).toBe('{add}');
  });
});
