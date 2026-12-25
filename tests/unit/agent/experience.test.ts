import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  appendExperience,
  cleanupExperience,
  codePoints,
  dumps,
  experienceOptionsFromConfig,
  type ExperienceMessage,
  type ExperienceOptions,
} from '@senars/agent/capabilities';

const fixed = (overrides: Partial<ExperienceOptions> = {}): ExperienceOptions =>
  experienceOptionsFromConfig({ maxChars: 2000, maxSize: 6, retainSize: 3, ...overrides });

describe('bounded experience (P3)', () => {
  it('truncates old tool output and drops reasoning keys', () => {
    const options = fixed({ returnValuePreserve: 4, returnValuePreserveMessages: 1 });
    const messages: ExperienceMessage[] = [
      { role: 'user', content: 'start' },
      { role: 'tool', content: 'abcdefgh', reasoning: 'secret', reasoning_details: 'more' },
      { role: 'assistant', content: 'latest' },
    ];
    const result = cleanupExperience(messages, options);
    expect(result.messages[1]?.content).toBe('abcd [TRUNCATED]');
    expect(result.messages[1]?.reasoning).toBeUndefined();
    expect(result.messages[1]?.reasoning_details).toBeUndefined();
    expect(result.truncations).toContain('tool-output');
    expect(cleanupExperience([{ role: 'tool', content: 'orphan' }, { role: 'user', content: 'hi' }], options).messages[0]?.role).toBe('user');
  });

  it('replaces old user image parts with a truncation marker', () => {
    const options = fixed({ imagePreserveMessages: 0 });
    const messages: ExperienceMessage[] = [
      { role: 'user', content: [{ type: 'text', text: 'look' }, { type: 'image_url', image_url: { url: 'data:...' } }] },
      { role: 'assistant', content: 'ok' },
    ];
    const result = cleanupExperience(messages, options);
    expect(result.messages[0]?.content).toEqual([
      { type: 'text', text: 'look' },
      { type: 'text', text: '[IMAGE TRUNCATED]' },
    ]);
    expect(result.truncations).toContain('image');
  });

  it('honors keepReasoning on new entries and matches Python-style serialized sizes', () => {
    expect(appendExperience([], { role: 'assistant', reasoning: 'r' }, fixed({ keepReasoning: false }))[0]?.reasoning).toBeUndefined();
    expect(appendExperience([], { role: 'assistant', reasoning: 'r' }, fixed({ keepReasoning: true }))[0]?.reasoning).toBe('r');
    expect(dumps({ a: 1, b: ['😀', true] })).toBe('{"a": 1, "b": ["😀", true]}');
    expect(codePoints('😀')).toBe(1);
  });

  it('preserves cleanup invariants for arbitrary message sequences', () => {
    const messageArb = fc.record({
      role: fc.constantFrom('system', 'user', 'assistant', 'tool') as fc.Arbitrary<ExperienceMessage['role']>,
      content: fc.oneof(fc.string({ maxLength: 60 }), fc.constant([{ type: 'image_url', url: 'x' }])),
      reasoning: fc.option(fc.string({ maxLength: 10 })),
    }) as fc.Arbitrary<ExperienceMessage>;
    const optionsArb = fc.record({
      maxChars: fc.integer({ min: 50, max: 400 }),
      maxSize: fc.integer({ min: 4, max: 12 }),
      retainSize: fc.integer({ min: 1, max: 3 }),
      returnValuePreserve: fc.integer({ min: 1, max: 30 }),
      returnValuePreserveMessages: fc.integer({ min: 0, max: 3 }),
      imagePreserveMessages: fc.integer({ min: 0, max: 3 }),
      keepReasoning: fc.boolean(),
    });

    fc.assert(
      fc.property(fc.array(messageArb, { maxLength: 15 }), optionsArb, (messages, raw) => {
        const options = fixed({ ...raw, retainSize: Math.min(raw.retainSize, raw.maxSize) });
        const result = cleanupExperience(messages, options);
        expect(result.messages.length).toBeLessThanOrEqual(options.maxSize);
        expect(result.messages[0]?.role).not.toBe('tool');
        expect(result.truncations).toBeInstanceOf(Array);
        if (result.messages.length > 1) {
          expect(result.messages.reduce((sum, m) => sum + codePoints(dumps(m)), 0)).toBeLessThanOrEqual(options.maxChars);
        }
      }),
      { numRuns: 100 }
    );
  });
});
