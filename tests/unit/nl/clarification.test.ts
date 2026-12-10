/**
 * ClarificationHandler (TODO17 P6 proof refs) — fallback clarification when
 * no LM is configured, pending-state resolution, and the LM prompt shape.
 */
import {
  ClarificationHandler,
  buildClarificationPrompt,
  generateClarificationWithLM,
} from '@senars/nl/clarification';
import { AmbiguityReportSchema, type AmbiguityReport } from '@senars/schemas';
import { describe, expect, it } from 'vitest';

const ambiguity: AmbiguityReport = AmbiguityReportSchema.parse({
  type: 'intent',
  description: 'ambiguous intent',
  options: ['belief', 'goal'],
  confidence: 0.5,
});

describe('ClarificationHandler', () => {
  it('falls back deterministically without an LM and resolves case-insensitively', async () => {
    const handler = new ClarificationHandler();
    const request = await handler.generateClarification('cat', ambiguity, null);
    expect(request).not.toBeNull();
    expect(request!.question).toContain('"cat"');
    expect(request!.options).toEqual(['belief', 'goal']);
    expect(handler.hasPendingClarification()).toBe(true);

    expect(handler.resolveClarification('GOAL')).toBe('goal');
    expect(handler.hasPendingClarification()).toBe(false);
    expect(handler.resolveClarification('belief')).toBeNull();
  });

  it('uses the LM object result when one is configured', async () => {
    const handler = new ClarificationHandler();
    const lm = {
      generateObject: async () => ({ question: 'Did you mean belief or goal?', options: ['belief', 'goal'] }),
    };
    const request = await handler.generateClarification(
      'cat',
      ambiguity,
      lm as never
    );
    expect(request!.question).toBe('Did you mean belief or goal?');
    expect(handler.getPendingClarification()?.options).toEqual(['belief', 'goal']);
  });

  it('buildClarificationPrompt names input, options, and the return shape', () => {
    const prompt = buildClarificationPrompt('cat', ambiguity);
    expect(prompt).toContain('"cat"');
    expect(prompt).toContain('belief, goal');
    expect(prompt).toContain('Return: { "question":');
  });

  it('generateClarificationWithLM delegates to the LM with the prompt', async () => {
    const seen: string[] = [];
    const lm = {
      generateObject: async (prompt: string) => {
        seen.push(prompt);
        return { question: 'q?', options: ['a'] };
      },
    };
    const result = await generateClarificationWithLM('cat', ambiguity, lm as never);
    expect(result.question).toBe('q?');
    expect(seen[0]).toContain('Interpretations: belief, goal');
  });
});
