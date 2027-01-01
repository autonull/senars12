import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/views/index';
import '../../src/client/components/primitives/empty-state';
import { $selectedNodeId, $viewSelection } from '../../src/client/core/store';
import { surfaceFor } from '../../src/client/core/surface-registry';
import { ViewHost } from '../../src/client/core/view-host';
import type {
  SeriesDataset,
  TableDataset,
  ViewDataset,
  ViewSpec,
} from '../../src/client/core/view-spec';
import { resetViewOptions, setViewOption, viewOptionsFor } from '../../src/client/core/view-options';

const series: SeriesDataset = {
  kind: 'series',
  series: [{ id: 'hz', label: 'Hz', values: [1, 2, 3] }],
};

const table: TableDataset = {
  kind: 'table',
  columns: [{ id: 'term', label: 'Term' }],
  rows: [
    { id: 'r0', term: 'cat' },
    { id: 'r1', term: 'dog' },
  ],
};

function source(data: ViewDataset) {
  let value = data;
  const subscribers = new Set<() => void>();
  return {
    get: () => value,
    subscribe: (fn: () => void) => {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    set: (next: ViewDataset) => {
      value = next;
      for (const fn of subscribers) fn();
    },
  };
}

describe('view host', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    $selectedNodeId.set(null);
  });

  afterEach(() => {
    container.remove();
    resetViewOptions();
  });

  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  it('registers as a surface with the view tag', () => {
    expect(surfaceFor('view')?.id).toBe('view');
    expect(customElements.get('s-view')).toBe(ViewHost);
  });

  const mount = async (spec: ViewSpec, budget: 'full' | 'embedded' = 'full'): Promise<ViewHost> => {
    const el = document.createElement('s-view') as ViewHost;
    container.appendChild(el);
    await el.updateComplete;
    el.budget = budget;
    el.spec = spec;
    await el.updateComplete;
    await tick();
    await el.updateComplete;
    return el;
  };

  it('mounts the adapter for the default shape', async () => {
    const el = await mount({
      id: 't',
      title: 'Test',
      shapes: ['series', 'table'],
      source: source(series),
    });
    expect(el.shadowRoot?.querySelector('s-series')).toBeTruthy();
  });

  it('mounts the compact adapter for the embedded budget', async () => {
    const spec = { id: 't', title: 'Test', shapes: ['series'] as const, source: source(series) };
    const el = await mount(spec, 'embedded');
    expect(el.shadowRoot?.querySelector('s-sparkline')).toBeTruthy();
  });

  it('renders a single-row table as key-value in the compact table adapter', async () => {
    const single = {
      kind: 'table' as const,
      columns: [
        { id: 'term', label: 'Term' },
        { id: 'priority', label: 'Priority' },
      ],
      rows: [{ id: 'r0', term: 'cat', priority: 0.5 }],
    };
    const el = await mount(
      { id: 't', title: 'Test', shapes: ['table'], source: source(single) },
      'embedded'
    );
    const kv = el.shadowRoot?.querySelector('s-table-mini')?.shadowRoot?.querySelector('dl');
    expect(kv?.querySelector('dt')?.textContent).toBe('Term');
  });

  it('switches shape through the chrome switcher', async () => {
    const el = await mount({
      id: 't',
      title: 'Test',
      shapes: ['series', 'table'],
      source: source(series),
    });
    const button = [
      ...(el.shadowRoot?.querySelectorAll<HTMLButtonElement>('.shape-btn') ?? []),
    ].find((btn) => btn.textContent?.trim() === 'table');
    button?.click();
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('s-table')).toBeTruthy();
  });

  it('renders the empty slot when the dataset is empty', async () => {
    const el = await mount({
      id: 't',
      title: 'Test',
      shapes: ['series'],
      source: source({ kind: 'series', series: [] }),
    });
    expect(el.shadowRoot?.querySelector('.slot')?.getAttribute('role')).toBe('status');
    expect(el.shadowRoot?.querySelector('.slot')?.textContent).toContain(
      'No content for Test yet'
    );
  });

  it('renders a named empty state through s-empty-state', async () => {
    const el = await mount({
      id: 't',
      title: 'Test',
      shapes: ['series'],
      source: source({ kind: 'series', series: [] }),
      states: { empty: { icon: 'brain', heading: 'Nothing here', description: 'Send a message' } },
    });
    const state = el.shadowRoot?.querySelector('s-empty-state');
    expect(el.shadowRoot?.querySelector('.slot')?.getAttribute('role')).toBe('status');
    expect(state?.getAttribute('heading')).toBe('Nothing here');
    expect(state?.getAttribute('description')).toBe('Send a message');
  });

  it('renders the loading slot while the source reports loading', async () => {
    const el = await mount({
      id: 't',
      title: 'Test',
      shapes: ['series'],
      source: { get: () => series, loading: () => true },
      states: { loading: { heading: 'Loading…' } },
    });
    expect(el.shadowRoot?.querySelector('.slot')?.getAttribute('role')).toBe('status');
    expect(el.shadowRoot?.querySelector('s-empty-state')?.getAttribute('heading')).toBe('Loading…');
  });

  it('falls back to generic text when a slot has no template', async () => {
    const el = await mount({
      id: 't',
      title: 'Test',
      shapes: ['series'],
      source: { get: () => series, loading: () => true },
    });
    expect(el.shadowRoot?.querySelector('s-empty-state')).toBeNull();
    expect(el.shadowRoot?.querySelector('.slot')?.textContent).toContain('Loading…');
  });

  it('stores an adapter row selection in the shared selection atom', async () => {
    const el = await mount({ id: 't', title: 'Test', shapes: ['table'], source: source(table) });
    const adapter = el.shadowRoot?.querySelector('s-table');
    const row = adapter?.shadowRoot?.querySelector('tbody tr') as HTMLElement | undefined;
    row?.click();
    expect($viewSelection.get().focus).toBe('r0');
  });

  it('re-renders when the source notifies', async () => {
    const src = source({ kind: 'series', series: [] });
    const el = await mount({ id: 't', title: 'Test', shapes: ['series'], source: src });
    expect(el.shadowRoot?.querySelector('.slot')).toBeTruthy();
    src.set(series);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('s-series')).toBeTruthy();
  });

  it('drops the chrome in bare mode but keeps the adapter', async () => {
    const el = await mount({ id: 't', title: 'Test', shapes: ['series'], source: source(series) });
    expect(el.shadowRoot?.querySelector('.chrome')).toBeTruthy();
    el.chrome = false;
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('.chrome')).toBeNull();
    expect(el.shadowRoot?.querySelector('s-series')).toBeTruthy();
  });

  it('exposes shape-specific view settings and persists them', async () => {
    const el = await mount({ id: 't', title: 'Test', shapes: ['table'], source: source(table) });
    const settings = el.shadowRoot?.querySelector('details.view-settings');
    expect(settings).toBeTruthy();
    const select = settings?.querySelector<HTMLSelectElement>('select');
    expect(select).toBeTruthy();
    select!.value = 'compact';
    select!.dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    expect(viewOptionsFor('table').density).toBe('compact');
    const adapter = el.shadowRoot?.querySelector('s-table') as HTMLElement & {
      options?: { density: string };
    };
    expect(adapter.options?.density).toBe('compact');
    expect(localStorage.getItem('senars.view.options')).toContain('compact');
  });

  it('sorts table rows by column when sortable', async () => {
    const el = await mount({ id: 't', title: 'Test', shapes: ['table'], source: source(table) });
    const adapter = el.shadowRoot?.querySelector('s-table')!;
    const header = adapter.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="sort-column"]');
    header?.click();
    await adapter.updateComplete;
    expect(
      [...(adapter.shadowRoot?.querySelectorAll('tbody tr td') ?? [])].map((cell) => cell.textContent)
    ).toEqual(['cat', 'dog']);
    header?.click();
    await adapter.updateComplete;
    expect(
      [...(adapter.shadowRoot?.querySelectorAll('tbody tr td') ?? [])].map((cell) => cell.textContent)
    ).toEqual(['dog', 'cat']);
  });

  it('passes series display toggles through view options', async () => {
    setViewOption('series', 'legend', false);
    const el = await mount({ id: 't', title: 'Test', shapes: ['series'], source: source(series) });
    expect(el.shadowRoot?.querySelector('s-series')?.shadowRoot?.querySelector('.legend')).toBeNull();
  });

  it('resets per-shape and all view options from the settings menu', async () => {
    setViewOption('table', 'density', 'compact');
    setViewOption('series', 'legend', false);
    const el = await mount({ id: 't', title: 'Test', shapes: ['table'], source: source(table) });
    const resetShape = el.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-action="reset-view-options"]'
    );
    expect(resetShape).toBeTruthy();
    resetShape!.click();
    await el.updateComplete;
    expect(viewOptionsFor('table').density).toBe('comfortable');
    expect(viewOptionsFor('series').legend).toBe(false);
    const resetAll = el.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-action="reset-all-view-options"]'
    );
    resetAll!.click();
    await el.updateComplete;
    expect(viewOptionsFor('series').legend).toBe(true);
  });

  it('hides settings controls that the embedded adapter ignores', async () => {
    const el = await mount(
      { id: 't', title: 'Test', shapes: ['table'], source: source(table) },
      'embedded'
    );
    expect(el.shadowRoot?.querySelector('s-table-mini')).toBeTruthy();
    expect(el.shadowRoot?.querySelector('details.view-settings')).toBeNull();
  });
});
