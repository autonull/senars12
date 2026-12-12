import {
  bingSearch,
  braveApiKey,
  duckDuckGoSearch,
  SEARCH_PROVIDERS,
  type SearchProvider,
  searchWeb,
  type WebSearchResult,
} from '@senars/motor';
import { createWebSearchTools } from '@senars/tools/adapters';
import { afterEach, describe, expect, it, vi } from 'vitest';

const results = (n: number): WebSearchResult[] =>
  Array.from({ length: n }, (_, i) => ({ title: `t${i}`, url: `https://e/${i}` }));

const provider = (
  name: string,
  search: (q: string, max: number) => Promise<WebSearchResult[]>,
  configured = true
): SearchProvider => ({ name, configured: () => configured, search });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('search provider registry', () => {
  it('fails over in order and reports which provider answered', async () => {
    const seen: string[] = [];
    const out = await searchWeb('q', 5, [
      provider('a', async () => {
        seen.push('a');
        throw new Error('down');
      }),
      provider('b', async (q, max) => {
        seen.push('b');
        return results(max);
      }),
      provider('c', async () => {
        seen.push('c');
        return results(1);
      }),
    ]);
    expect(seen).toEqual(['a', 'b']);
    expect(out.via).toBe('b');
    expect(out.results).toHaveLength(5);
  });

  it('reports via:none with every failure rather than throwing', async () => {
    const out = await searchWeb('q', 5, [
      provider('a', async () => {
        throw new Error('boom');
      }),
    ]);
    expect(out.via).toBe('none');
    expect(out.results).toEqual([]);
    expect(out.note).toContain('boom');
  });

  it('skips providers that are not configured', async () => {
    const out = await searchWeb('q', 5, [
      provider('a', async () => results(1), false),
      provider('b', async () => results(2)),
    ]);
    expect(out.via).toBe('b');
  });

  it('reports an empty chain instead of throwing', async () => {
    const out = await searchWeb('q', 5, [provider('a', async () => results(1), false)]);
    expect(out.via).toBe('none');
    expect(out.note).toContain('no provider configured');
  });

  it('an empty answer fails over instead of short-circuiting the chain', async () => {
    const seen: string[] = [];
    const out = await searchWeb('q', 5, [
      provider('a', async () => {
        seen.push('a');
        return [];
      }),
      provider('b', async () => {
        seen.push('b');
        return results(2);
      }),
    ]);
    expect(seen).toEqual(['a', 'b']);
    expect(out.via).toBe('b');
    expect(out.results).toHaveLength(2);
  });

  it('every provider empty reports via:none naming the empty providers', async () => {
    const out = await searchWeb('q obscure', 5, [provider('a', async () => [])]);
    expect(out.via).toBe('none');
    expect(out.results).toEqual([]);
    expect(out.note).toContain('a: no results');
  });

  it('passes the remaining chain budget to providers, capped at the fetch timeout', async () => {
    const seen: number[] = [];
    const out = await searchWeb(
      'q',
      5,
      [
        provider('a', async (_q, _m, timeoutMs?: number) => {
          seen.push(timeoutMs ?? -1);
          return results(1);
        }),
      ],
      60_000
    );
    expect(out.via).toBe('a');
    expect(seen).toEqual([15_000]);
  });

  it('the default chain budget bounds a single provider call', async () => {
    const seen: number[] = [];
    await searchWeb('q', 5, [
      provider('a', async (_q, _m, timeoutMs?: number) => {
        seen.push(timeoutMs ?? -1);
        return results(1);
      }),
    ]);
    expect(seen[0]).toBeGreaterThan(0);
    expect(seen[0]).toBeLessThanOrEqual(10_000);
  });

  it('stops the chain when the total budget is exhausted', async () => {
    const seen: string[] = [];
    let t = 1_000_000;
    const now = vi.spyOn(Date, 'now').mockImplementation(() => t);
    let out: Awaited<ReturnType<typeof searchWeb>>;
    try {
      out = await searchWeb(
        'q',
        5,
        [
          provider('a', async () => {
            seen.push('a');
            t += 60_000;
            return [];
          }),
          provider('b', async () => {
            seen.push('b');
            return results(1);
          }),
        ],
        10_000
      );
    } finally {
      now.mockRestore();
    }
    expect(seen).toEqual(['a']);
    expect(out.via).toBe('none');
    expect(out.note).toContain('deadline');
  });

  it('the default registry is ordered keyed-providers-first with keyless fallbacks', () => {
    expect(SEARCH_PROVIDERS.map((p) => p.name)).toEqual(['tavily', 'brave', 'duckduckgo', 'bing']);
    expect(SEARCH_PROVIDERS.at(-1)?.configured()).toBe(true);
  });

  it('brave reads BRAVE_API_KEY and falls back to the generic alias', () => {
    vi.stubEnv('BRAVE_API_KEY', '');
    vi.stubEnv('WEB_SEARCH_API_KEY', 'generic');
    expect(braveApiKey()).toBe('generic');
    vi.stubEnv('BRAVE_API_KEY', 'specific');
    expect(braveApiKey()).toBe('specific');
  });
});

describe('keyless provider parsers', () => {
  const stubFetch = (html: string, status = 200) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(html, { status }))
    );

  it('bing parses result blocks and decodes the ck/a target URL', async () => {
    stubFetch(
      '<li class="b_algo"><h2><a href="https://www.bing.com/ck/a?u=a1aHR0cHM6Ly9lbi53aWtpcGVkaWEub3JnL3dpa2kvUGFyaXM&amp;ntb=1">Paris - Wikipedia</a></h2><p>Paris is the capital of France.</p></li>'
    );
    await expect(bingSearch('capital of France')).resolves.toEqual([
      {
        title: 'Paris - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Paris',
        snippet: 'Paris is the capital of France.',
      },
    ]);
  });

  it('duckduckgo unusual-traffic challenge (202) is a provider failure, not an empty success', async () => {
    stubFetch('<html><body>anomaly modal</body></html>', 202);
    await expect(duckDuckGoSearch('capital of France')).rejects.toThrow(/202/);
  });
});

describe('nar web_search adapter', () => {
  it('delegates to the shared registry and passes the result count through', async () => {
    const calls: Array<[string, number]> = [];
    const tools = createWebSearchTools({
      providers: [
        provider('fake', async (q, max) => {
          calls.push([q, max]);
          return results(max);
        }),
      ],
    });
    const out = await tools.web_search.execute({ query: 'kittens', count: 3 }, {
      toolCallId: 't',
      messages: [],
    } as never);
    expect(calls).toEqual([['kittens', 3]]);
    expect(out).toMatchObject({ via: 'fake', query: 'kittens' });
  });

  it('surfaces a failed chain as a result, not a thrown error', async () => {
    const tools = createWebSearchTools({
      providers: [
        provider('fake', async () => {
          throw new Error('offline');
        }),
      ],
    });
    const out = await tools.web_search.execute({ query: 'q', count: 2 }, {
      toolCallId: 't',
      messages: [],
    } as never);
    expect(out).toMatchObject({ via: 'none', results: [] });
  });
});
