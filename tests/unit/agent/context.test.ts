import { describe, expect, it } from 'vitest';
import { buildContextPreview, type ContextTransform } from '@senars/agent/capabilities';

describe('context preview (P3)', () => {
  it('assembles prompt sections in order and reports truncation reasons', async () => {
    const preview = await buildContextPreview({
      systemPrompt: 'You are SeNARS.',
      channels: [{ name: 'cli', description: 'console channel' }],
      transforms: [{ name: 'trim', order: 1, transform: (m) => ({ messages: m }) }],
      memory: { content: '[MEMORY]', files: [], usedChars: 8, remainingChars: 0, maxChars: 8, overflow: false, omittedPaths: [] },
      experience: [{ role: 'user', content: 'hello' }],
      temporary: ['[CONTINUE]'],
    });
    expect(preview.sections.map((s) => s.kind)).toEqual([
      'system',
      'channels',
      'transformations',
      'memory',
      'experience',
      'temporary',
    ]);
    expect(preview.totalChars).toBe(preview.sections.reduce((sum, s) => sum + s.chars, 0));
  });

  it('runs transformations in (order, name) order, isolates failures and continues', async () => {
    const order: string[] = [];
    const transforms: ContextTransform[] = [
      { name: 'z', order: 2, transform: (messages) => { order.push('z'); return { messages }; } },
      { name: 'bad', order: 1, transform: () => { order.push('bad'); throw new Error('boom'); } },
      { name: 'a', order: 1, transform: (messages) => { order.push('a'); return { messages }; } },
    ];
    const preview = await buildContextPreview({
      transforms,
      experience: [{ role: 'user', content: 'hi' }],
    });
    expect(order).toEqual(['a', 'bad', 'z']);
    expect(preview.sections.find((s) => s.kind === 'temporary')?.content).toContain('boom');
    expect(preview.truncations).toContain('transform:bad');
  });

  it('bounds total context by maxChars', async () => {
    const preview = await buildContextPreview({
      systemPrompt: 'x'.repeat(100),
      experience: [{ role: 'user', content: 'y'.repeat(100) }],
      maxChars: 40,
    });
    expect(preview.totalChars).toBeLessThanOrEqual(40);
    expect(preview.truncations).toContain('context-budget:system');
    expect(preview.sections.at(-1)?.truncated).toBe(true);
  });
});
