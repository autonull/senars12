import { afterEach, describe, expect, it, vi } from 'vitest';
import { Announcer } from '../../src/client/core/announcer';
import { OverlayManager } from '../../src/client/core/overlay-manager';

const makeOverlay = (withButton = true): HTMLElement => {
  const el = document.createElement('div');
  if (withButton) el.appendChild(document.createElement('button'));
  document.body.appendChild(el);
  return el;
};

const managers: OverlayManager[] = [];
const makeManager = (): OverlayManager => {
  const manager = new OverlayManager(document);
  managers.push(manager);
  return manager;
};

const pressEscape = (): void => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
};

const clickOutside = (): void => {
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
};

afterEach(() => {
  for (const manager of managers.splice(0)) manager.dispose();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('overlay manager', () => {
  it('tracks a stacking order and closes by id', () => {
    const manager = makeManager();
    manager.open({ id: 'toc', element: makeOverlay() });
    manager.open({ id: 'explain', element: makeOverlay() });
    expect(manager.stack()).toEqual(['toc', 'explain']);
    expect(manager.size()).toBe(2);
    expect(manager.isOpen('toc')).toBe(true);
    expect(manager.close('toc')).toBe(true);
    expect(manager.stack()).toEqual(['explain']);
    expect(manager.close('missing')).toBe(false);
  });

  it('re-opens an existing overlay to the top of the stack', () => {
    const manager = makeManager();
    const toc = makeOverlay();
    manager.open({ id: 'toc', element: toc });
    manager.open({ id: 'explain', element: makeOverlay() });
    manager.open({ id: 'toc', element: toc });
    expect(manager.stack()).toEqual(['explain', 'toc']);
  });

  it('notifies subscribers on open, close and reorder, and stops on unsubscribe', () => {
    const manager = makeManager();
    const changes: string[][] = [];
    const unsubscribe = manager.subscribe(() => changes.push(manager.stack()));
    manager.open({ id: 'toc', element: makeOverlay() });
    manager.open({ id: 'explain', element: makeOverlay() });
    manager.open({ id: 'toc', element: makeOverlay() });
    manager.close('explain');
    unsubscribe();
    manager.open({ id: 'settings', element: makeOverlay() });
    expect(changes).toEqual([['toc'], ['toc', 'explain'], ['explain', 'toc'], ['toc']]);
  });

  it('assigns increasing z-index by stacking order', () => {
    const manager = makeManager();
    const bottom = makeOverlay();
    const top = makeOverlay();
    manager.open({ id: 'bottom', element: bottom });
    manager.open({ id: 'top', element: top });
    expect(Number(top.style.zIndex)).toBeGreaterThan(Number(bottom.style.zIndex));
  });

  it('closes the topmost overlay on Escape', () => {
    const manager = makeManager();
    manager.open({ id: 'toc', element: makeOverlay() });
    manager.open({ id: 'explain', element: makeOverlay() });
    pressEscape();
    expect(manager.stack()).toEqual(['toc']);
  });

  it('leaves a pinned overlay alone on Escape and outside-click', () => {
    const manager = makeManager();
    const card = makeOverlay();
    manager.open({ id: 'card', element: card });
    manager.setPinned('card', true);
    expect(manager.pinned()).toEqual(['card']);
    expect(card.hasAttribute('data-pinned')).toBe(true);
    pressEscape();
    clickOutside();
    expect(manager.isOpen('card')).toBe(true);

    manager.setPinned('card', false);
    expect(card.hasAttribute('data-pinned')).toBe(false);
    pressEscape();
    expect(manager.isOpen('card')).toBe(false);
  });

  it('dismisses a non-modal on outside-click but not a modal', () => {
    const manager = makeManager();
    manager.open({ id: 'popover', element: makeOverlay() });
    clickOutside();
    expect(manager.isOpen('popover')).toBe(false);

    manager.open({ id: 'dialog', element: makeOverlay(), modal: true });
    clickOutside();
    expect(manager.isOpen('dialog')).toBe(true);
  });

  it('returns focus to the anchor on close', () => {
    const manager = makeManager();
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    anchor.focus();
    manager.open({ id: 'explain', element: makeOverlay(), anchor });
    expect(document.activeElement).not.toBe(anchor);
    manager.close('explain');
    expect(document.activeElement).toBe(anchor);
  });

  it('disposes every overlay and detaches listeners', () => {
    const manager = makeManager();
    manager.open({ id: 'toc', element: makeOverlay() });
    manager.open({ id: 'explain', element: makeOverlay() });
    manager.dispose();
    expect(manager.size()).toBe(0);
    pressEscape();
    expect(manager.size()).toBe(0);
  });

  it('announces focus-less popovers but not focus-moving overlays', () => {
    const announce = vi.spyOn(Announcer.getInstance(), 'announce').mockImplementation(() => {});
    const manager = makeManager();
    manager.open({ id: 'inspector', title: 'Inspector', element: makeOverlay(), autoFocus: false });
    manager.open({ id: 'settings', title: 'Settings', element: makeOverlay() });
    expect(announce).toHaveBeenCalledWith('Inspector opened');
    expect(announce).not.toHaveBeenCalledWith('Settings opened');

    manager.close('inspector');
    expect(announce).toHaveBeenCalledWith('Inspector closed');
  });

  it('reports modal presence and whether focus is inside an overlay', () => {
    const manager = makeManager();
    expect(manager.hasModal()).toBe(false);
    expect(manager.containsFocus()).toBe(false);

    manager.open({ id: 'settings', element: makeOverlay() });
    expect(manager.containsFocus()).toBe(true);

    manager.open({ id: 'approval', element: makeOverlay(), modal: true });
    expect(manager.hasModal()).toBe(true);

    manager.close();
    expect(manager.hasModal()).toBe(false);
  });

  describe('window default bounds (Batch 20, G4)', () => {
    it('docks a top-right default to the viewport edge', () => {
      const manager = makeManager();
      const vw = document.documentElement.clientWidth || 1200;
      manager.open({
        id: 'explain',
        element: makeOverlay(),
        window: {
          draggable: true,
          persist: true,
          defaultBounds: { anchor: 'top-right', y: 48, width: 440, height: 520 },
        },
      });
      expect(manager.getBounds('explain')).toEqual({
        x: vw - 440 - 16,
        y: 48,
        width: 440,
        height: 520,
      });
    });

    it('docks a top-left default at the given offset, clear of the cascade', () => {
      const manager = makeManager();
      manager.open({
        id: 'inspector',
        element: makeOverlay(),
        window: {
          draggable: true,
          persist: true,
          defaultBounds: { anchor: 'top-left', x: 16, y: 48, width: 400, height: 480 },
        },
      });
      manager.open({
        id: 'explain',
        element: makeOverlay(),
        window: {
          draggable: true,
          persist: true,
          defaultBounds: { anchor: 'top-right', y: 48, width: 440, height: 520 },
        },
      });
      const inspector = manager.getBounds('inspector')!;
      const explain = manager.getBounds('explain')!;
      expect(inspector.x).toBe(16);
      expect(explain.x).toBeGreaterThanOrEqual(inspector.x + inspector.width);
    });

    it('clamps default height to the viewport', () => {
      const manager = makeManager();
      const vh = document.documentElement.clientHeight || 800;
      manager.open({
        id: 'explain',
        element: makeOverlay(),
        window: {
          draggable: true,
          persist: true,
          defaultBounds: { anchor: 'top-left', x: 16, y: 48, width: 400, height: 100_000 },
        },
      });
      expect(manager.getBounds('explain')!.height).toBeLessThanOrEqual(vh - 48 - 8);
    });
  });

  describe('modal scrim', () => {
    const scrim = () => document.querySelector<HTMLElement>('.overlay-scrim');

    it('paints beneath a modal, above everything it covers', () => {
      const manager = makeManager();
      const below = makeOverlay();
      const modal = makeOverlay();
      manager.open({ id: 'popover', element: below });
      manager.open({ id: 'settings', element: modal, modal: true });

      expect(scrim()).toBeTruthy();
      const scrimZ = Number(scrim()!.style.zIndex);
      expect(scrimZ).toBeGreaterThan(Number(below.style.zIndex));
      expect(scrimZ).toBeLessThan(Number(modal.style.zIndex));
    });

    it('captures pointer input so the workspace behind cannot be driven', () => {
      const manager = makeManager();
      const background = vi.fn();
      const behind = document.createElement('button');
      behind.addEventListener('mousedown', background);
      document.body.appendChild(behind);
      manager.open({ id: 'settings', element: makeOverlay(), modal: true });

      scrim()!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      expect(background).not.toHaveBeenCalled();
      // a modal is not dismissed by its backdrop
      expect(manager.isOpen('settings')).toBe(true);
    });

    it('leaves non-modal overlays without one, and takes it away with the modal', () => {
      const manager = makeManager();
      manager.open({ id: 'toc', element: makeOverlay() });
      expect(scrim()).toBeFalsy();

      manager.open({ id: 'settings', element: makeOverlay(), modal: true });
      expect(scrim()).toBeTruthy();
      manager.close('settings');
      expect(scrim()).toBeFalsy();
    });

    it('keeps the scrim while any modal is open, and disposes it', () => {
      const manager = makeManager();
      manager.open({ id: 'settings', element: makeOverlay(), modal: true });
      manager.open({ id: 'approval', element: makeOverlay(), modal: true });
      manager.close('approval');
      expect(scrim()).toBeTruthy();
      manager.dispose();
      expect(scrim()).toBeFalsy();
    });
  });
});
