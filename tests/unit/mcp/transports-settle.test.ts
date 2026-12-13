/**
 * MCP transports settle connect/request failures (S78 audit). `startHttp`
 * fired `void server.connect(transport)` — a refused connect (server
 * already bound to a transport) floated as an unhandled rejection while
 * the HTTP server kept serving an unconnected transport. `startSse`
 * awaited `server.connect` per client inside the request handler with no
 * catch: a second SSE client (the SDK Protocol allows one transport)
 * rejected the floating handler and left the response hanging forever.
 * Connect failures now surface at startup (`startHttp` awaits, as
 * `startStdio` already did) and per-request failures answer 500.
 */
import { createServer } from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { HttpGuard, startHttp, startSse } from '@senars/bin/lib/mcp/transports';
import { describe, expect, it } from 'vitest';

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const port = (probe.address() as { port: number }).port;
      probe.close(() => resolve(port));
    });
  });

const newMcpServer = (): McpServer => new McpServer({ name: 'settle-test', version: '0.0.1' });

describe('mcp transports settle (hermetic)', () => {
  it('startHttp rejects when the server is already connected to a transport', async () => {
    const server = newMcpServer();
    const guard = new HttpGuard({ apiKey: 'settle-key' });
    const teardown = await startHttp(await freePort(), guard, server);
    try {
      await expect(startHttp(await freePort(), guard, server)).rejects.toThrow(/already connected/i);
    } finally {
      await teardown();
    }
  }, 30_000);

  it('startSse answers a second client with 500 instead of hanging', async () => {
    const server = newMcpServer();
    const guard = new HttpGuard({ apiKey: 'settle-key' });
    const port = await freePort();
    const teardown = startSse(port, guard, server);
    let first: Response | undefined;
    try {
      first = await fetch(`http://127.0.0.1:${port}/mcp/sse`, {
        signal: AbortSignal.timeout(5_000),
      });
      expect(first.status).toBe(200);
      const second = await fetch(`http://127.0.0.1:${port}/mcp/sse`, {
        signal: AbortSignal.timeout(5_000),
      });
      expect(second.status).toBe(500);
    } finally {
      await first?.body?.cancel().catch(() => undefined);
      await teardown();
    }
  }, 30_000);
});
