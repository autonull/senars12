/**
 * MCP Server transports and HTTP guards.
 * Extracted from mcp-server.ts for reuse and testing.
 */

import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { BoundedMap } from '@senars/util/bounded-map';
import { envNum, envStrOr } from '@senars/config/env';
import type { Teardown } from '@senars/util/disposal';
import { generateId } from '@senars/util/id';
import { createLogger } from '@senars/util/logger';
import { SlidingWindowRateLimiter } from '@senars/util/rate-limit';

const logger = createLogger({ scope: 'bin:mcp:transports' });

/** HTTP request guard with API key validation and rate limiting. */
export class HttpGuard {
  private readonly apiKeys = new Set<string>();
  private readonly rateLimiter: SlidingWindowRateLimiter;
  readonly rateLimitPerMinute: number;

  constructor(options: { apiKey?: string; rateLimitPerMinute?: number } = {}) {
    this.rateLimitPerMinute = options.rateLimitPerMinute ?? 30;
    this.rateLimiter = new SlidingWindowRateLimiter({
      limit: this.rateLimitPerMinute,
      windowMs: 60_000,
    });
    this.apiKeys.add(options.apiKey ?? randomBytes(32).toString('hex'));
  }

  check(req: IncomingMessage, exemptPaths: readonly string[] = []): number | null {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (exemptPaths.includes(url.pathname)) return null;

    const key = (req.headers['x-api-key'] as string | undefined) ?? '';
    if (!key || !this.apiKeys.has(key)) return 401;

    return this.rateLimiter.tryAcquire(key) ? null : 429;
  }

  get activeKey(): string {
    return this.apiKeys.values().next().value ?? '';
  }
}

const rejectWithStatus = (
  res: { writeHead: (code: number) => { end: (b?: string) => void } },
  status: number
): void => {
  const reason =
    status === 401 ? 'Unauthorized (missing or invalid x-api-key)' : 'Rate limit exceeded';
  res.writeHead(status).end(reason);
};

/**
 * Answer a failed request handler instead of floating the rejection: an
 * async `createServer` handler's throw escapes the HTTP server entirely
 * (unhandled rejection + a response that never ends) (S78 audit).
 */
const failRequest = (res: ServerResponse, error: unknown): void => {
  logger.error('MCP request handler failed', error instanceof Error ? error : undefined);
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(500).end('Internal Server Error');
};

/** Start SSE transport server. */
export const startSse = (port: number, guard: HttpGuard, server: McpServer): Teardown => {
  const sessions = new BoundedMap<string, SSEServerTransport>({
    maxSize: 64,
    eviction: 'lru',
  });

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const url = new URL(req.url ?? '/', `http://localhost:${port}`);
      const rejected = guard.check(req, ['/mcp/sse']);
      if (rejected) {
        rejectWithStatus(res, rejected);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/mcp/sse') {
        const transport = new SSEServerTransport('/mcp/messages', res);
        sessions.set(transport.sessionId, transport);
        res.on('close', () => sessions.delete(transport.sessionId));
        // One transport per McpServer (SDK Protocol): a second SSE client
        // rejects here — answered 500 by the catch instead of hanging (S78).
        await server.connect(transport);
        return;
      }
      if (req.method === 'POST' && url.pathname === '/mcp/messages') {
        const sessionId = url.searchParams.get('sessionId');
        const transport = sessionId ? sessions.get(sessionId) : undefined;
        if (!transport) {
          res.writeHead(404).end('Unknown session');
          return;
        }
        await transport.handlePostMessage(req, res);
        return;
      }
      res.writeHead(404).end('Not found');
    } catch (error) {
      failRequest(res, error);
    }
  });

  httpServer.listen(port);
  return async () => {
    await httpServer.close();
  };
};

/** Start Streamable HTTP transport server. */
export const startHttp = async (
  port: number,
  guard: HttpGuard,
  server: McpServer
): Promise<Teardown> => {
  const httpTransport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => generateId('session'),
  });
  // Awaited before listening (as startStdio does): a refused connect (server
  // already bound to a transport) surfaces at startup instead of floating
  // as an unhandled rejection behind a serving-but-unconnected HTTP server.
  await server.connect(httpTransport);

  const httpServer = createServer(async (req, res) => {
    try {
      const rejected = guard.check(req);
      if (rejected) {
        rejectWithStatus(res, rejected);
        return;
      }
      if (req.url?.startsWith('/mcp')) {
        await httpTransport.handleRequest(req, res);
      } else {
        res.writeHead(404).end('Not found');
      }
    } catch (error) {
      failRequest(res, error);
    }
  });

  httpServer.listen(port);
  return async () => {
    await httpTransport.close();
    await httpServer.close();
  };
};

/** Start stdio transport. */
export const startStdio = async (server: McpServer): Promise<Teardown> => {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  return () => server.close();
};

/** Build MCP server with standard configuration. */
export function createMcpServer(): McpServer {
  return new McpServer({
    name: 'senars-mcp',
    version: '1.0.0',
    description: 'SeNARS Non-Axiomatic Reasoning System MCP Server',
  });
}

export const MCP_TRANSPORTS = ['stdio', 'sse', 'http'] as const;
export type McpTransport = (typeof MCP_TRANSPORTS)[number];

/** Get transport type from flags/env. */
export function getTransportType(
  flags: ReturnType<typeof import('@senars/util/cli').parseFlags>
): McpTransport {
  const transport = flags.str('--transport', envStrOr('stdio', 'MCP_TRANSPORT'));
  if (!(MCP_TRANSPORTS as readonly string[]).includes(transport)) {
    throw new Error(`Unknown transport: ${transport} (valid: ${MCP_TRANSPORTS.join('|')})`);
  }
  return transport as McpTransport;
}

/** Get HTTP port from flags/env. */
export function getHttpPort(
  flags: ReturnType<typeof import('@senars/util/cli').parseFlags>
): number {
  return flags.num('--port', envNum('MCP_PORT', 8766));
}
