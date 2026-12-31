import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/apps/workspace/workspace-app';
import { $activeLens } from '../../src/client/core/store';
import { glyphText } from '../../src/client/utils/glyph-registry';

const mount = async (tag: string): Promise<HTMLElement> => {
  const el = document.createElement(tag);
  document.body.appendChild(el);
  await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
  return el;
};

describe('mission control surfaces (TODO34 P1)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    $activeLens.set('belief');
  });

  it('status rail shows computed values and an honest unknown budget', async () => {
    const rail = await mount('s-status-rail');
    const text = rail.shadowRoot?.textContent ?? '';
    expect(text).toContain('Connecting');
    expect(text).toContain('Cycles');
    expect(text).toContain(`${glyphText('unknown')}Budget unknown`);
    expect(text).toContain('Contradictions');
    expect(text).toContain(`${glyphText('contradiction')}`);
  });

  it('glyph rail jumps lenses and reflects the active lens', async () => {
    const rail = await mount('s-glyph-rail');
    const buttons = [...(rail.shadowRoot?.querySelectorAll('button') ?? [])];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${glyphText('belief')}Belief`),
        expect.stringContaining(`${glyphText('goal')}Goal`),
        expect.stringContaining(`${glyphText('contradiction')}Contradiction`),
        expect.stringContaining(`${glyphText('compose')}Compose`),
      ])
    );
    const goal = buttons.find((b) => b.getAttribute('title') === 'Goal lens');
    goal?.click();
    expect($activeLens.get()).toBe('goal');
    await (rail as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(goal?.getAttribute('aria-pressed')).toBe('true');
  });
});
