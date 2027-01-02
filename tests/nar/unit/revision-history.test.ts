import { createTaskWeight, Memory, TermBuilder, Truth, termParser } from '@senars/nar';
import { createMinimalNAR } from '@senars/nar/nar-presets';
import { describe, expect, it } from 'vitest';

describe('Pillar 1: revision history', () => {
  describe('Memory.getRevisionHistory', () => {
    it('accumulates an entry per belief addition (no dedup)', () => {
      const memory = new Memory();
      const term = TermBuilder.atom('bird');

      memory.addTask(term, 'belief', Truth.create(1, 0.9), createTaskWeight(0.9));
      memory.addTask(term, 'belief', Truth.create(0.2, 0.8), createTaskWeight(0.9));

      const history = memory.getRevisionHistory(term);
      expect(history.length).toBeGreaterThanOrEqual(2);
    });

    it('returns entries sorted by descending timestamp', () => {
      const memory = new Memory();
      const term = TermBuilder.atom('cat');

      memory.addTask(term, 'belief', Truth.create(1, 0.9), createTaskWeight(0.9));
      memory.addTask(term, 'belief', Truth.create(0.3, 0.8), createTaskWeight(0.9));
      memory.addTask(term, 'belief', Truth.create(0.6, 0.7), createTaskWeight(0.9));

      const history = memory.getRevisionHistory(term);
      for (let i = 1; i < history.length; i++) {
        expect(history[i]!.timestamp).toBeLessThanOrEqual(history[i - 1]!.timestamp);
      }
    });

    it('latest entry matches the current concept belief', () => {
      const memory = new Memory();
      const term = TermBuilder.atom('dog');

      memory.addTask(term, 'belief', Truth.create(1, 0.9), createTaskWeight(0.9));
      memory.addTask(term, 'belief', Truth.create(0.4, 0.85), createTaskWeight(0.9));

      const history = memory.getRevisionHistory(term);
      const latest = history[0]!;
      const concept = memory.getConcept(term)!;
      const current = concept.getBeliefs()[0]?.truth;

      expect(latest.truth.frequency).toBeCloseTo(current!.f, 5);
      expect(latest.truth.confidence).toBeCloseTo(current!.c, 5);
    });

    it('source reflects input for direct belief additions', () => {
      const memory = new Memory();
      const term = TermBuilder.atom('fish');
      memory.addTask(term, 'belief', Truth.create(0.9, 0.9), createTaskWeight(0.9));
      const history = memory.getRevisionHistory(term);
      expect(history[0]!.source).toBe('input');
      expect(history[0]!.stampId).toBeTruthy();
    });

    it('only returns entries for the requested term', () => {
      const memory = new Memory();
      memory.addTask(TermBuilder.atom('a'), 'belief', Truth.create(1, 0.9), createTaskWeight(0.9));
      memory.addTask(
        TermBuilder.atom('b'),
        'belief',
        Truth.create(0.5, 0.9),
        createTaskWeight(0.9)
      );
      const a = TermBuilder.atom('a');
      const b = TermBuilder.atom('b');
      expect(memory.getRevisionHistory(a).length).toBe(1);
      expect(memory.getRevisionHistory(b).length).toBe(1);
      expect(memory.getRevisionHistory(TermBuilder.atom('c')).length).toBe(0);
    });

    it('ignores non-belief tasks', () => {
      const memory = new Memory();
      const term = TermBuilder.atom('g');
      memory.addTask(term, 'goal', undefined, createTaskWeight(0.8));
      memory.addTask(term, 'question', undefined, createTaskWeight(0.7));
      expect(memory.getRevisionHistory(term).length).toBe(0);
    });

    it('clears revision history when memory resets', () => {
      const memory = new Memory();
      const term = TermBuilder.atom('bird');
      memory.addTask(term, 'belief', Truth.create(1, 0.9), createTaskWeight(0.9));
      memory.addTask(term, 'belief', Truth.create(0.2, 0.8), createTaskWeight(0.9));

      memory.clear();

      expect(memory.getRevisionHistory(term)).toEqual([]);
    });
  });

  describe('NAR.getRevisionHistory', () => {
    it('exposes revision history through the engine', async () => {
      const nar = createMinimalNAR();
      await nar.believe('<bird-->animal>.');
      await nar.believe('<bird-->animal>. %0.3;0.8%');

      const rel = termParser.parse('<bird-->animal>')!;
      const history = nar.getRevisionHistory(rel);
      expect(history.length).toBeGreaterThanOrEqual(2);
      expect(history[0]!.source).toBe('revision');

      const endpointHistory = nar.getRevisionHistory(TermBuilder.atom('bird'));
      expect(endpointHistory.length).toBe(0);
    });

    it('latest revision entry matches the current concept belief', async () => {
      const nar = createMinimalNAR();
      await nar.believe('<cat-->animal>.');
      await nar.believe('<cat-->animal>. %0.2;0.9%');

      const rel = termParser.parse('<cat-->animal>')!;
      const history = nar.getRevisionHistory(rel);
      const latest = history[0]!;
      const concept = nar.getConcept(rel)!;
      const current = concept.getBeliefs()[0]?.truth;
      expect(latest.truth.frequency).toBeCloseTo(current!.f, 5);
      expect(latest.truth.confidence).toBeCloseTo(current!.c, 5);
    });
  });
});
