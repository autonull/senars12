import { extractExpression } from '@senars/util/text';
import { describe, expect, it } from 'vitest';

const leaf = (value: string) => ({ value });
const bin = (operator: string, lhs: unknown, rhs: unknown) => ({ operator, lhs, rhs });

describe('extractExpression (bounded computable stimulus)', () => {
  it('keeps the single-op digit and word forms', () => {
    expect(extractExpression('What is 2+2?')).toEqual(bin('+', leaf('2'), leaf('2')));
    expect(extractExpression('What is seventeen plus twenty-five?')).toEqual(
      bin('+', leaf('17'), leaf('25'))
    );
    expect(extractExpression('What is 17 times 25?')).toEqual(bin('*', leaf('17'), leaf('25')));
    expect(extractExpression('twenty divided by four')).toEqual(bin('/', leaf('20'), leaf('4')));
    expect(extractExpression('seventeen + 25')).toEqual(bin('+', leaf('17'), leaf('25')));
  });

  it('reads chained operations with precedence (2-4 operands)', () => {
    expect(extractExpression('What is 2+3*4?')).toEqual(
      bin('+', leaf('2'), bin('*', leaf('3'), leaf('4')))
    );
    expect(extractExpression('seventeen plus twenty-five minus five')).toEqual(
      bin('-', bin('+', leaf('17'), leaf('25')), leaf('5'))
    );
    expect(extractExpression('10 - 3 - 2')).toEqual(
      bin('-', bin('-', leaf('10'), leaf('3')), leaf('2'))
    );
    expect(extractExpression('1+2+3+4+5')).toEqual(
      bin('+', bin('+', bin('+', leaf('1'), leaf('2')), leaf('3')), leaf('4'))
    );
  });

  it('honours brackets over precedence', () => {
    expect(extractExpression('What is (2+3)*4?')).toEqual(
      bin('*', bin('+', leaf('2'), leaf('3')), leaf('4'))
    );
    expect(extractExpression('What is ((2+3))?')).toEqual(bin('+', leaf('2'), leaf('3')));
  });

  it('reads percent-of as a proportion, never as remainder', () => {
    expect(extractExpression('What is 15% of 200?')).toEqual(
      bin('/', bin('*', leaf('15'), leaf('200')), leaf('100'))
    );
    expect(extractExpression('What is 15% of (200+50)?')).toEqual(
      bin('/', bin('*', leaf('15'), bin('+', leaf('200'), leaf('50'))), leaf('100'))
    );
  });

  it('reads thousand separators in digits', () => {
    expect(extractExpression('What is 1,000 + 5?')).toEqual(bin('+', leaf('1000'), leaf('5')));
    expect(extractExpression('1,234,567 * 2')).toEqual(bin('*', leaf('1234567'), leaf('2')));
  });

  it('reads hundreds in words', () => {
    expect(extractExpression('one hundred plus five')).toEqual(bin('+', leaf('100'), leaf('5')));
    expect(extractExpression('one hundred twenty-three plus forty-five')).toEqual(
      bin('+', leaf('123'), leaf('45'))
    );
    expect(extractExpression('a hundred plus five')).toEqual(bin('+', leaf('100'), leaf('5')));
    expect(extractExpression('two hundred and five minus five')).toEqual(
      bin('-', leaf('205'), leaf('5'))
    );
  });

  it('folds a leading or post-operator minus into its operand', () => {
    expect(extractExpression('-5+3')).toEqual(bin('+', leaf('-5'), leaf('3')));
    expect(extractExpression('5 * -3')).toEqual(bin('*', leaf('5'), leaf('-3')));
  });

  it('returns only the first expression', () => {
    expect(extractExpression('is 2+2 the same as 3+3?')).toEqual(bin('+', leaf('2'), leaf('2')));
  });

  it('rejects non-arithmetic and date-like digit chains', () => {
    expect(extractExpression('Find customer 1024.')).toBeNull();
    expect(extractExpression('released 2026-12-11 today')).toBeNull();
    expect(extractExpression('no numbers here')).toBeNull();
  });
});
