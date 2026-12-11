import { extractArithmetic } from '@senars/util/text';
import { describe, expect, it } from 'vitest';

describe('extractArithmetic (bounded computable stimulus)', () => {
  it('keeps the digit form unchanged', () => {
    expect(extractArithmetic('What is 2+2?')).toEqual({ lhs: '2', operator: '+', rhs: '2' });
    expect(extractArithmetic('What is 17*25?')).toEqual({ lhs: '17', operator: '*', rhs: '25' });
  });

  it('reads word operands and word operators (everyday phrasing)', () => {
    expect(extractArithmetic('What is seventeen plus twenty-five?')).toEqual({
      lhs: '17',
      operator: '+',
      rhs: '25',
    });
    expect(extractArithmetic('What is 17 times 25?')).toEqual({
      lhs: '17',
      operator: '*',
      rhs: '25',
    });
    expect(extractArithmetic('twenty divided by four')).toEqual({
      lhs: '20',
      operator: '/',
      rhs: '4',
    });
    expect(extractArithmetic('What is ninety-nine minus 1?')).toEqual({
      lhs: '99',
      operator: '-',
      rhs: '1',
    });
  });

  it('mixes word and digit operands around a symbol operator', () => {
    expect(extractArithmetic('seventeen + 25')).toEqual({ lhs: '17', operator: '+', rhs: '25' });
  });

  it('returns only the first operation', () => {
    expect(extractArithmetic('is 2+2 the same as 3+3?')).toEqual({
      lhs: '2',
      operator: '+',
      rhs: '2',
    });
  });

  it('rejects non-arithmetic and date-like digit runs', () => {
    expect(extractArithmetic('Find customer 1024.')).toBeNull();
    expect(extractArithmetic('released 2026-12-11 today')).toBeNull();
    expect(extractArithmetic('no numbers here')).toBeNull();
  });

  it('stays bounded at 0-99 word operands (hundreds are out of scope)', () => {
    expect(extractArithmetic('one hundred plus five')).toBeNull();
  });
});
