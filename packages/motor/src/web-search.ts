/**
 * Web search and read-only fetch — one bounded HTTP layer and one provider
 * registry, shared by every surface that offers web access.
 *
 * Every call is bounded twice: a wall-clock timeout and a response-size cap.
 * The cap is enforced while streaming, so an adversarial or simply enormous
 * response cannot be buffered whole before it is truncated.
 *
 * Providers are declarative. Adding one is a `SearchProvider` literal in
 * {@link SEARCH_PROVIDERS}; ordering, configuration detection, and failover
 * are handled here rather than re-implemented per tool.
 */

import { envFirst } from '@senars/config';
import { boundedFetch, readBodyBounded } from '@senars/util/async';
import { collectUpTo } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { splitLines } from '@senars/util/text';
import { WEB_FETCH_TIMEOUT_MS } from '@senars/agent/constants';
import { SenarsError } from '@senars/errors/senars-error';

/** Hard cap on a buffered response body. */
const MAX_BODY_BYTES = 512 * 1024;
/** Cap on the text handed back from a fetched page. */
const MAX_FETCH_CHARS = MAX_BODY_BYTES / 2;

/** This module's request policy over the shared bounded-request primitive. */
const fetchBounded = (
  url: string | URL,
  init?: RequestInit,
  timeoutMs: number = WEB_FETCH_TIMEOUT_MS
): Promise<Response> => boundedFetch(url, init, { timeoutMs });

/**
 * Total wall-clock budget for one `searchWeb` chain, across all providers.
 * Healthy chains answer in well under a second; without a chain bound a
 * hanging provider could stall the caller by its own timeout per provider
 * in sequence. Cooperative: built-in providers honour the per-call timeout
 * they are handed; the deadline stops the chain between providers.
 */
export const SEARCH_CHAIN_BUDGET_MS = 10_000;

const readBody = (res: Response): Promise<string> => readBodyBounded(res, MAX_BODY_BYTES);

export interface WebSearchResult {
  title: string;
  url: string;
  snippet?: string;
}

/** One search backend. `configured` is checked before it enters the chain. */
export interface SearchProvider {
  readonly name: string;
  /** False when the provider's credentials are absent, so it is skipped. */
  configured: () => boolean;
  search: (
    query: string,
    maxResults: number,
    timeoutMs?: number
  ) => Promise<WebSearchResult[]>;
}

const decodeEntities = (s: string): string =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');

const stripTags = (s: string): string => decodeEntities(s.replace(/<[^>]*>/g, '')).trim();

const htmlToText = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n');

/** Collapses the blank lines `htmlToText` leaves behind. */
const collapseBlankLines = (s: string): string => splitLines(s).join('\n');

export const tavilySearch = async (
  query: string,
  apiKey: string,
  maxResults = 5,
  timeoutMs?: number
): Promise<WebSearchResult[]> => {
  const res = await fetchBounded(
    'https://api.tavily.com/search',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ query, max_results: maxResults, search_depth: 'basic' }),
    },
    timeoutMs
  );
  if (!res.ok) throw new SenarsError(`tavily ${res.status}`, 'OPERATION_ERROR');
  const data = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };
  return (data.results ?? [])
    .filter((r) => r.url)
    .map((r) => ({ title: r.title ?? '', url: r.url as string, snippet: r.content }));
};

export const braveSearch = async (
  query: string,
  apiKey: string,
  maxResults = 5,
  timeoutMs?: number
): Promise<WebSearchResult[]> => {
  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q', query);
  url.searchParams.set('count', String(maxResults));
  const res = await fetchBounded(
    url.toString(),
    {
      headers: { accept: 'application/json', 'x-subscription-token': apiKey },
    },
    timeoutMs
  );
  if (!res.ok) throw new SenarsError(`brave ${res.status}`, 'OPERATION_ERROR');
  const data = (await res.json()) as {
    web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
  };
  return (data.web?.results ?? [])
    .filter((r) => r.url)
    .map((r) => ({ title: r.title ?? '', url: r.url as string, snippet: r.description }));
};

