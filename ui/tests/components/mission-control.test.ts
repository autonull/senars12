import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/apps/workspace/workspace-app';
import { $activeLens } from '../../src/client/core/store';
import { getViewScope } from '../../src/client/core/view-scope';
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
    getViewScope('mission-graph').lens.set('belief');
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

  it('glyph rail popup drives global + mission scope lens and closes', async () => {
    const rail = await mount('s-glyph-rail');
    const toggle = rail.shadowRoot?.querySelector('[data-rail-toggle]') as HTMLElement;
    expect(toggle).toBeTruthy();
    toggle.click();
    await (rail as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    const options = [...(rail.shadowRoot?.querySelectorAll('[data-lens]') ?? [])];
    expect(options.map((b) => b.getAttribute('data-lens'))).toEqual(['belief', 'goal', 'contradiction']);
    const goal = rail.shadowRoot?.querySelector('[data-lens="goal"]') as HTMLElement;
    expect(goal.getAttribute('aria-checked')).toBe('false');
    goal.click();
    expect($activeLens.get()).toBe('goal');
    expect(getViewScope('mission-graph').lens.get()).toBe('goal');
    await (rail as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(rail.shadowRoot?.querySelector('.popup')).toBeNull();
  });
});
