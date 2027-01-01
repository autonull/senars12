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
describe('mission control surfaces (TODO34 P1 / TODO36 P0)', () => {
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
});