const resolveDDGHref = (raw: string): string | undefined => {
  const uddg = /uddg=([^&]+)/.exec(raw)?.[1];
  return uddg ? decodeURIComponent(uddg) : raw.startsWith('http') ? raw : undefined;
};

export const duckDuckGoSearch = async (
  query: string,
  maxResults = 5,
  timeoutMs?: number
): Promise<WebSearchResult[]> => {
  const res = await fetchBounded(
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    { headers: { 'user-agent': 'Mozilla/5.0 (SeNARS web-fetch; +https://github.com/senars)' } },
    timeoutMs
  );
  if (!res.ok) throw new SenarsError(`duckduckgo ${res.status}`, 'OPERATION_ERROR');
  const html = await readBody(res);
  const linkRe = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  const links = [...html.matchAll(linkRe)];
  // A flagged client gets a 202 unusual-traffic challenge page instead of
  // results — an empty parse of it is a provider failure, not an answer.
  if (links.length === 0 && (res.status === 202 || /anomaly/i.test(html)))
    throw new SenarsError(
      `duckduckgo ${res.status} (unusual-traffic challenge)`,
      'OPERATION_ERROR'
    );
  const snippetRe = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
  const snippets = [...html.matchAll(snippetRe)].map((m) => stripTags(m[1] ?? ''));
  // Snippets pair with the *admitted* index, not the match index, so the pairing
  // survives a rejected href.
  let admitted = 0;
  return collectUpTo(links, maxResults, (m) => {
    const [, href, titleHtml] = m;
    if (!href || !titleHtml) return undefined;
    const url = resolveDDGHref(decodeEntities(href));
    if (!url) return undefined;
    const snippet = snippets[admitted++];
    return { title: stripTags(titleHtml).trim(), url, ...(snippet ? { snippet } : {}) };
  });
};

/** Bing result hrefs are `/ck/a` redirects carrying the target as `u=a1<base64url>`. */
const resolveBingHref = (raw: string): string | undefined => {
  const href = decodeEntities(raw);
  const u = /[?&]u=a1([^&]+)/.exec(href)?.[1];
  if (u) {
    const target = Buffer.from(u, 'base64url').toString('utf8');
    return /^https?:\/\//.test(target) ? target : undefined;
  }
  return /^https?:\/\//.test(href) && !href.includes('/ck/a') ? href : undefined;
};

export const bingSearch = async (
  query: string,
  maxResults = 5,
  timeoutMs?: number
): Promise<WebSearchResult[]> => {
  const res = await fetchBounded(
    `https://www.bing.com/search?q=${encodeURIComponent(query)}`,
    { headers: { 'user-agent': 'Mozilla/5.0 (SeNARS web-fetch; +https://github.com/senars)' } },
    timeoutMs
  );
  if (!res.ok) throw new SenarsError(`bing ${res.status}`, 'OPERATION_ERROR');
  const html = await readBody(res);
  const blockRe =
    /<li class="b_algo"[\s\S]*?<h2[^>]*><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/g;
  return collectUpTo(html.matchAll(blockRe), maxResults, (m) => {
    const [, href, titleHtml, snippetHtml] = m;
    if (!href || !titleHtml) return undefined;
    const url = resolveBingHref(href);
    if (!url) return undefined;
    const snippet = snippetHtml ? stripTags(snippetHtml) : '';
    return { title: stripTags(titleHtml).trim(), url, ...(snippet ? { snippet } : {}) };
  });
};

/**
 * Every backend, in failover order. Keyed providers first (better ranking,
 * real snippets), then the keyless scrapes so search works with no
 * credentials — DuckDuckGo first, Bing when DuckDuckGo answers empty or
 * with a challenge. `WEB_SEARCH_API_KEY` is the generic alias and resolves
 * to whichever keyed provider is the only one reading it.
 */
