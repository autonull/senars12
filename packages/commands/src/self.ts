import type { NAR } from '@senars/nar/nar/core';
import { ProposalLifecycle } from '@senars/proposal/lifecycle';
import { resolvePolicyProgram } from '@senars/proposal/policy-dsl';
import { type ContentProposal, PROPOSAL_SCHEMA_VERSION } from '@senars/schemas/proposal';
import type { ReasoningAboutReasoning } from '@senars/self/ReasoningAboutReasoning';
import type { CommandDefinition } from './types';
import { requiring } from './utils';

interface ExtendedNAR extends NAR {
  _reasoningAboutReasoning?: ReasoningAboutReasoning;
}

function resolveRar(ctx: unknown): ReasoningAboutReasoning | undefined {
  return (ctx as { nar?: ExtendedNAR })?.nar?._reasoningAboutReasoning;
}

export const selfCommands: CommandDefinition[] = [
  {
    name: '/self',
    aliases: ['.self'],
    description: 'Show self-reasoning state',
    usage: '/self',
    execute: requiring('Self-reasoning', resolveRar, async (rar) => {
      return `Self state: ${JSON.stringify(rar.getReasoningState(), null, 2)}`;
    }),
  },
  {
    name: '/self-reflect',
    aliases: ['.self-reflect'],
    description: 'Trigger a self-reflection cycle',
    usage: '/self-reflect',
    execute: requiring('Self-reasoning', resolveRar, async (rar) => {
      const result = await rar.performMetaCognitiveReasoning();
      if (!result.success) return `Reflection failed${result.error ? `: ${result.error}` : ''}`;
      const tasks = result.tasksProcessed ?? 0;
      return `Reflection complete: ${tasks} meta-task(s) processed at ${new Date(result.timestamp ?? Date.now()).toISOString()}`;
    }),
  },
  {
    name: '/self-metrics',
    aliases: ['.self-metrics'],
    description: 'Show self-reasoning metrics',
    usage: '/self-metrics',
    execute: requiring('Self-reasoning', resolveRar, async (rar) => {
      const analysis = await rar.getSystemAnalysis();
      return `Metrics: ${JSON.stringify(analysis, null, 2)}`;
    }),
  },
  {
    name: '/self-propose-plan',
    aliases: ['.self-propose-plan'],
    description: 'Propose a successor plan through the policy judge (dogfood, S5.4)',
    usage: '/self-propose-plan <plan title>',
    execute: async (args) => {
      const title = args.join(' ').trim();
      if (!title) return 'Usage: /self-propose-plan <plan title>';
      const proposalId = `successor-plan:${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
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
        payload: { taskType: 'belief', term: title },
      };
      const lifecycle = new ProposalLifecycle();
      lifecycle.submit(proposal);
      // Stage-5 binding (TODO16 P7): declared policy programs resolve from
      // the registry; standing is default-neutral (1) in this command
      // context — the production NAR boundary binds real reputation.
      const [verdict] = lifecycle.admit({
        resolves: () => true,
        resolvePolicy: resolvePolicyProgram,
        standingOf: () => 1,
      });
      if (!verdict) return `Proposal ${proposalId}: no verdict`;
      if (!verdict.admitted)
        return `Proposal ${proposalId}: refused (${verdict.reason}: ${verdict.detail})`;
      if ('pendingCosign' in verdict) {
        return `Proposal ${proposalId}: pending cosign from ${verdict.pendingCosign.requestedFrom} until ${new Date(verdict.pendingCosign.expiresAt).toISOString()} (in-system successor plan, awaiting human)`;
      }
      const revision = lifecycle.commit(verdict);
      return `Proposal ${proposalId}: admitted at revision ${revision}`;
    },
  },
  {
    name: '/self-history',
    aliases: ['.self-history'],
    description: 'Show self-reasoning trace',
    usage: '/self-history',
    execute: requiring('Self-reasoning', resolveRar, async (rar) => {
      const trace = rar.getReasoningTrace();
      if (Array.isArray(trace) && trace.length === 0) return 'No reasoning trace';
      return trace.map((h: unknown, i: number) => `[${i + 1}] ${JSON.stringify(h)}`).join('\n');
    }),
  },
];
