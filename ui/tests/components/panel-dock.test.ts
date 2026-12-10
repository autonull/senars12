import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/panel-dock';
import '../../src/client/components/s-search-panel';
import { $panels, togglePanel } from '../../src/client/core/store';

const setOpen = (id: string, open: boolean) => {
  const panels = new Map($panels.get());
  const current = panels.get(id);
  if (current) panels.set(id, { ...current, open });
  $panels.set(panels);
};

afterEach(() => {
  document.body.innerHTML = '';
  for (const id of [...$panels.get().keys()]) setOpen(id, false);
});

describe('panel-dock rendering', () => {
  it('mounts the panel-defs component for an open panel (staticHtml tag)', async () => {
    setOpen('search', true);
    const el = document.createElement('panel-dock') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    document.body.appendChild(el);
    await el.updateComplete;
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('s-search-panel')).not.toBeNull();
  });

  it('follows panel toggles after mount (active-tab sync)', async () => {
    const el = document.createElement('panel-dock') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('s-search-panel')).toBeNull();

    togglePanel('search');
    await el.updateComplete;
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('s-search-panel')).not.toBeNull();
  });

  it('re-renders tabs when a second panel toggles while mounted', async () => {
    setOpen('search', true);
    const el = document.createElement('panel-dock') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    document.body.appendChild(el);
    await el.updateComplete;
    await el.updateComplete;
    expect(el.shadowRoot?.querySelectorAll('.tab')).toHaveLength(1);

    togglePanel('chat');
    await el.updateComplete;
    await el.updateComplete;
    const labels = [...(el.shadowRoot?.querySelectorAll('.tab') ?? [])].map((t) => t.textContent);
    expect(labels.some((l) => l?.includes('Search'))).toBe(true);
    expect(labels.some((l) => l?.includes('Chat'))).toBe(true);
  });
});