export const SEARCH_PROVIDERS: readonly SearchProvider[] = [
  {
    name: 'tavily',
    configured: () => envFirst('TAVILY_API_KEY') !== undefined,
    search: (query, maxResults, timeoutMs) =>
      tavilySearch(query, envFirst('TAVILY_API_KEY') as string, maxResults, timeoutMs),
  },
  {
    name: 'brave',
    configured: () => braveApiKey() !== undefined,
    search: (query, maxResults, timeoutMs) =>
      braveSearch(query, braveApiKey() as string, maxResults, timeoutMs),
  },
  { name: 'duckduckgo', configured: () => true, search: duckDuckGoSearch },
  { name: 'bing', configured: () => true, search: bingSearch },
];

/** Brave's key, or the generic web-search alias. */
export function braveApiKey(): string | undefined {
  return envFirst('BRAVE_API_KEY') ?? envFirst('WEB_SEARCH_API_KEY');
}

export interface WebSearchOutcome {
  query: string;
  /** Provider that answered, or `none` when every configured provider failed. */
  via: string;
  results: WebSearchResult[];
  note?: string;
}

/**
 * Run the provider chain and return the first successful answer. A provider
 * that throws — or answers with zero results — is skipped: an empty answer
 * is not an answer, and a keyless scrape behind a bot challenge parses to
 * exactly that. When the chain is exhausted the outcome is returned with
 * `via: 'none'` rather than throwing, so a degraded search is a result the
 * caller can reason about instead of an error. The whole chain is bounded
 * by `budgetMs` (default {@link SEARCH_CHAIN_BUDGET_MS}): each provider is
 * handed only the remaining budget, capped at the single-fetch timeout.
 */
export async function searchWeb(
  query: string,
  maxResults = 5,
  providers: readonly SearchProvider[] = SEARCH_PROVIDERS,
  budgetMs: number = SEARCH_CHAIN_BUDGET_MS
): Promise<WebSearchOutcome> {
  const configured = providers.filter((p) => p.configured());
  if (configured.length === 0)
    return { query, via: 'none', results: [], note: 'no provider configured' };
  const failures: string[] = [];
  const deadline = Date.now() + budgetMs;
  for (const provider of configured) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      failures.push('search deadline exceeded');
      break;
    }
    try {
      const results = await provider.search(
        query,
        maxResults,
        Math.min(remaining, WEB_FETCH_TIMEOUT_MS)
      );
      if (results.length > 0) return { query, via: provider.name, results };
      failures.push(`${provider.name}: no results`);
    } catch (e) {
      failures.push(`${provider.name}: ${errMsg(e)}`);
    }
  }
  return { query, via: 'none', results: [], note: `all providers failed (${failures.join('; ')})` };
}

export const webFetch = async (
  url: string
): Promise<{ url: string; status: number; contentType: string; text: string }> => {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SenarsError(`web-fetch refuses non-http protocol: ${parsed.protocol}`, 'PARSE_ERROR');
  }
  const res = await fetchBounded(parsed, {
    headers: { accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5' },
    redirect: 'follow',
  });
  // `redirect: 'follow'` can land on a scheme the allowlist just rejected, so
  // the *final* URL is re-checked rather than only the requested one.
  const finalUrl = new URL(res.url);
  if (finalUrl.protocol !== 'http:' && finalUrl.protocol !== 'https:') {
    throw new SenarsError(
      `web-fetch refuses non-http redirect target: ${finalUrl.protocol}`,
      'TRANSPORT_ERROR'
    );
  }
  if (!res.ok) throw new SenarsError(`web-fetch ${res.status} for ${url}`, 'OPERATION_ERROR');
  const contentType = res.headers.get('content-type') ?? 'text/plain';
  const body = await readBody(res);
  const text = contentType.includes('html')
    ? stripTags(collapseBlankLines(htmlToText(body)))
    : body;
  return { url: res.url, status: res.status, contentType, text: text.slice(0, MAX_FETCH_CHARS) };
};
