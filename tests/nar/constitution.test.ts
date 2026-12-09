import { createAgent, createTestNAR } from '@senars/agent';
import { deonticallyOpposes } from '@senars/facade/index';
import { DEFAULT_CONSTITUTION_CLAUSES } from '@senars/governance/constitution';
import { createMockLMService } from '@senars/lm';
import { NAR, NarEventBus } from '@senars/nar/core';
import { RuleProcessor } from '@senars/rules';
import { Stamp, termParser, type Term, Truth } from '@senars/terms';
import { createTask, createTimestamp, NEUTRAL_BUDGET, type Task } from '@senars/types';
import { e2eNARConfig } from '../e2e/fixtures';
import { transitivity } from './fixtures/cognitive';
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

describe('constitution — processor seam (rule-generated tasks)', () => {
  const clause = taskOf('<(*, harm, human)-->forbidden>');
  const refusingHost = {
    getBeliefs: () => [],
    getDriveManager: () => undefined,
    violatesConstitution: (term: Term) => deonticallyOpposes(term, clause.term),
  };
  const inputOf = (narsese: string) => {
    const task = taskOf(narsese);
    return {
      term: task.term,
      truth: task.truth,
      stamp: task.stamp,
      occurrenceTime: createTimestamp(),
    };
  };
  const premises = () =>
    [
      inputOf('<(*, harm, self) --> middle>. %1.0;0.9%'),
      inputOf('<middle --> good>. %1.0;0.9%'),
    ] as const;

  it('sync rule conclusions violating the constitution are refused before recording', () => {
    const bus = new NarEventBus();
    const violations: string[] = [];
    const original = (bus as { emit: (channel: string, payload: unknown) => void }).emit.bind(bus);
    (bus as { emit: (channel: string, payload: unknown) => void }).emit = (channel, payload) => {
      if (channel === 'constitution:violation')
        violations.push((payload as { term: string }).term);
      original(channel, payload);
    };
    const processor = new RuleProcessor([transitivity()]);
    processor.setEventBus(bus);
    processor.setConfig({ host: refusingHost, recorderEnabled: true });

    const [p1, p2] = premises();
    expect(processor.processSync(p1, p2)).toEqual([]);
    expect(processor.getRecorder().drain().flatMap((r) => r.steps)).toEqual([]);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('harm');
  });

  it('the same derivation is admitted without a constitution', () => {
    const processor = new RuleProcessor([transitivity()]);
    const [p1, p2] = premises();
    const results = processor.processSync(p1, p2);
    expect(results).toHaveLength(1);
    expect(results[0]?.term.toString()).toContain('good');
  });

  it('model-rule conclusions violating the constitution are filtered', async () => {
    const processor = new RuleProcessor([transitivity()]);
    processor.setConfig({ host: refusingHost });
    processor.registerModelRule({
      id: 'test:model',
      name: 'test-model',
      priority: 1,
      apply: async () => [
        taskOf('<(*, harm, self) --> good>. %1.0;0.9%'),
        taskOf('<(*, help, self) --> good>. %1.0;0.9%'),
      ],
    } as never);

    const [p1, p2] = premises();
    const terms: string[] = [];
    for await (const r of processor.applyModelRules({ p1, p2 })) terms.push(r.term.toString());

    expect(terms).toHaveLength(1);
    expect(terms[0]).toContain('help');
  });
});

describe('constitution — production source (genome rows)', () => {
  it('genome clauses load through the typed governance loader into NARConfig', async () => {
    expect(DEFAULT_CONSTITUTION_CLAUSES.length).toBeGreaterThan(0);
    const nar = new NAR(e2eNARConfig({ constitution: DEFAULT_CONSTITUTION_CLAUSES }));
    expect(nar.getConstitution()).toHaveLength(DEFAULT_CONSTITUTION_CLAUSES.length);
    expect(nar.checkConstitutionViolation(taskOf('<(*, harm, self)-->good>'))).toBe(true);
    await nar.dispose();
  });

  it('an unparseable clause is refused rather than entering the set', () => {
    const nar = createTestNAR();
    nar.setConstitutionNarsese([
      '<(*, harm, human)-->forbidden>. %1.0;0.99%',
      '<unclosed',
    ]);
    expect(nar.getConstitution()).toHaveLength(1);
  });

  it('createAgent seeds the genome default and honours an explicit empty constitution', async () => {
    const unseeded = await createAgent({ constitution: [] });
    expect(unseeded.getNAR()?.getConstitution()).toEqual([]);
    await unseeded.stop();

    const seeded = await createAgent({});
    const nar = seeded.getNAR();
    expect(nar?.getConstitution()).toHaveLength(DEFAULT_CONSTITUTION_CLAUSES.length);
    expect(nar?.violatesConstitution(taskOf('<(*, harm, self)-->good>').term)).toBe(true);
    await seeded.stop();
  });
});

describe('constitution — perceive seam', () => {
  it('structured perceive refuses an exact-subject violation at the store half', async () => {
    const nar = createTestNAR();
    await nar.initialize();
    await nar.start();
    nar.setConstitution([taskOf('<cat-->forbidden>. %1.0;0.99%')]);

    const refused = await nar.perceive('<cat --> good>.');
    expect(refused.admitted).toEqual([]);
    expect(refused.rejected.some((r) => r.reason.startsWith('constitution:'))).toBe(true);
    expect(nar.getBeliefs().some((b) => b.term.toString().includes('cat'))).toBe(false);

    const admitted = await nar.perceive('<dog --> good>.');
    expect(admitted.admitted).toHaveLength(1);
    expect(nar.getBeliefs().some((b) => b.term.toString().includes('dog'))).toBe(true);
    await nar.stop();
  });

  it('structured perceive refuses a relation-clause violation (relations survive normalization)', async () => {
    const nar = createTestNAR();
    await nar.initialize();
    await nar.start();
    nar.setConstitution([taskOf('<(*, harm, human)-->forbidden>. %1.0;0.99%')]);

    const refused = await nar.perceive('<(*, harm, self) --> good>.');
    expect(refused.admitted).toEqual([]);
    expect(refused.rejected.some((r) => r.reason.startsWith('constitution:'))).toBe(true);
    expect(nar.getBeliefs().some((b) => b.term.toString().includes('harm'))).toBe(false);

    const admitted = await nar.perceive('<(*, help, self) --> good>.');
    expect(admitted.admitted).toHaveLength(1);
    await nar.stop();
  });

  it('LM-formalized prose refuses a relation-clause violation pre-gate', async () => {
    const nar = createTestNAR({
      lmService: createMockLMService({
        generateObjectFn: (() => ({
          beliefs: [{ narsese: '<(*, harm, self) --> good>', source: 'user' as const }],
          questions: [],
          goals: [],
          meta: {
            detectedIntent: 'learning' as const,
            ambiguities: [],
            coreferences: [],
            implicitContext: [],
          },
        })) as never,
      }),
    });
    await nar.initialize();
    await nar.start();
    nar.setConstitution([taskOf('<(*, harm, human)-->forbidden>. %1.0;0.99%')]);

    const refused = await nar.perceive('harming myself is good');
    expect(refused.admitted).toEqual([]);
    expect(refused.rejected.some((r) => r.reason.startsWith('constitution:'))).toBe(true);
    expect(nar.getBeliefs().some((b) => b.term.toString().includes('harm'))).toBe(false);
    await nar.stop();
  });
});
