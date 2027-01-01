import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/views/index';
import { $urlState, hydrateFromUrl } from '../../src/client/core/store';
import {
  $viewOptions,
  hydrateViewOptions,
  resetViewOptions,
  setViewOption,
  viewOptionsFor,
} from '../../src/client/core/view-options';
import { parseUrlState, serializeUrlState } from '../../src/client/core/workspace-address';
import { readWorkspaceState } from '../../src/client/core/workspace-state';
import type { CodeDataset, DiffDataset, SeriesDataset, TableDataset, TextDataset, TreeDataset } from '../../src/client/core/view-spec';

const table: TableDataset = {
  kind: 'table',
  columns: [
    { id: 'term', label: 'Term' },
    { id: 'priority', label: 'Priority' },
  ],
  rows: [
    { id: 'r0', term: 'cat', priority: 2 },
    { id: 'r1', term: 'dog', priority: 1 },
  ],
};

const series: SeriesDataset = {
  kind: 'series',
  series: [{ id: 'hz', label: 'Hz', values: [1, 2, 3] }],
};

const code: CodeDataset = { kind: 'code', lines: ['<a --> b>.', '<b --> c>.'] };
const diff: DiffDataset = {
  kind: 'diff',
  lines: [
    { kind: 'del', text: '<a --> b>.' },
    { kind: 'add', text: '<a --> c>.' },
  ],
};
const text: TextDataset = { kind: 'text', lines: ['one', 'two'] };
const tree: TreeDataset = {
  kind: 'tree',
  roots: [{ id: 'root', label: 'root', children: [{ id: 'child', label: 'child' }] }],
};

const mountView = async <T extends HTMLElement>(
  tag: string,
  props: Record<string, unknown>
): Promise<T> => {
  const el = document.createElement(tag) as T;
  Object.assign(el, props);
  document.body.appendChild(el);
  await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
  return el;
};

describe('view options', () => {
  const clearHash = () => window.history.replaceState(null, '', window.location.pathname);

  beforeEach(clearHash);
  afterEach(() => {
    clearHash();
    resetViewOptions();
    $urlState.set({ lens: 'belief' });
    localStorage.removeItem('senars.view.options');
    localStorage.removeItem('senars.workspace.state.v1');
  });

  it('mirrors into workspace state and URL, and hydrates from the hash', () => {
    window.location.hash = 'lens=belief&viewOptions=%7B%22table%22%3A%7B%22density%22%3A%22compact%22%7D%7D';
    hydrateFromUrl();
    expect(viewOptionsFor('table').density).toBe('compact');
    expect($urlState.get().viewOptions?.table?.density).toBe('compact');

    setViewOption('series', 'legend', false);
    expect($urlState.get().viewOptions?.series?.legend).toBe(false);
    expect(readWorkspaceState().state.viewOptions.series?.legend).toBe(false);
    expect(JSON.parse(localStorage.getItem('senars.view.options') ?? '{}').series.legend).toBe(false);
  });

  it('serializes and parses view options through the URL schema', () => {
    const hash = serializeUrlState({
      lens: 'belief',
      viewOptions: { code: { lineNumbers: false, wrap: true } },
    });
    expect(parseUrlState(`#${hash}`).state.viewOptions).toEqual({
      code: { lineNumbers: false, wrap: true },
    });
  });

  it('resets one shape or all shapes', () => {
    setViewOption('table', 'density', 'compact');
    setViewOption('series', 'legend', false);
    resetViewOptions('table');
    expect(viewOptionsFor('table').density).toBe('comfortable');
    expect(viewOptionsFor('series').legend).toBe(false);
    resetViewOptions();
    expect(viewOptionsFor('series').legend).toBe(true);
  });

  it('hydrates merged options', () => {
    hydrateViewOptions({ table: { wrap: false } });
    expect(viewOptionsFor('table').wrap).toBe(false);
    expect($viewOptions.get().table?.wrap).toBe(false);
  });
});

describe('view option adapters', () => {
  const mounted: HTMLElement[] = [];
  afterEach(() => {
    for (const el of mounted.splice(0)) el.remove();
  });

  const render = async <T extends HTMLElement>(tag: string, props: Record<string, unknown>) => {
    const el = await mountView<T>(tag, props);
    mounted.push(el);
    return el;
  };

  it('applies table density, wrap, aria-sort and keyboard sorting', async () => {
    const el = await render<HTMLElement & { updateComplete: Promise<unknown> }>('s-table', {
      data: table,
      options: { ...viewOptionsFor('table'), density: 'compact', wrap: false },
    });
    const tableEl = el.shadowRoot?.querySelector('table')!;
    expect(tableEl.classList.contains('compact')).toBe(true);
    expect(tableEl.classList.contains('nowrap')).toBe(true);
    const header = el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="sort-column"]')!;
    const th = el.shadowRoot?.querySelector('th')!;
    expect(th.getAttribute('aria-sort')).toBe('none');
    header.focus();
    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;
    expect(th.getAttribute('aria-sort')).toBe('ascending');
    expect([...el.shadowRoot!.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent)).toEqual([
      'cat',
      'dog',
    ]);
    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;
    expect(th.getAttribute('aria-sort')).toBe('descending');
    expect([...el.shadowRoot!.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent)).toEqual([
      'dog',
      'cat',
    ]);
  });

  it('applies series grid, fill and legend toggles', async () => {
    const el = await render<HTMLElement & { updateComplete: Promise<unknown> }>('s-series', {
      data: series,
      options: { ...viewOptionsFor('series'), grid: false, fill: false, legend: false },
    });
    expect(el.shadowRoot?.querySelector('.grid')).toBeNull();
    expect(el.shadowRoot?.querySelector('.fill')).toBeNull();
    expect(el.shadowRoot?.querySelector('.legend')).toBeNull();
  });

  it('applies code line numbers and wrap', async () => {
    const el = await render<HTMLElement & { updateComplete: Promise<unknown> }>('s-code', {
      data: code,
      options: { ...viewOptionsFor('code'), lineNumbers: false, wrap: true },
    });
    expect(el.shadowRoot?.querySelector('.gutter')).toBeNull();
    expect(el.shadowRoot?.querySelector('.line.wrap')).toBeTruthy();
  });

  it('applies diff wrap and text wrap', async () => {
    const diffEl = await render<HTMLElement & { updateComplete: Promise<unknown> }>('s-diff', {
      data: diff,
      options: { ...viewOptionsFor('diff'), wrap: true },
    });
    expect(diffEl.shadowRoot?.querySelector('.row.wrap')).toBeTruthy();
    const textEl = await render<HTMLElement & { updateComplete: Promise<unknown> }>('s-text', {
      data: text,
      options: { ...viewOptionsFor('text'), wrap: false },
    });
    expect(textEl.shadowRoot?.querySelector('pre.nowrap')).toBeTruthy();
  });

  it('applies tree density', async () => {
    const el = await render<HTMLElement & { updateComplete: Promise<unknown> }>('s-tree', {
      data: tree,
      options: { ...viewOptionsFor('tree'), density: 'compact' },
    });
    expect(el.shadowRoot?.querySelector('ul.tree.density-compact')).toBeTruthy();
  });
});
