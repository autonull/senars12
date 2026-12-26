import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/overlays/index';
import '../../src/client/components/renderers/graph3d';
import '../../src/client/components/renderers/notebook';
import '../../src/client/components/unified-drawer';
import { $activeRenderer, currentPermalink, hydrateFromUrl } from '../../src/client/core/store';
import { eventBus } from '../../src/client/core/events';
import { advanceTour, dismissTour, TOUR_INITIAL, TOUR_STEPS } from '../../src/client/core/tour';

const mount = async () => {
  const el = document.createElement('s-unified-drawer');
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
};

afterEach(() => {
  document.body.innerHTML = '';
  location.hash = '';
  hydrateFromUrl();
  eventBus.emit('drawer:state', {});
  $activeRenderer.set('graph-3d');
});

describe('unified drawer capability index and permalinks', () => {
  it('exposes every drawer section and one-click searchable commands', async () => {
    const el = await mount();
    const sections = [...el.shadowRoot!.querySelectorAll('.rail button')].map((b) =>
      b.getAttribute('data-section')
    );
    expect(sections).toEqual(['chat', 'knowledge', 'agent', 'operate']);

    const indexButton = el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="drawer-index"]');
    indexButton?.click();
    await el.updateComplete;
    const optionIds = () =>
      [...el.shadowRoot!.querySelectorAll('[role="option"]')].map((b) => b.getAttribute('data-id'));
    expect(optionIds()).toEqual(expect.arrayContaining(['panel.chat', 'panel.knowledge', 'panel.agent', 'panel.operate']));

    const input = el.shadowRoot!.querySelector<HTMLInputElement>('.capability-index input')!;
    input.value = 'notebook';
    input.dispatchEvent(new Event('input'));
    await el.updateComplete;
    expect(optionIds()).toContain('renderer.notebook');

    el.shadowRoot!.querySelector<HTMLButtonElement>('[role="option"][data-id="renderer.notebook"]')?.click();
    await el.updateComplete;
    expect($activeRenderer.get()).toBe('notebook');
    expect(el.shadowRoot!.querySelector('.capability-index')).toBeNull();
  });

  it('mirrors the open section into the full-state permalink and restores it', async () => {
    const el = await mount();
    el.open('knowledge');
    expect(currentPermalink()).toContain('drawer=knowledge');

    el.close();
    expect(currentPermalink()).not.toContain('drawer=');

    location.hash = '#drawer=agent&drawerTab=approvals';
    hydrateFromUrl();
    const restored = await mount();
    expect(restored.hidden).toBe(false);
    expect(restored.shadowRoot?.querySelector('.rail button[data-section="agent"]')?.getAttribute('aria-selected')).toBe('true');
    expect(currentPermalink()).toContain('drawerTab=approvals');
  });
});

describe('first-run tour', () => {
  it('advances ask → Why? → drawer and then becomes inactive', () => {
    let state = TOUR_INITIAL;
    expect(TOUR_STEPS.map((s) => s.id)).toEqual(['ask', 'why', 'drawer']);
    for (let i = 0; i < TOUR_STEPS.length - 1; i += 1) {
      state = advanceTour(state);
      expect(state.active).toBe(true);
    }
    expect(advanceTour(state).active).toBe(false);
    expect(dismissTour().active).toBe(false);
  });
});
