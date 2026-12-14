import { createTaskWeight, isAtomic, Memory, type Term, TermBuilder, Truth } from '@senars/nar';

describe('Memory', () => {
  let mem: Memory;

  beforeEach(() => {
    mem = new Memory({
      maxConcepts: 100,
      activationDecayRate: 0.01,
      consolidationInterval: 10,
    });
  });

  const getAtom = (term: Term) => (isAtomic(term) ? term.symbol : 'compound');

  describe('addConcept', () => {
    test('adds new concept', () => {
      const term = TermBuilder.atom('bird');
      const concept = mem.addConcept(term);
      expect(getAtom(concept.term)).toBe('bird');
      expect(mem.size).toBe(1);
    });

    test('returns existing concept', () => {
      const term = TermBuilder.atom('bird');
      const c1 = mem.addConcept(term);
      const c2 = mem.addConcept(term);
      expect(c1).toBe(c2);
      expect(mem.size).toBe(1);
    });
  });

  describe('getConcept', () => {
    test('returns concept by term', () => {
      const term = TermBuilder.atom('bird');
      mem.addConcept(term);
      expect(mem.getConcept(term)).toBeDefined();
    });

    test('returns undefined for unknown term', () => {
      const term = TermBuilder.atom('unknown');
      expect(mem.getConcept(term)).toBeUndefined();
    });
  });

  describe('addTask', () => {
    test('adds belief task', () => {
      const term = TermBuilder.atom('bird');
      const result = mem.addTask(term, 'belief', Truth.TRUE, createTaskWeight(0.8));
      expect(result).toBe(true);
      expect(mem.getConcept(term)?.beliefBag.size).toBe(1);
    });

    test('adds goal task', () => {
      const term = TermBuilder.atom('fly');
      const result = mem.addTask(term, 'goal', undefined, createTaskWeight(0.9));
      expect(result).toBe(true);
      expect(mem.getConcept(term)?.goalBag.size).toBe(1);
    });

    test('dedupes repeat goal/question tasks by term (Batch 22)', () => {
      const goal = TermBuilder.atom('fly');
      mem.addTask(goal, 'goal', undefined, createTaskWeight(0.5));
      mem.addTask(goal, 'goal', undefined, createTaskWeight(0.9));
      const goals = mem.getConcept(goal)!.goalBag.all();
      expect(goals).toHaveLength(1);
      expect(goals[0]!.priority).toBeCloseTo(0.9);

      const question = TermBuilder.atom('swim');
      mem.addTask(question, 'question', undefined, createTaskWeight(0.5));
      mem.addTask(question, 'question', undefined, createTaskWeight(0.7));
      expect(mem.getConcept(question)!.questionBag.size).toBe(1);
    });
  });

  describe('removeConcept', () => {
    test('removes existing concept', () => {
      const term = TermBuilder.atom('bird');
      mem.addConcept(term);
      expect(mem.removeConcept(term)).toBe(true);
      expect(mem.size).toBe(0);
    });

    test('returns false for unknown', () => {
      const term = TermBuilder.atom('unknown');
      expect(mem.removeConcept(term)).toBe(false);
    });
  });

  describe('consolidate', () => {
    test('decays and removes low priority after interval', () => {
      const term = TermBuilder.atom('bird');
      mem.addTask(term, 'belief', Truth.TRUE, createTaskWeight(0.1));

      for (let i = 0; i < 50; i++) mem.consolidate();

      expect(mem.size).toBeLessThanOrEqual(1);
    });

    test('keeps high priority concepts', () => {
      const term = TermBuilder.atom('bird');
      mem.addTask(term, 'belief', Truth.TRUE, createTaskWeight(0.9));

      for (let i = 0; i < 50; i++) mem.consolidate();

      expect(mem.size).toBe(1);
    });
  });

  describe('forgetting', () => {
    test('removes lowest priority when at capacity with priority policy', () => {
      const smallMem = new Memory({
        maxConcepts: 1,
        activationDecayRate: 0.01,
        consolidationInterval: 10,
        forgettingPolicy: 'lowest-priority',
      });
      smallMem.addTask(TermBuilder.atom('a'), 'belief', Truth.TRUE, createTaskWeight(0.3));
      smallMem.addTask(TermBuilder.atom('b'), 'belief', Truth.TRUE, createTaskWeight(0.7));

      expect(smallMem.size).toBe(1);
    });
  });

  describe('sample', () => {
    test('returns concepts sorted by priority', () => {
      const a = TermBuilder.atom('a');
      const b = TermBuilder.atom('b');
      mem.addTask(a, 'belief', Truth.TRUE, createTaskWeight(0.5));
      mem.addTask(b, 'belief', Truth.TRUE, createTaskWeight(0.5));
      mem.addTask(b, 'belief', Truth.TRUE, createTaskWeight(0.5));

      const top = mem.topConcepts(2);
      expect(top).toHaveLength(2);
      const topTerm = top[0];
      expect(topTerm && getAtom(topTerm.term)).toBe('b');
    });
  });
});
