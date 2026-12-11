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
