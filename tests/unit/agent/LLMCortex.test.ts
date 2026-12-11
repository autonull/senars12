import { ModelRunner } from '@senars/agent';
import { LLMCortex } from '@senars/cortex/LLMCortex';
import { describe, expect, it } from 'vitest';

// N13-S5: the empty-LM fallback must verbalize the actual derivations (or say
// plainly that there are none) — never claim a result count it cannot ground.
const emptyRunner = () =>
  new LLMCortex(new ModelRunner({ modelProvider: { available: true, getModel: () => undefined } }));

const req = (terms: string[]) => ({
  stimulus: { text: 'What is 2+2?', source: 'test', timestamp: 0, correlationId: 'c1' },
  context: { working: [], episodic: [], semantic: [] },
  derivations: terms.map((term) => ({ term, timestamp: 0 })),
});

describe('LLMCortex recalled-context prompt (TODO20 memory class)', () => {
  it('includes episodic and semantic recall in the system prompt', async () => {
    let system = '';
    const runner = {
      run: async function* (composed: { system: string }) {
        system = composed.system;
        yield { kind: 'text-delta', text: 'Your favourite colour is teal.' };
      },
    } as never;
    const cortex = new LLMCortex(runner);
    await cortex.synthesize({
      stimulus: {
        text: 'What is my favourite colour?',
        source: 'test',
        timestamp: 0,
        correlationId: 'c2',
      },
      context: {
        working: [{ type: 'narrative', payload: 'noted' }],
        episodic: [
          {
            id: 'e1',
            type: 'input.user',
            payload: { text: 'My favourite colour is teal.', source: 'bot' },
            timestamp: 0,
            correlationId: 'c1',
          },
        ],
        semantic: [{ term: '(my_favourite_colour --> teal)' }],
      },
      derivations: [],
    });
    expect(system).toContain('My favourite colour is teal.');
    expect(system).toContain('my_favourite_colour');
  });

  it('renders derivation events by conclusion, not raw event JSON', async () => {
    let system = '';
    const runner = {
      run: async function* (composed: { system: string }) {
        system = composed.system;
        yield { kind: 'text-delta', text: 'ok' };
      },
    } as never;
    const cortex = new LLMCortex(runner);
    await cortex.synthesize({
      stimulus: { text: 'What follows?', source: 'test', timestamp: 0, correlationId: 'c3' },
      context: {
        working: [],
        episodic: [
          {
            id: 'e2',
            type: 'derivation.accepted',
            payload: {
              derivationId: 'd1',
              ruleId: 'nal.deduction',
              premises: ['(wug-->mip)', '(zib-->wug)'],
              conclusion: '(zib-->mip)',
            },
            timestamp: 0,
            correlationId: 'c2',
          },
        ],
        semantic: [],
      },
      derivations: [],
    });
    expect(system).toContain('(zib-->mip)');
    expect(system).not.toContain('derivationId');
  });
});

describe('LLMCortex empty-LM fallback (N13-S5)', () => {
  it('lists the derivations instead of counting them', async () => {
    const { text } = await emptyRunner().synthesize(req(['(+ 2 2) = 4']));
    expect(text).toBe('Derivations: (+ 2 2) = 4');
  });

  it('lists every derivation, joined like the egress fallback', async () => {
    const { text } = await emptyRunner().synthesize(req(['(robin-->animal)', '(bird-->animal)']));
    expect(text).toBe('Derivations: (robin-->animal); (bird-->animal)');
  });

  it('says so plainly when there are no derivations', async () => {
    const { text } = await emptyRunner().synthesize(req([]));
    expect(text).toBe('No grounded derivations available.');
  });
});
