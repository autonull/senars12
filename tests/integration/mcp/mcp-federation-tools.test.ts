/**
 * Federation tools over MCP (TODO16 §1.6/P6) — the coprocessor sync leg.
 *
 * Two MCP servers (instances A and B) exchange a `.sbook` through the
 * `federation_export` / `federation_import` / `federation_cosign` tools:
 * A exports its repertoire, B imports peer-sandboxed (held for cosign),
 * cosigns, and commits — the two-process cell's flow over `transport.mcp`.
 * A tampered bundle is refused by hash check before any proposal exists.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp';
import {
  createFederationContext,
  type FederationToolsContext,
  registerFederationTools,
} from '@senars/bin/lib/mcp';
import { parseSbook } from '@senars/admit/sbook';
import { TermBuilder } from '@senars/terms';
import { afterEach, describe, expect, it } from 'vitest';

const clients: Client[] = [];

const connect = async (ctx: FederationToolsContext): Promise<Client> => {
  const server = new McpServer({ name: 'test', version: '0.0.1' });
  registerFederationTools(server, ctx);
  const client = new Client({ name: 'test-client', version: '0.0.1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  clients.push(client);
  return client;
};

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close();
});

const peerExport = async (client: Client): Promise<string> => {
  const result = await client.callTool({ name: 'federation_export', arguments: {} });
  const { sbook } = result.structuredContent as { sbook: string };
  return sbook;
};

describe('MCP federation tools (TODO16 P6 coprocessor leg)', () => {
  it('registers the four federation tools', async () => {
    const client = await connect(createFederationContext('proc-a'));
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'federation_cosign',
      'federation_export',
      'federation_import',
      'federation_status',
    ]);
  });

  it('A exports, B imports peer-sandboxed (held), cosigns, commits — over MCP', async () => {
    const ctxA = createFederationContext('proc-a');
    const term = TermBuilder.inheritance(TermBuilder.atom('cat'), TermBuilder.atom('animal'))!;
    ctxA.repertoire.admit('shared-belief', 'belief', term, { f: 0.8, c: 0.5 }, undefined);
    const clientA = await connect(ctxA);
    const sbook = await peerExport(clientA);

    const ctxB = createFederationContext('proc-b');
    const clientB = await connect(ctxB);
    const imported = await clientB.callTool({
      name: 'federation_import',
      arguments: { sbook, sourceInstanceId: 'proc-a' },
    });
    const { verdicts } = imported.structuredContent as {
      verdicts: Array<{
        proposalId: string;
        admitted: boolean;
        heldCosign: boolean;
        commitRevision: number;
      }>;
    };
    expect(verdicts).toHaveLength(1);
    expect(verdicts[0]!.heldCosign).toBe(true); // peer tier: sandboxed until cosigned
    expect(verdicts[0]!.commitRevision).toBe(-1);

    const proposalId = verdicts[0]!.proposalId;
    const cosigned = await clientB.callTool({
      name: 'federation_cosign',
      arguments: { proposalId },
    });
    const { cosigned: ok, revision } = cosigned.structuredContent as {
      cosigned: boolean;
      revision: number;
    };
    expect(ok).toBe(true);
    expect(revision).toBe(1);
    expect(ctxB.lifecycle.stats().revision).toBe(1);
  });

  it('applies a cosigned import into the repertoire (status + re-export carry it)', async () => {
    const ctxA = createFederationContext('proc-a');
    const term = TermBuilder.inheritance(TermBuilder.atom('cat'), TermBuilder.atom('animal'))!;
    ctxA.repertoire.admit('shared-belief', 'belief', term, { f: 0.8, c: 0.5 }, undefined);
    const sbook = await peerExport(await connect(ctxA));

    const ctxB = createFederationContext('proc-b');
    const clientB = await connect(ctxB);
    const imported = await clientB.callTool({
      name: 'federation_import',
      arguments: { sbook, sourceInstanceId: 'proc-a' },
    });
    const { verdicts } = imported.structuredContent as {
      verdicts: Array<{ proposalId: string; heldCosign: boolean; commitRevision: number }>;
    };
    expect(verdicts[0]!.heldCosign).toBe(true);
    expect(ctxB.repertoire.get('shared-belief')).toBeUndefined(); // held, not yet applied

    const cosigned = await clientB.callTool({
      name: 'federation_cosign',
      arguments: { proposalId: verdicts[0]!.proposalId },
    });
    expect((cosigned.structuredContent as { revision: number }).revision).toBe(1);

    const applied = ctxB.repertoire.get('shared-belief');
    expect(applied?.kind).toBe('belief');
    expect(applied?.payloadTruth.f).toBe(0.8);
    expect(applied?.term.toString()).toBe('(cat-->animal)');

    const status = await clientB.callTool({ name: 'federation_status', arguments: {} });
    expect((status.structuredContent as { artifacts: string[] }).artifacts).toEqual([
      'shared-belief',
    ]);

    const reExported = parseSbook(await peerExport(clientB));
    expect(reExported.entries.map((e) => e.artifactId)).toEqual(['shared-belief']);
  });

  it('refuses a tampered bundle at the hash check, no proposal created', async () => {
    const ctxA = createFederationContext('proc-a');
    const term = TermBuilder.inheritance(TermBuilder.atom('cat'), TermBuilder.atom('animal'))!;
    ctxA.repertoire.admit('shared-belief', 'belief', term, { f: 0.8, c: 0.5 }, undefined);
    const sbook = await peerExport(await connect(ctxA));
    const tampered = sbook.replace('cat', 'dog');

    const ctxB = createFederationContext('proc-b');
    const clientB = await connect(ctxB);
    const call = clientB.callTool({ name: 'federation_import', arguments: { sbook: tampered } });
    const outcome = await call.then(
      (r) => ({ errored: r.isError === true }),
      () => ({ errored: true })
    );
    expect(outcome.errored).toBe(true);
    expect(ctxB.lifecycle.stats().contentPending).toBe(0);
    expect(ctxB.lifecycle.stats().revision).toBe(0);
  });

  it('reports status from the composed repertoire and lifecycle', async () => {
    const ctx = createFederationContext('proc-a');
    const client = await connect(ctx);
    const result = await client.callTool({ name: 'federation_status', arguments: {} });
    const status = result.structuredContent as {
      sourceInstanceId: string;
      revision: number;
      artifacts: string[];
    };
    expect(status.sourceInstanceId).toBe('proc-a');
    expect(status.revision).toBe(0);
    expect(status.artifacts).toEqual([]);
  });
});
