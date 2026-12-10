/**
 * PrologResolutionStrategy (TODO17 P6 proof refs) — SLD resolution over the
 * memory's Horn clauses: a fact goal resolves to the seeded belief, and an
 * implication goal resolves through its antecedent fact.
 */
import { Memory, TermBuilder, Truth } from '@senars/nar';
import { PrologResolutionStrategy } from '@senars/strategies/premise/prolog-resolution';
import type { Term } from '@senars/terms';
import { createTask } from '@senars/types/index';
import { describe, expect, it } from 'vitest';

const inheritance = (subj: string, pred: string): Term => {
  const term = TermBuilder.inheritance(TermBuilder.atom(subj), TermBuilder.atom(pred));
  if (!term) throw new Error(`invalid inheritance ${subj} --> ${pred}`);
  return term;
};

const seededMemory = (): Memory => {
  const memory = new Memory({
    maxConcepts: 200,
    activationDecayRate: 0.01,
    consolidationInterval: 1000,
  });
  const belief = (term: Term) => memory.addTask(term, 'belief', Truth.create(0.9, 0.9));
  belief(inheritance('cat', 'animal'));
  belief(inheritance('cat', 'living'));
  belief(TermBuilder.compound('implication', [inheritance('cat', 'animal'), inheritance('cat', 'living')]));
  return memory;
};

describe('PrologResolutionStrategy', () => {
  it('resolves a fact goal to the seeded belief as a secondary task', () => {
    const strategy = new PrologResolutionStrategy();
    const goal = createTask(inheritance('cat', 'animal'), 'belief', Truth.create(0.9, 0.9));
    const selected = strategy.selectSecondary(goal, seededMemory());
    expect(selected).toHaveLength(1);
    expect(selected[0]!.term.toString()).toBe('(cat-->animal)');
  });

  it('resolves an implication goal through its antecedent fact', () => {
    const strategy = new PrologResolutionStrategy();
    const goal = createTask(inheritance('cat', 'living'), 'belief', Truth.create(0.9, 0.9));
    const selected = strategy.selectSecondary(goal, seededMemory());
    expect(selected.length).toBeGreaterThan(0);
    expect(selected.some((t) => t.term.toString() === '(cat-->living)')).toBe(true);
  });

  it('returns nothing when memory holds no clauses', () => {
    const strategy = new PrologResolutionStrategy();
    const empty = new Memory({
      maxConcepts: 200,
      activationDecayRate: 0.01,
      consolidationInterval: 1000,
    });
    const goal = createTask(inheritance('cat', 'animal'), 'belief', Truth.create(0.9, 0.9));
    expect(strategy.selectSecondary(goal, empty)).toEqual([]);
  });
});
