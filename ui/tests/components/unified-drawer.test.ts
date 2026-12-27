import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/client/components/overlays/index';
import '../../src/client/components/renderers/graph3d';
import '../../src/client/components/renderers/notebook';
import '../../src/client/components/unified-drawer';
import { toolsPopoutUrl } from '../../src/client/components/unified-drawer';
import { eventBus } from '../../src/client/core/events';
import {
  nearestSheetSnap,
  sheetDragFraction,
  stepSheetSnap,
} from '../../src/client/core/sheet-snap';
import { $activeRenderer, currentPermalink, hydrateFromUrl } from '../../src/client/core/store';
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
  localStorage.removeItem('senars.drawer.pinned');
});

describe('unified drawer capability index and permalinks', () => {
  it('exposes every drawer section and one-click searchable commands', async () => {
    const el = await mount();
    const sections = [...el.shadowRoot!.querySelectorAll('.rail button')].map((b) =>
      b.getAttribute('data-section')
    );
    expect(sections).toEqual(['chat', 'knowledge', 'agent', 'operate']);

    const indexButton = el.shadowRoot!.querySelector<HTMLButtonElement>(
      '[data-action="drawer-index"]'
    );
    indexButton?.click();
    await el.updateComplete;
    const optionIds = () =>
      [...el.shadowRoot!.querySelectorAll('[role="option"]')].map((b) => b.getAttribute('data-id'));
    expect(optionIds()).toEqual(
      expect.arrayContaining(['panel.chat', 'panel.knowledge', 'panel.agent', 'panel.operate'])
    );

    const input = el.shadowRoot!.querySelector<HTMLInputElement>('.capability-index input')!;
    input.value = 'notebook';
    input.dispatchEvent(new Event('input'));
    await el.updateComplete;
    expect(optionIds()).toContain('renderer.notebook');

    el.shadowRoot!.querySelector<HTMLButtonElement>(
      '[role="option"][data-id="renderer.notebook"]'
    )?.click();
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
    expect(
      restored.shadowRoot
        ?.querySelector('.rail button[data-section="agent"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');
    expect(currentPermalink()).toContain('drawerTab=approvals');
  });

  it('pins the drawer open until explicitly unpinned and closed', async () => {
    localStorage.removeItem('senars.drawer.pinned');
    const el = await mount();
    expect(el.shadowRoot?.querySelector('details.drawer-more summary')?.textContent).toBe('More');
    el.open('knowledge');
    el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="drawer-pin"]')?.click();
    await el.updateComplete;
    expect(el.getAttribute('data-pinned')).toBe('true');
    expect(localStorage.getItem('senars.drawer.pinned')).toBe('true');

    el.close();
    expect(el.hidden).toBe(false);

    el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="drawer-close"]')?.click();
    await el.updateComplete;
    expect(el.hidden).toBe(true);
    expect(localStorage.getItem('senars.drawer.pinned')).toBeNull();
  });

  it('builds a detached tools URL and opens a pop-out window', async () => {
    expect(
      toolsPopoutUrl('http://localhost:3000/?x=1#lens=goal&drawer=chat', 'agent', 'approvals')
    ).toBe('http://localhost:3000/?x=1#lens=goal&drawer=agent&shell=chat&drawerTab=approvals');
    const el = await mount();
    el.open('operate');
    const opened: Window | null = {} as Window;
    const spy = vi.spyOn(window, 'open').mockReturnValue(opened);
    el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="drawer-popout"]')?.click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toContain('drawer=operate');
    expect(spy.mock.calls[0]?.[0]).toContain('shell=chat');
    spy.mockRestore();
  });

  it('snaps the mobile sheet to detents while dragging and from the keyboard', async () => {
    expect(nearestSheetSnap(0.4)).toBe(0.35);
    expect(nearestSheetSnap(0.65)).toBe(0.7);
    expect(nearestSheetSnap(0.9)).toBe(0.92);
    expect(sheetDragFraction(0.7, -200, 1000)).toBeCloseTo(0.9);
    expect(sheetDragFraction(0.7, 800, 1000)).toBe(0.35);
    expect(stepSheetSnap(0.7, 1)).toBe(0.92);
    expect(stepSheetSnap(0.35, -1)).toBe(0.35);

    const el = await mount();
    const handle = el.shadowRoot!.querySelector<HTMLElement>('.sheet-handle')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await el.updateComplete;
    expect(el.style.getPropertyValue('--sheet-height')).toBe('92vh');
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(el.style.getPropertyValue('--sheet-height')).toBe('70vh');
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
