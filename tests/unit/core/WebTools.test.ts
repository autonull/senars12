import { BUILTIN_TOOLS, type CmdArgSet, type ToolResult } from '@senars/motor';
import { describe, expect, it, vi } from 'vitest';

const execute = async (name: string, args: CmdArgSet): Promise<ToolResult> => {
  const tool = BUILTIN_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`tool not found: ${name}`);
  return await tool.execute(args);
};

describe('web tools', () => {
  it('search requires a query', async () => {
    const res = await execute('search', { args: [] });
    expect(res.success).toBe(false);
    expect(res.error).toContain('search requires a query');
  });

  it('tavily_search reports a missing key without failing', async () => {
    const saved = process.env.TAVILY_API_KEY;
    delete process.env.TAVILY_API_KEY;
    const res = await execute('tavily_search', { args: ['"test query"'] });
    if (saved) process.env.TAVILY_API_KEY = saved;
    expect(res.success).toBe(true);
    expect((res.content as { note?: string }).note).toContain('TAVILY_API_KEY not set');
  });

  // TODO21 area E (search-crutch audit evidence): every keyed-provider
  // outcome carries `via` + `results` so the bot's tool-result line parses
  // provider status — a missing-key outcome without `via` rendered as
  // `unknown results=0` in saved battery transcripts (provider-zero masking).
  it('keyed outcomes carry via on the missing-key branch (tavily + brave)', async () => {
    const saved = {
      tavily: process.env.TAVILY_API_KEY,
      brave: process.env.BRAVE_API_KEY,
      generic: process.env.WEB_SEARCH_API_KEY,
    };
    delete process.env.TAVILY_API_KEY;
    delete process.env.BRAVE_API_KEY;
    delete process.env.WEB_SEARCH_API_KEY;
    try {
      const tavily = await execute('tavily_search', { args: ['"q"'] });
      expect(tavily.content).toMatchObject({ query: 'q', via: 'tavily', results: [] });
      const brave = await execute('brave_search', { args: ['"q"'] });
      expect(brave.content).toMatchObject({ query: 'q', via: 'brave', results: [] });
    } finally {
      for (const [k, v] of [
        ['TAVILY_API_KEY', saved.tavily],
        ['BRAVE_API_KEY', saved.brave],
        ['WEB_SEARCH_API_KEY', saved.generic],
      ] as const)
        if (v !== undefined) process.env[k] = v;
    }
  });

  it('a failing keyed provider degrades to a noted empty outcome, not an error', async () => {
    vi.stubEnv('TAVILY_API_KEY', 'test-key');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      })
    );
    try {
      const res = await execute('tavily_search', { args: ['"q"'] });
      expect(res.success).toBe(true);
      expect(res.content).toMatchObject({ query: 'q', via: 'tavily', results: [] });
      expect((res.content as { note?: string }).note).toContain('failed');
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it('web_fetch refuses non-http protocols', async () => {
    const res = await execute('web_fetch', { args: ['file:///etc/passwd'] });
    expect(res.success).toBe(false);
    expect(res.error).toContain('non-http');
  });

  it('web_fetch requires a URL', async () => {
    const res = await execute('web_fetch', { args: [] });
    expect(res.success).toBe(false);
    expect(res.error).toContain('requires a URL');
  });

  it('web tools are registered on the surface', () => {
    const names = BUILTIN_TOOLS.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['search', 'tavily_search', 'web_fetch']));
  });
});
