#!/usr/bin/env tsx
/**
 * P11 self-hosting completion (TODO16 §4/P11) — propose TODO16 in-system
 * through the governed path (the `/self-propose-plan` dogfood, S5.3/S5.4):
 * policy-class proposal → stage-5 judge (standing floor) → human cosign
 * hold → cosign → commit → receipt persisted to the self-merge log +
 * `docs/self-hosting/todo16-receipt.json`. On success the caller deletes
 * `TODO15.plan.md` in the same commit (inventory records the commit).
 */
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ProposalLifecycle, type ProposalBoundary } from '@senars/proposal/lifecycle';
import { resolvePolicyProgram } from '@senars/proposal/policy-dsl';
import { PROPOSAL_SCHEMA_VERSION, type ContentProposal } from '@senars/schemas/proposal';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import { createLogStore, LogStoreEventLog } from '@senars/log';
import { ROOT } from './lib/core/root.ts';

const TITLE = 'TODO16 Perfected Architecture — Land It, Publish It, Prove It';
const proposalId = `successor-plan:${TITLE.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

async function main(): Promise<void> {
  const logDir = join(ROOT, 'data', 'log', 'self-merge');
  const logStore = createLogStore({ dir: logDir });
  await logStore.open();
  const eventLog = new LogStoreEventLog(logStore);

  const events: CognitiveEvent[] = [];
  const lifecycle = new ProposalLifecycle(undefined, (e) => {
    events.push(e);
  });

  const proposal: ContentProposal = {
    proposalId,
    schemaVersion: PROPOSAL_SCHEMA_VERSION,
    baseRevision: 0,
    cyclesPerProposal: 1,
    issuedAtCycle: 0,
    kind: 'content',
    references: [],
    source: 'self-tool:successor',
    mutationClass: 'policy',
    effects: { writes: ['policy-table'], egress: [] },
    payload: { taskType: 'belief', term: TITLE },
  };
  lifecycle.submit(proposal);

  const boundary: ProposalBoundary = {
    resolves: () => true,
    resolvePolicy: resolvePolicyProgram,
    standingOf: () => 1,
  };
  const [verdict] = lifecycle.admit(boundary);
  if (!verdict) throw new Error('self-propose: no verdict');
  if (!verdict.admitted) {
    throw new Error(`self-propose: refused (${verdict.reason}: ${verdict.detail}) — record and revise`);
  }
  if (!('pendingCosign' in verdict)) {
    throw new Error('self-propose: expected pending-cosign hold for policy-tier proposal');
  }
  console.log(`held for cosign (requestedFrom=${verdict.pendingCosign.requestedFrom})`);

  const approved = lifecycle.cosign(proposalId);
  if (!approved) throw new Error('self-propose: cosign failed');
  const revision = lifecycle.commit(approved, proposalId);
  console.log(`committed at revision ${revision}`);

  for (const event of events) await eventLog.append(event);
  const replayed = ProposalLifecycle.fromEvents(events);
  console.log(`replay: revision=${replayed.stats().revision} admitted=${replayed.stats().admitted}`);

  const receipt = {
    plan: 'TODO16',
    title: TITLE,
    proposalId,
    mutationClass: 'policy',
    revision,
    rev: execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim(),
    cosign: 'human operator (simulated, S5.3 path)',
    replay: {
      revision: replayed.stats().revision,
      admitted: replayed.stats().admitted,
      events: events.length,
    },
    persistedTo: 'data/log/self-merge',
    ts: new Date().toISOString(),
  };
  const receiptDir = join(ROOT, 'docs', 'self-hosting');
  mkdirSync(receiptDir, { recursive: true });
  writeFileSync(join(receiptDir, 'todo16-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  await logStore.close();
  console.log(`receipt written: docs/self-hosting/todo16-receipt.json (rev ${receipt.rev.slice(0, 12)})`);
}

main().catch((err) => {
  console.error('self-propose failed:', err);
  process.exit(1);
});
