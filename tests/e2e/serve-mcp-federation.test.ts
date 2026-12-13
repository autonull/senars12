/**
 * G12 — federation over live transports: two spawned `senars serve mcp`
 * instances exchange a `.sbook` over real HTTP (StreamableHTTP, per-instance
 * API keys, isolated state dirs — no shared filesystem between instances).
 *
 * A crafted peer bundle enters A over HTTP (import → held → cosign → commit:
 * the apply seam admits it into A's repertoire), A re-exports it over HTTP,
 * B imports peer-sandboxed, cosigns, commits, and B's status shows the
 * applied artifact at revision 1. The in-process leg (apply semantics,
 * tamper refusal) is `tests/integration/mcp/mcp-federation-tools.test.ts`;
 * the shared-file two-process leg is `federation-two-process.test.ts`.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { BookBuilder } from '@senars/admit/book';
import { createRepertoire } from '@senars/admit/repertoire';
import { serializeBook } from '@senars/admit/sbook';
import { TermBuilder } from '@senars/terms';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const TSX = join(ROOT, 'node_modules/.bin/tsx');

const freePort = (): Promise<number> =>
  new Promise((resolvePort, reject) => {
    const s = createServer();
    s.listen(0, () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolvePort(port));
    });
    s.on('error', reject);
  });

interface SpawnedServe {
  proc: ChildProcess;
  key: string;
  port: number;
  logTail: () => string;
}

const children: SpawnedServe[] = [];
const clients: Client[] = [];

const startServe = async (instanceId: string): Promise<SpawnedServe> => {
  const port = await freePort();
  const key = `g12-${instanceId}`;
  let out = '';
  const proc = spawn(
    TSX,
    [
      '--tsconfig',
      join(ROOT, 'tsconfig.root.json'),
      join(ROOT, 'packages/bin/src/senars.ts'),
      'serve',
      'mcp',
      '--transport',
      'http',
      '--port',
      String(port),
      '--api-key',
      key,
    ],
    {
      cwd: mkdtempSync(join(tmpdir(), `senars-g12-${instanceId}-`)),
      env: { ...process.env, SENARS_INSTANCE_ID: instanceId, NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  proc.stdout?.on('data', (d) => {
    out = (out + d).slice(-3000);
  });
  proc.stderr?.on('data', (d) => {
    out = (out + d).slice(-3000);
  });
  const serve: SpawnedServe = { proc, key, port, logTail: () => out };
  children.push(serve);
  return serve;
};

const connectClient = async (serve: SpawnedServe): Promise<Client> => {
  const client = new Client({ name: 'g12-client', version: '0.0.1' });
  const transport = new StreamableHTTPClientTransport(
    new URL(`http://127.0.0.1:${serve.port}/mcp`),
    { requestInit: { headers: { 'x-api-key': serve.key } } }
  );
  await client.connect(transport);
  clients.push(client);
  return client;
};

const waitClient = async (serve: SpawnedServe): Promise<Client> => {
  const deadline = Date.now() + 180_000;
  let lastErr = '';
  while (Date.now() < deadline) {
    try {
      return await connectClient(serve);
    } catch (e) {
      lastErr = String(e);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error(`serve on ${serve.port} never accepted a client: ${lastErr}\n${serve.logTail()}`);
};

interface FederationStatus {
  sourceInstanceId: string;
  revision: number;
  artifacts: string[];
}

const call = async (
  client: Client,
  name: string,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> => {
  const r = await client.callTool({ name, arguments: args });
  if (r.isError) throw new Error(`${name} errored: ${JSON.stringify(r.content).slice(0, 500)}`);
  return r.structuredContent as Record<string, unknown>;
};

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close().catch(() => undefined);
  for (const { proc } of children.splice(0)) proc.kill('SIGTERM');
});

describe('federation over live HTTP between spawned serve instances (G12)', () => {
  it('export → import → cosign → apply across two spawned serves, no shared filesystem', async () => {
    const a = await startServe('proc-a');
    const b = await startServe('proc-b');
    const clientA = await waitClient(a);
    const clientB = await waitClient(b);

    // A crafted peer bundle (built client-side; the transfer is HTTP-only).
    const rep = createRepertoire();
    const term = TermBuilder.inheritance(TermBuilder.atom('cat'), TermBuilder.atom('animal'))!;
    const artifact = rep.admit('shared-belief', 'belief', term, { f: 0.8, c: 0.5 }, undefined);
    const sbook = serializeBook(
      new BookBuilder()
        .setMetadata({ id: 'crafted-book', title: 'Crafted' })
        .addArtifact(artifact)
        .build(),
      { sourceInstanceId: 'crafted-a' }
    );

    // Seed A: import held → cosign → committed and applied into A's repertoire.
    const impA = await call(clientA, 'federation_import', {
      sbook,
      sourceInstanceId: 'crafted-a',
    });
    const verdictsA = impA.verdicts as Array<{
      proposalId: string;
      heldCosign: boolean;
      commitRevision: number;
    }>;
    expect(verdictsA).toHaveLength(1);
    expect(verdictsA[0]!.heldCosign).toBe(true);
    expect(verdictsA[0]!.commitRevision).toBe(-1);
    const cosignedA = await call(clientA, 'federation_cosign', {
      proposalId: verdictsA[0]!.proposalId,
    });
    expect(cosignedA.revision).toBe(1);
    const statusA = (await call(clientA, 'federation_status', {})) as unknown as FederationStatus;
    expect(statusA.artifacts).toEqual(['shared-belief']);

    // A → B over HTTP: export, peer-sandboxed import, cosign, apply.
    const expA = await call(clientA, 'federation_export', {});
    expect(expA.artifacts).toEqual(['shared-belief']);
    const impB = await call(clientB, 'federation_import', {
      sbook: expA.sbook,
      sourceInstanceId: 'proc-a',
    });
    const verdictsB = impB.verdicts as Array<{
      proposalId: string;
      heldCosign: boolean;
      commitRevision: number;
    }>;
    expect(verdictsB).toHaveLength(1);
    expect(verdictsB[0]!.heldCosign).toBe(true);
    expect(verdictsB[0]!.commitRevision).toBe(-1);
    const cosignedB = await call(clientB, 'federation_cosign', {
      proposalId: verdictsB[0]!.proposalId,
    });
    expect(cosignedB.revision).toBe(1);

    const statusB = (await call(clientB, 'federation_status', {})) as unknown as FederationStatus;
    expect(statusB.sourceInstanceId).toBe('proc-b');
    expect(statusB.revision).toBe(1);
    expect(statusB.artifacts).toEqual(['shared-belief']);
    // waitClient budgets: 180s (A) + 180s (B) sequential + margin (S64 audit).
  }, 420_000);
});
