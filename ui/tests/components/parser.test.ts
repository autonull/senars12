import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getParser,
  parseInput,
  parserDescriptors,
  registerParser,
  resetParsers,
  templateForUnparsed,
} from '../../src/client/core/parser';

beforeEach(() => resetParsers());
afterEach(() => resetParsers());

describe('parser chain', () => {
  it('detects Narsese first and picks the task type from punctuation', async () => {
    const belief = await parseInput('<bird --> animal>.');
    expect(belief.status).toBe('accepted');
    expect(belief.proposal).toMatchObject({
      parserId: 'narsese',
      text: '<bird --> animal>.',
      taskType: 'belief',
      confidence: 1,
    });
    expect(belief.attempts.map((attempt) => attempt.parserId)).toEqual(['narsese']);

    const question = await parseInput('<bird --> animal>?');
    expect(question.proposal?.taskType).toBe('question');
    const goal = await parseInput('<bird --> animal>!');
    expect(goal.proposal?.taskType).toBe('goal');
  });

  it('offers a deterministic heuristic proposal below threshold for confirmation', async () => {
    const resolution = await parseInput('Robins are birds.');
    expect(resolution.status).toBe('needs-confirmation');
    expect(resolution.proposal).toMatchObject({
      parserId: 'heuristic',
      text: '<robins --> birds>.',
      taskType: 'belief',
    });
    expect(resolution.proposal?.confidence).toBeLessThan(resolution.threshold);
    expect(resolution.reason).toContain('Below confidence threshold');
  });

  it('returns an explicit unparsed resolution with attempts and a template', async () => {
    const resolution = await parseInput('hello there');
    expect(resolution.status).toBe('unparsed');
    expect(resolution.proposal).toBeUndefined();
    expect(resolution.attempts.map((attempt) => attempt.status)).toContain('no-match');
    expect(resolution.reason).toContain('tried: narsese, heuristic');
    expect(resolution.template).toBe('<hello --> there>.');
  });

  it('keeps the LM translator invisible when no provider is available', () => {
    expect(getParser('lm-translator')?.available()).toBe(false);
    const lm = parserDescriptors().find((parser) => parser.id === 'lm-translator');
    expect(lm?.available).toBe(false);
  });

  it('prefers a registered parser whose proposal clears the threshold', async () => {
    registerParser({
      id: 'custom',
      label: 'Custom',
      capabilities: ['test'],
      priority: 200,
      available: () => true,
      parse: (input) =>
        input.includes('custom')
          ? {
              parserId: 'custom',
              text: '<custom --> parser>.',
              taskType: 'belief',
              confidence: 0.95,
              provenance: { parserId: 'custom', parserLabel: 'Custom' },
            }
          : null,
    });
    const resolution = await parseInput('custom phrase');
    expect(resolution.status).toBe('accepted');
    expect(resolution.proposal?.text).toBe('<custom --> parser>.');
    expect(resolution.attempts.map((attempt) => attempt.parserId)).toEqual(['custom']);
  });

  it('returns every candidate ordered by confidence and preserves ambiguity', async () => {
    registerParser({
      id: 'multi',
      label: 'Multi',
      capabilities: ['test'],
      priority: 60,
      available: () => true,
      parse: () => [
        {
          parserId: 'multi',
          text: '<first --> candidate>.',
          taskType: 'belief',
          confidence: 0.45,
          provenance: { parserId: 'multi', parserLabel: 'Multi' },
        },
        {
          parserId: 'multi',
          text: '<second --> candidate>.',
          taskType: 'belief',
          confidence: 0.65,
          provenance: { parserId: 'multi', parserLabel: 'Multi' },
        },
      ],
    });
    const resolution = await parseInput('ambiguous phrase');
    expect(resolution.status).toBe('needs-confirmation');
    expect(resolution.proposal?.text).toBe('<second --> candidate>.');
    expect(resolution.proposals.map((proposal) => proposal.text)).toEqual([
      '<second --> candidate>.',
      '<first --> candidate>.',
    ]);
    expect(resolution.reason).toContain('2 candidates');
  });

  it('reports abort without running further parsers', async () => {
    const controller = new AbortController();
    controller.abort();
    const resolution = await parseInput('<bird --> animal>.', { signal: controller.signal });
    expect(resolution.status).toBe('unparsed');
    expect(resolution.attempts[0]).toMatchObject({ parserId: 'narsese', status: 'aborted' });
  });

  it('suggests a deterministic template for unparsed input', () => {
    expect(templateForUnparsed('hello there!')).toBe('<hello --> there>.');
    expect(templateForUnparsed('')).toBe('<bird --> animal>.');
  });
});
