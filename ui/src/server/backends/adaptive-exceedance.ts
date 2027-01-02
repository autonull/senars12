import type { ApprovalService } from '@senars/agent/ApprovalService';
import {
  DELEGATION_ROLES,
  type createCognitionOps,
  type createDelegationPlanner,
  type createGovernanceMeter,
  type createLearningQueue,
  type DelegationPlan,
} from '@senars/agent/capabilities';
import type {
  AgentActivityEntry,
  AgentCapabilities,
  AgentExceedanceOps,
  AgentKnowledgeOps,
  AgentRun,
} from '@senars/protocol/index';
import type { ShadowCiRunner } from './shadow-self-mod';

export interface AdaptiveExceedanceDeps {
  readonly supports: AgentCapabilities['supports'];
  readonly learning: ReturnType<typeof createLearningQueue>;
  readonly delegation: ReturnType<typeof createDelegationPlanner>;
  readonly cognition: ReturnType<typeof createCognitionOps>;
  readonly governance: ReturnType<typeof createGovernanceMeter>;
  readonly delegations: Map<string, { plan: DelegationPlan; status: string }>;
  readonly runs: ReadonlyMap<string, AgentRun>;
  readonly knowledge?: AgentKnowledgeOps;
  readonly approval: ApprovalService;
  readonly shadowCi: () => ShadowCiRunner | undefined;
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
  readonly notify: () => void;
  readonly depthOf: (run: AgentRun) => number;
  readonly createChildRun: (parent: AgentRun, plan: DelegationPlan) => Promise<AgentRun>;
  readonly executeChildRun: (child: AgentRun, plan: DelegationPlan) => Promise<string>;
}

export function createAdaptiveExceedance(deps: AdaptiveExceedanceDeps): AgentExceedanceOps {
  const {
    supports,
    learning,
    delegation,
    cognition,
    governance,
    delegations,
    runs,
    knowledge,
    approval,
    shadowCi,
    record,
    notify,
    depthOf,
    createChildRun,
    executeChildRun,
  } = deps;
  const require = (flag: 'learning' | 'delegation' | 'cognition' | 'governance' | 'selfMod'): void => {
    if (!supports[flag]) {
      throw new Error(`Adaptive capability '${flag}' is disabled`);
    }
  };
  return {
    learning: {
      feedback: async (input) => {
        require('learning');
        const result = learning.recordFeedback(input);
        if (result.proposal) {
          record('status', `Improvement proposed: ${result.proposal.title}`, input.runId, {
            proposal: result.proposal,
          });
        }
        notify();
        return { ...result, stats: learning.stats() };
      },
      proposals: async () => {
        require('learning');
        return { proposals: learning.proposals(), stats: learning.stats() };
      },
      decide: async (id, decision) => {
        require('learning');
        const proposal = learning.proposals().find((p) => p.id === id);
        if (!proposal || proposal.status !== 'proposed') return proposal;
        if (decision === 'apply') {
          const ci = shadowCi();
          if (proposal.patch && ci) {
            const result = await ci.land(proposal.patch);
            const updated = learning.attachShadow(id, result) ?? proposal;
            record(
              'status',
              `Shadow CI ${result.ok ? 'landed' : 'rejected'} proposal ${id}: ${result.error ?? 'ok'}`,
              undefined,
              { proposalId: id, shadow: result }
            );
            notify();
            return result.ok ? learning.decide(id, 'apply') : updated;
          }
          const verdict = await approval.requestApproval({
            action: 'learning.apply',
            payload: proposal.title,
            risk: 'medium',
            timeoutMs: 5000,
          });
          if (!verdict.approved) {
            record('approval', `Proposal ${id} not approved: ${verdict.feedback ?? 'denied'}`);
            return proposal;
          }
        }
        const updated = learning.decide(id, decision);
        record('status', `Proposal ${id} ${updated?.status ?? 'unknown'}`, undefined, {
          proposalId: id,
          decision,
        });
        notify();
        return updated;
      },
    },
    delegation: {
      roles: () => [...DELEGATION_ROLES],
      list: () => [...delegations.entries()].map(([childId, v]) => ({ plan: v.plan, status: v.status })),
      dispatch: async (input) => {
        require('delegation');
        const parent = runs.get(input.parentId ?? '') ?? [...runs.values()].at(-1);
        if (!parent) throw new Error('No parent run available for delegation');
        const plan = delegation.plan({
          parentId: parent.id,
          role: input.role,
          task: input.task,
          depth: depthOf(parent),
          childCount: parent.children?.length ?? 0,
        });
        const child = await createChildRun(parent, plan);
        await executeChildRun(child, plan);
        delegations.set(child.id, { plan, status: child.status });
        notify();
        return plan;
      },
    },
    cognition: {
      evalMetta: async (query) => {
        require('cognition');
        const base = await cognition.evalMetta(query);
        if (base.result !== undefined || base.error) return base;
        const metta = await knowledge?.metta?.(query);
        return { query: base.query, result: metta?.result, error: metta?.error };
      },
      transformNal: async (premises, rule) => {
        require('cognition');
        return cognition.transformNal(premises, rule);
      },
    },
    governance: {
      budget: async (runId) => {
        require('governance');
        const id = runId ?? [...runs.keys()].at(-1) ?? 'default';
        return { runId: id, budget: governance.snapshot(id), decisions: governance.decisions() };
      },
      decisions: async () => {
        require('governance');
        return governance.decisions();
      },
    },
    selfMod: {
      propose: async (input) => {
        require('selfMod');
        const patch = { file: input.file, contents: input.contents };
        const shadow = await shadowCi()!.validate(patch);
        const proposal = learning.addProposal({
          kind: 'component',
          title: `Source patch: ${patch.file}`,
          rationale: input.rationale ?? 'Bounded source-level self-modification',
          confidence: shadow.ok ? 0.9 : 0.3,
          patch,
          shadow,
        });
        record(
          'status',
          `Self-mod proposal ${proposal.id}: shadow CI ${shadow.ok ? 'passed' : 'failed'}`,
          undefined,
          { proposalId: proposal.id, shadow }
        );
        notify();
        return proposal;
      },
      status: () => ({
        enabled: !!supports.selfMod,
        allowedPaths: shadowCi()?.allowedPaths ?? [],
      }),
    },
  };
}
