import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, clampIndex, diffValues, parseJson } from '../../src/client/components/studio/studio-api';
import '../../src/client/components/studio/focus-bags';
import '../../src/client/components/studio/trace-replay';

const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
};

function mockFetch(handler: (url: string) => { status?: number; body: unknown }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const { status = 200, body } = handler(url);
      return { ok: status < 300, status, json: async () => body } as Response;
    })
  );
}

describe('studio-api helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('diffValues reports nested, array, added and removed changes', () => {
    const diff = diffValues({ a: 1, b: { c: 2 }, gone: true, list: [1, 2] }, { a: 1, b: { c: 3 }, list: [1, 9, 4], added: 'x' });
    const byPath = Object.fromEntries(diff.map((d) => [d.path, d]));
    expect(byPath['b.c']).toEqual({ path: 'b.c', before: 2, after: 3 });
    expect(byPath['gone']?.after).toBeUndefined();
    expect(byPath['added']?.before).toBeUndefined();
    expect(byPath['list[1]']).toEqual({ path: 'list[1]', before: 2, after: 9 });
    expect(byPath['list[2]']?.after).toBe(4);
    expect(diffValues({ a: 1 }, { a: 1 })).toEqual([]);
  });

  it('clampIndex bounds stepping', () => {
    expect(clampIndex(-1, 3)).toBe(0);
    expect(clampIndex(9, 3)).toBe(2);
    expect(clampIndex(5, 0)).toBe(0);
  });

  it('parseJson throws a labelled error', () => {
    expect(parseJson('{"a":1}')).toEqual({ a: 1 });
    expect(() => parseJson('{nope')).toThrow(/Invalid JSON/);
  });

  it('api surfaces the server error message and sends the tenant header', async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, headers: init?.headers as Record<string, string> });
        return { ok: false, status: 400, json: async () => ({ error: 'Economy not initialized' }) } as Response;
      })
    );
    await expect(api('/v1/economy/state')).rejects.toThrow('Economy not initialized');
    expect(calls[0]?.headers['x-tenant-id']).toBe('default');
  });
});

describe('studio panels (DOM)', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    vi.unstubAllGlobals();
  });

  it('s-trace-replay loads events and steps with clamp', async () => {
    mockFetch((url) => {
      if (url.includes('/trace/stages')) return { body: { stages: ['perceive', 'admit'] } };
      if (url.includes('/trace/events')) return { body: { events: [{ stage: 'perceive' }, { stage: 'admit' }] } };
      return { status: 404, body: { error: 'unknown' } };
    });
    const el = document.createElement('s-trace-replay') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    container.appendChild(el);
    await flush();
    await el.updateComplete;
    const api_ = (el as unknown as { surfaceApi?: unknown }).surfaceApi;
    void api_;
    const testApi = (window as unknown as { __testApi: Record<string, Record<string, unknown>> }).__testApi['trace-replay'] as {
      events: () => unknown[];
      step: (n: number) => void;
      index: () => number;
    };
    expect(testApi.events()).toHaveLength(2);
    testApi.step(99);
    expect(testApi.index()).toBe(1);
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain('admit');
  });

  it('s-focus-bags renders bag ids from the API', async () => {
    mockFetch((url) => {
      if (url === '/v1/focus/bags') return { body: { bags: ['attention', 'working'] } };
      if (url === '/v1/focus/state') return { body: { active: true } };
      return { status: 404, body: { error: 'unknown' } };
    });
    const el = document.createElement('s-focus-bags') as HTMLElement;
    container.appendChild(el);
    await flush();
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain('attention');
    expect(el.shadowRoot?.textContent).toContain('working');
  });

  it('s-focus-bags teaches the first action with an empty state when no bags exist (TODO36 P4)', async () => {
    mockFetch((url) => {
      if (url === '/v1/focus/bags') return { body: { bags: [] } };
      if (url === '/v1/focus/state') return { body: { active: true } };
      return { status: 404, body: { error: 'unknown' } };
    });
    const el = document.createElement('s-focus-bags') as HTMLElement;
    container.appendChild(el);
    await flush();
    await el.updateComplete;
    const empty = el.shadowRoot?.querySelector('s-empty-state');
    expect(empty?.getAttribute('heading')).toBe('No focus bags yet');
    expect(empty?.getAttribute('description')).toContain('create it');
  });
});
