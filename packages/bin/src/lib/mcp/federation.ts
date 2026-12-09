/**
 * Federation MCP tools (TODO16 §1.6/P6) — the coprocessor sync leg over
 * `transport.mcp`: export this instance's repertoire as a `.sbook`, import a
 * peer's bundle as peer-sandboxed proposals, cosign held proposals, and read
 * federation status. Import never writes state directly: entries enter as
 * `peer:<sourceInstanceId>` proposals through the lifecycle, so review-tier
 * peers hold for cosignature (§1.2) exactly as in the two-process cell.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BookBuilder } from '@senars/admit/book';
import { createRepertoire, type Repertoire } from '@senars/admit/repertoire';
import { parseSbook, proposeBookImport, serializeBook } from '@senars/admit/sbook';
import { envStr } from '@senars/config/env';
import { SenarsError } from '@senars/errors/senars-error';
import { ProposalLifecycle } from '@senars/proposal/lifecycle';
import { z } from 'zod';
import { ANNOTATIONS, createMCPResponse } from './core';

/** Composition the federation tools operate on (built once in `serve mcp`). */
export interface FederationToolsContext {
  readonly repertoire: Repertoire;
  readonly lifecycle: ProposalLifecycle;
  /** This instance's provenance label on exports (env `SENARS_INSTANCE_ID`). */
  readonly sourceInstanceId: string;
}

/** Default composition for `serve mcp`: a fresh repertoire + lifecycle. */
export function createFederationContext(
  sourceInstanceId: string = envStr('SENARS_INSTANCE_ID') ?? 'local'
): FederationToolsContext {
  return { repertoire: createRepertoire(), lifecycle: new ProposalLifecycle(), sourceInstanceId };
}

/** One import verdict, flattened for MCP structured content. */
interface ImportVerdictSummary {
  proposalId: string;
  admitted: boolean;
  heldCosign: boolean;
  reason?: string;
  /** Revision after commit; -1 while held or refused. */
  commitRevision: number;
}

export function registerFederationTools(server: McpServer, ctx: FederationToolsContext): void {
  server.registerTool(
    'federation_status',
    {
      title: 'Federation Status',
      description:
        'This instance\u2019s federation state: repertoire contents and proposal revision',
      inputSchema: {},
      outputSchema: {
        sourceInstanceId: z.string(),
        revision: z.number(),
        cosignPending: z.number(),
        artifacts: z.array(z.string()),
      },
      annotations: ANNOTATIONS.read,
    },
    async () => {
      const status = {
        sourceInstanceId: ctx.sourceInstanceId,
        ...ctx.lifecycle.stats(),
        artifacts: ctx.repertoire.getAll().map((a) => a.id),
      };
      return createMCPResponse(stringifyStatus(status), status);
    }
  );

  server.registerTool(
    'federation_export',
    {
      title: 'Federation Export',
      description: 'Export the repertoire as a signed .sbook bundle for a peer instance',
      inputSchema: { bookId: z.string().optional(), title: z.string().optional() },
      outputSchema: { sbook: z.string(), hash: z.string(), artifacts: z.array(z.string()) },
      annotations: ANNOTATIONS.read,
    },
    async ({ bookId, title }) => {
      const artifacts = ctx.repertoire.getAll().filter((a) => a.status !== 'retired');
      const book = new BookBuilder()
        .setMetadata({ id: bookId ?? 'federation-export', title: title ?? 'Federation export' })
        .addArtifacts(artifacts)
        .build();
      const sbook = serializeBook(book, { sourceInstanceId: ctx.sourceInstanceId });
      const hash = parseSbook(sbook).metadata.hash;
      const out = { sbook, hash, artifacts: artifacts.map((a) => a.id) };
      return createMCPResponse(`Exported ${artifacts.length} artifact(s); sha256 ${hash}`, out);
    }
  );

  server.registerTool(
    'federation_import',
    {
      title: 'Federation Import',
      description:
        'Import a peer .sbook bundle as sandboxed proposals; review-tier entries hold for cosignature',
      inputSchema: { sbook: z.string(), sourceInstanceId: z.string().optional() },
      outputSchema: {
        verdicts: z.array(
          z.object({
            proposalId: z.string(),
            admitted: z.boolean(),
            heldCosign: z.boolean(),
            reason: z.string().optional(),
            commitRevision: z.number(),
          })
        ),
      },
      annotations: ANNOTATIONS.apply,
    },
    async ({ sbook, sourceInstanceId }) => {
      const book = parseSbook(sbook);
      const verdicts = proposeBookImport(
        book,
        ctx.lifecycle,
        { resolves: () => true },
        sourceInstanceId ?? 'peer'
      );
      const summaries: ImportVerdictSummary[] = verdicts.map((v) => ({
        proposalId: v.proposal.proposalId,
        admitted: v.admitted,
        heldCosign: 'pendingCosign' in v,
        ...(!v.admitted ? { reason: v.reason } : {}),
        commitRevision: ctx.lifecycle.commit(v),
      }));
      return createMCPResponse(
        `Imported ${summaries.length} entr${summaries.length === 1 ? 'y' : 'ies'} from peer bundle ${book.metadata.id}`,
        { verdicts: summaries }
      );
    }
  );

  server.registerTool(
    'federation_cosign',
    {
      title: 'Federation Cosign',
      description: 'Cosign a held peer proposal and commit it',
      inputSchema: { proposalId: z.string() },
      outputSchema: { proposalId: z.string(), cosigned: z.boolean(), revision: z.number() },
      annotations: ANNOTATIONS.apply,
    },
    async ({ proposalId }) => {
      const verdict = ctx.lifecycle.cosign(proposalId);
      if (!verdict) {
        throw new SenarsError(
          `no held proposal '${proposalId}' (unknown or expired)`,
          'NOT_FOUND',
          {
            proposalId,
          }
        );
      }
      const revision = ctx.lifecycle.commit(verdict);
      const out = { proposalId, cosigned: true, revision };
      return createMCPResponse(`Cosigned and committed ${proposalId} at revision ${revision}`, out);
    }
  );
}

const stringifyStatus = (status: {
  sourceInstanceId: string;
  revision: number;
  cosignPending: number;
  artifacts: string[];
}): string =>
  `${status.sourceInstanceId}: revision ${status.revision}, ${status.cosignPending} held, ${status.artifacts.length} artifact(s)`;
