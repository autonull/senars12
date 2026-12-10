import { normalizeNarsese, parseNarseseLenient } from '@senars/nl/normalize';
import { termParser, termsEqual, type Term } from '@senars/terms';
import { describe, expect, it } from 'vitest';

const termOf = (s: string): Term => {
  const t = termParser.parse(s);
  if (!t) throw new Error(`unparseable: ${s}`);
  return t;
};

describe('normalizeNarsese — canonical input is parse-preserving and idempotent', () => {
  const canonical = [
    '<(*, harm, self) --> good>',
    '<(*, harm, human)-->forbidden>',
    '((*,harm,self)-->good)',
    '<cat-->animal>',
    '<$x --> animal>',
    '<?x --> animal>',
    '<"big cat" --> animal>',
    '<a ==> b>',
    '<a =/> b>',
    '<a<->b>',
    '<a --> NEGATE(b)>',
    '{cat, dog}',
    '--(a --> b)',
    '(a & b)',
    '(&, a, b)',
  ];

  for (const c of canonical) {
    it(`preserves ${c}`, () => {
      const n = normalizeNarsese(c);
      expect(termsEqual(termOf(n), termOf(c))).toBe(true);
      expect(normalizeNarsese(n)).toBe(n);
    });
  }

  // TODO16 A8: unparenthesized compound subjects in statement position
  // parse to the canonical parenthesized term; the corpus above stays
  // byte-unchanged (normalize output for canonical input is identity
  // on the forms it already emitted).
  it('parses the compound-subject deviant to the canonical term', () => {
    const deviant = termOf('<a & b --> c>');
    const canonical = termOf('<(a & b) --> c>');
    expect(termsEqual(deviant, canonical)).toBe(true);
    expect(deviant.toString()).toBe(canonical.toString());
  });

  it('keeps the bare conjunction statement a conjunction', () => {
    expect(termsEqual(termOf('<a & b>'), termOf('(a & b)'))).toBe(true);
  });

  it('normalizes the deviant parse-preservingly and idempotently', () => {
    const n = normalizeNarsese('<a & b --> c>');
    expect(termsEqual(termOf(n), termOf('<(a & b) --> c>'))).toBe(true);
    expect(normalizeNarsese(n)).toBe(n);
  });

  it('does not flatten relation subjects into atoms', () => {
    expect(normalizeNarsese('<(*, harm, self) --> good>')).not.toContain('_harm');
    expect(termOf(normalizeNarsese('<(*, harm, self) --> good>')).toString()).toBe(
      '((*,harm,self)-->good)'
    );
  });

  it('preserves sentence punctuation and truth values', () => {
    const raw = '<cat --> animal>. %1.0;0.9%';
    const normalized = normalizeNarsese(raw);
    expect(normalized).toBe('<cat --> animal>. %1.0;0.9%');
    const parsed = termParser.parseTask(normalized);
    expect(parsed?.term && termsEqual(parsed.term, termOf(raw))).toBe(true);
    expect(parsed?.truth).toEqual(termParser.parseTask(raw)?.truth);
  });
});

describe('normalizeNarsese — LLM deviations are repaired', () => {
  it('multi-word phrases inside parens become one snake_case atom', () => {
    expect(normalizeNarsese('(Backup Generator Kicks In)')).toBe('(Backup_Generator_Kicks_In)');
    expect(normalizeNarsese('(Alice --> senior developer)')).toBe('(Alice --> senior_developer)');
    expect(termOf(normalizeNarsese('(Alice --> senior developer)')).toString()).toBe(
      '(Alice-->senior_developer)'
    );
  });

  it('bare statements get wrapped', () => {
    expect(normalizeNarsese('tom --> cat')).toBe('(tom --> cat)');
    expect(normalizeNarsese('(Backup Generator Kicks In) --> (Server Crashes)')).toBe(
      '((Backup_Generator_Kicks_In) --> (Server_Crashes))'
    );
    expect(normalizeNarsese('(tom) --> (cat)')).toBe('((tom) --> (cat))');
  });

  it('each product component is one atom; multi-word components snake-case', () => {
    const n = normalizeNarsese('(*, harm self, human) --> forbidden');
    expect(n).toBe('((*, harm_self, human) --> forbidden)');
    expect(termOf(n).toString()).toBe('((*,harm_self,human)-->forbidden)');
  });

  it('hyphenated words and legacy && repair to parseable atoms/operators', () => {
    expect(normalizeNarsese('<well-known --> thing>')).toBe('<well_known --> thing>');
    expect(normalizeNarsese('a && b')).toBe('(a & b)');
    expect(termOf(normalizeNarsese('a && b')).toString()).toBe('(a&b)');
  });

  it('operation arguments snake-case per component', () => {
    expect(normalizeNarsese('f(big cat, dog)')).toBe('f(big_cat, dog)');
  });

  it('lenient parse accepts the repaired forms', () => {
    expect(parseNarseseLenient('tom --> cat')?.toString()).toBe('(tom-->cat)');
    expect(parseNarseseLenient('<(*, harm, self) --> good>')?.toString()).toBe(
      '((*,harm,self)-->good)'
    );
  });
});
