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

  it('glyph rail popup echoes the toolbar-owned lens and never writes it (TODO35 P2)', async () => {
    const rail = await mount('s-glyph-rail');
    const toggle = rail.shadowRoot?.querySelector('[data-rail-toggle]') as HTMLElement;
    expect(toggle).toBeTruthy();
    toggle.click();
    await (rail as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    // Single owner: no lens radio writers in the rail — only a read-only echo.
    expect(rail.shadowRoot?.querySelectorAll('[data-lens]')).toHaveLength(0);
    const echo = rail.shadowRoot?.querySelector('[data-active-lens="belief"]');
    expect(echo).toBeTruthy();
    expect(echo?.textContent).toContain('graph toolbar');
    // Echo tracks the mission scope when the pane toolbar (owner) changes it.
    getViewScope('mission-graph').lens.set('goal');
    await (rail as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(rail.shadowRoot?.querySelector('[data-active-lens="goal"]')).toBeTruthy();
    toggle.click();
    await (rail as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(rail.shadowRoot?.querySelector('.popup')).toBeNull();
  });
});
