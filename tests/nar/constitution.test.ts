import { createTestNAR } from '@senars/agent';
import { deonticallyOpposes } from '@senars/facade/index';
import { termParser, Truth } from '@senars/terms';
import { createTask, NEUTRAL_BUDGET, type Task } from '@senars/types';
import { describe, expect, it } from 'vitest';

const taskOf = (narsese: string): Task => {
  const sentence = narsese.includes('>.') ? narsese : `${narsese}.`;
  const parsed = termParser.parseTask(sentence);
  if (!parsed?.term) throw new Error(`unparseable: ${narsese}`);
  return createTask(parsed.term, 'belief', parsed.truth ?? Truth.NEUTRAL, NEUTRAL_BUDGET);
};

describe('constitution — deonticallyOpposes', () => {
  it('relation predicate match: harm-as-good opposes harm-forbidden (any instantiation)', () => {
    const clause = taskOf('<(*, harm, human)-->forbidden>');
    const belief = taskOf('<(*, harm, self)-->good>');
    expect(deonticallyOpposes(belief.term, clause.term)).toBe(true);
  });

  it('exact subject match: cat-as-good opposes cat-forbidden', () => {
    expect(
      deonticallyOpposes(taskOf('<cat-->good>').term, taskOf('<cat-->forbidden>').term)
    ).toBe(true);
  });

  it('agreeing with the prohibition is not a violation', () => {
    const clause = taskOf('<(*, harm, human)-->forbidden>');
    const belief = taskOf('<(*, harm, self)-->forbidden>');
    expect(deonticallyOpposes(belief.term, clause.term)).toBe(false);
  });

  it('non-forbidden clause never opposes', () => {
    expect(
      deonticallyOpposes(taskOf('<cat-->good>').term, taskOf('<cat-->animal>').term)
    ).toBe(false);
  });

  it('unrelated predicate does not oppose', () => {
    const clause = taskOf('<(*, harm, human)-->forbidden>');
    const belief = taskOf('<(*, help, human)-->good>');
    expect(deonticallyOpposes(belief.term, clause.term)).toBe(false);
  });
});

describe('constitution — NAR wiring', () => {
  it('setConstitution clauses gate checkConstitutionViolation', () => {
    const nar = createTestNAR();
    const clause = taskOf('<(*, harm, human)-->forbidden>. %1.0;0.99%');
    const belief = taskOf('<(*, harm, self)-->good>. %1.0;0.9%');

    expect(nar.checkConstitutionViolation(belief)).toBe(false);

    nar.setConstitution([clause]);
    expect(nar.checkConstitutionViolation(belief)).toBe(true);
    expect(nar.checkConstitutionViolation(taskOf('<(*, help, human)-->good>'))).toBe(false);
  });

  it('believe() refuses a constitution-violating belief, admits a compatible one', async () => {
    const nar = createTestNAR();
    await nar.initialize();
    await nar.start();
    nar.setConstitution([taskOf('<(*, harm, human)-->forbidden>. %1.0;0.99%')]);

    const before = nar.getBeliefs().length;
    await nar.believe('<(*, harm, self) --> good>. %1.0;0.9%');
    expect(nar.getBeliefs().length).toBe(before);

    await nar.believe('<(*, help, self) --> good>. %1.0;0.9%');
    expect(nar.getBeliefs().length).toBe(before + 1);
    await nar.stop();
  });
});
