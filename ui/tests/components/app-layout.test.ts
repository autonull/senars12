import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/app-layout';
import { dispatchCommand } from '../../src/client/core/commands';
import { eventBus } from '../../src/client/core/events';
import { $aspect, $selectedEdgeId, $selectedNodeId } from '../../src/client/core/store';

afterEach(() => {
  document.body.innerHTML = '';
  $selectedNodeId.set(null);
  $selectedEdgeId.set(null);
});

const overlays = () =>
  (
    window as unknown as {
      __testApi?: {
        overlays?: { isOpen(id: string): boolean; pinned(): string[] };
      };
    }
  ).__testApi?.overlays;

const mount = async () => {
  const el = document.createElement('app-layout');
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
};

describe('app-layout inspector wiring (0.4)', () => {
  it('opens the inspector while a node is selected and closes it when cleared', async () => {
    await mount();
    expect(overlays()?.isOpen('inspector')).toBe(false);

    $selectedNodeId.set('n1');
    expect(overlays()?.isOpen('inspector')).toBe(true);

    $selectedNodeId.set(null);
    expect(overlays()?.isOpen('inspector')).toBe(false);
  });

  it('follows an edge selection too', async () => {
    await mount();
    $selectedEdgeId.set('a->b');
    expect(overlays()?.isOpen('inspector')).toBe(true);
  });

  it('routes composer:focus to the docked composer, floating stays inert (U2)', async () => {
    const el = await mount();
    const docked = el.shadowRoot?.querySelector('senars-composer[placement="docked"]') as
      | (HTMLElement & { updateComplete: Promise<unknown>; shadowRoot: ShadowRoot | null })
      | null;
    const floating = el.shadowRoot?.querySelector('senars-composer[placement="floating"]') as
      | (HTMLElement & { updateComplete: Promise<unknown>; shadowRoot: ShadowRoot | null })
      | null;
    expect(docked).not.toBeNull();
    expect(floating).not.toBeNull();
    expect(floating?.shadowRoot?.querySelector('.composer')).toBeNull();

    eventBus.emit('composer:focus', { refs: ['block-1'] });
    await docked?.updateComplete;
    await floating?.updateComplete;
    // One visible response: docked gains the context ref, floating stays closed.
    expect(docked?.shadowRoot?.querySelector('.context-title')?.textContent).toContain('block-1');
    expect(floating?.shadowRoot?.querySelector('.composer')).toBeNull();

    eventBus.emit('composer:open', {});
    await floating?.updateComplete;
    expect(floating?.shadowRoot?.querySelector('.composer')).not.toBeNull();
  });

  it('shows the legible empty state before any node exists (U4)', async () => {
    const el = await mount();
    const overlay = el.shadowRoot?.querySelector('.empty-overlay');
    expect(overlay).not.toBeNull();
    const emptyState = overlay?.querySelector('s-empty-state');
    expect(emptyState?.getAttribute('heading')).toBe('SeNARS Cognitive HUD');
    expect(emptyState?.getAttribute('description')).toContain('Send a message');
    expect(overlay?.querySelector('s-button')?.textContent).toContain('Send a message');
  });

  it('pressing / focuses the docked composer (N11)', async () => {
    const el = await mount();
    const docked = el.shadowRoot?.querySelector('senars-composer[placement="docked"]') as
      | (HTMLElement & { updateComplete: Promise<unknown>; shadowRoot: ShadowRoot | null })
      | null;
    const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => requestAnimationFrame(r));
    await docked?.updateComplete;
    expect(docked?.shadowRoot?.activeElement?.classList.contains('chat-input')).toBe(true);
  });

  it('typing / inside an input is not intercepted (N11)', async () => {
    await mount();
    const input = document.createElement('input');
    document.body.appendChild(input);
    const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('digit keys still switch aspects (N11 regression)', async () => {
    await mount();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true, cancelable: true }));
    expect($aspect.get()).toBe('neighborhood');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true }));
    expect($aspect.get()).toBe('content');
  });

  it('pins and unpins the top overlay through the pin command (§4.5)', async () => {
    await mount();
    expect(dispatchCommand('overlay.palette')).toBe(true);
    expect(overlays()?.isOpen('palette')).toBe(true);

    expect(dispatchCommand('overlay.pin')).toBe(true);
    expect(overlays()?.pinned()).toEqual(['palette']);

    expect(dispatchCommand('overlay.pin')).toBe(true);
    expect(overlays()?.pinned()).toEqual([]);
  });
});
