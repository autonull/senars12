import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/overlays/settings';
import { eventBus } from '../../src/client/core/events';
import { overlayDescriptor } from '../../src/client/core/overlay-registry';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('settings overlay', () => {
  it('registers a modal, palette-hidden (Advanced) configuration overlay', () => {
    const descriptor = overlayDescriptor('settings');
    expect(descriptor).toMatchObject({
      id: 'settings',
      title: 'Configuration',
      modal: true,
      capability: 'uiControl',
      hiddenInPalette: true,
    });
    expect(descriptor?.tag).toBe('s-settings');
  });

  it('hosts the config form and closes through the overlay host', async () => {
    const el = document.createElement('s-settings');
    document.body.appendChild(el);
    await el.updateComplete;

    const config = el.shadowRoot?.querySelector('config-hud');
    expect(config).toBeTruthy();

    const closed: string[] = [];
    const unsubscribe = eventBus.on('overlay:close', ({ id }) => id && closed.push(id));
    config?.dispatchEvent(new CustomEvent('s-close', { bubbles: true, composed: true }));
    unsubscribe();
    expect(closed).toEqual(['settings']);
  });
});
