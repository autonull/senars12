import { extractExpression } from '@senars/util/text';
import { describe, expect, it } from 'vitest';

describe('extractExpression (bounded computable stimulus)', () => {
  it('keeps the single-op digit and word forms', () => {
    expect(extractExpression('What is 2+2?')).toEqual({ operands: ['2', '2'], operators: ['+'] });
    expect(extractExpression('What is seventeen plus twenty-five?')).toEqual({
      operands: ['17', '25'],
      operators: ['+'],
    });
    expect(extractExpression('What is 17 times 25?')).toEqual({
      operands: ['17', '25'],
      operators: ['*'],
    });
    expect(extractExpression('twenty divided by four')).toEqual({
      operands: ['20', '4'],
      operators: ['/'],
    });
    expect(extractExpression('seventeen + 25')).toEqual({
      operands: ['17', '25'],
      operators: ['+'],
    });
  });

  it('reads chained operations (2-4 operands)', () => {
    expect(extractExpression('What is 2+3*4?')).toEqual({
      operands: ['2', '3', '4'],
      operators: ['+', '*'],
    });
    expect(extractExpression('seventeen plus twenty-five minus five')).toEqual({
      operands: ['17', '25', '5'],
      operators: ['+', '-'],
    });
    expect(extractExpression('10 - 3 - 2')).toEqual({
      operands: ['10', '3', '2'],
      operators: ['-', '-'],
    });
    expect(extractExpression('1+2+3+4+5')).toEqual({
      operands: ['1', '2', '3', '4'],
      operators: ['+', '+', '+'],
    });
  });

  it('reads hundreds in words', () => {
    expect(extractExpression('one hundred plus five')).toEqual({
      operands: ['100', '5'],
      operators: ['+'],
    });
    expect(extractExpression('one hundred twenty-three plus forty-five')).toEqual({
      operands: ['123', '45'],
      operators: ['+'],
    });
    expect(extractExpression('a hundred plus five')).toEqual({
      operands: ['100', '5'],
      operators: ['+'],
    });
    expect(extractExpression('two hundred and five minus five')).toEqual({
      operands: ['205', '5'],
      operators: ['-'],
    });
  });

  it('folds a leading or post-operator minus into its operand', () => {
    expect(extractExpression('-5+3')).toEqual({ operands: ['-5', '3'], operators: ['+'] });
    expect(extractExpression('5 * -3')).toEqual({ operands: ['5', '-3'], operators: ['*'] });
  });

  it('returns only the first expression', () => {
    expect(extractExpression('is 2+2 the same as 3+3?')).toEqual({
      operands: ['2', '2'],
      operators: ['+'],
    });
  });

  it('rejects non-arithmetic and date-like digit chains', () => {
    expect(extractExpression('Find customer 1024.')).toBeNull();
    expect(extractExpression('released 2026-12-11 today')).toBeNull();
    expect(extractExpression('no numbers here')).toBeNull();
  });
});
