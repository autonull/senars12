/**
 * Successor producer through the proposal judge (TODO15 §1.2/S4.2) — the
 * economy's successor enumeration becomes in-system proposals: each
 * generated successor is a content proposal (class declared by resulting
 * task kind where a row exists) submitted to the lifecycle, so admission
 * policy, tiers, and pendingEffects apply exactly as for any producer.
 * Ordering is producer-side VOI: highest utility delta submits first;
 * `boundary.voiOf` can re-order at drain time (S4.4).
 */
import { ProposalLifecycle, type AdmissionVerdict, type ProposalBoundary } from '@senars/proposal/lifecycle';
import { PROPOSAL_SCHEMA_VERSION, type ContentProposal } from '@senars/schemas/proposal';
import type { GeneratedSuccessor } from './successor-generation';
import type { EconomyTaskBagKind } from '../types';

const CLASS_BY_KIND: Partial<Record<EconomyTaskBagKind, { mutationClass: string; writes: string[] }>> = {
  belief: { mutationClass: 'belief', writes: ['truth-frequency', 'truth-confidence'] },
  goal: { mutationClass: 'goal', writes: ['goal-state'] },
  rule: { mutationClass: 'rule', writes: ['rule-table'] },
  faculty: { mutationClass: 'faculty', writes: ['faculty-binding'] },
};

/** Map generated successors to content proposals, highest utility delta first. */
export function successorProposals(
  successors: readonly GeneratedSuccessor[],
  baseRevision: number,
  source = 'self-tool:successor'
): ContentProposal[] {
  return [...successors]
    .sort((a, b) => b.utilityDelta - a.utilityDelta)
    .map((successor, index) => {
      const task = successor.tasks[0];
      const declared = task ? CLASS_BY_KIND[task.kind] : undefined;
      return {
        proposalId: `succ:${successor.operation}:${index}`,
        schemaVersion: PROPOSAL_SCHEMA_VERSION,
        baseRevision,
        cyclesPerProposal: 1,
        issuedAtCycle: 0,
        kind: 'content',
        references: successor.tasks.slice(1).map((t) => t.term.toString()),
        source,
        ...(declared
          ? { mutationClass: declared.mutationClass, effects: { writes: declared.writes, egress: [] } }
          : {}),
        payload: {
          taskType: task?.kind === 'goal' ? 'goal' : 'belief',
          term: task?.term.toString() ?? successor.operation,
          truth: task
            ? { frequency: task.truth.f, confidence: task.truth.c }
            : undefined,
        },
      } satisfies ContentProposal;
    });
}

/** Submit successor proposals to a lifecycle and drain the batch through the judge. */
export function proposeSuccessors(
  successors: readonly GeneratedSuccessor[],
  lifecycle: ProposalLifecycle,
  boundary: ProposalBoundary = { resolves: () => true }
): AdmissionVerdict[] {
  for (const proposal of successorProposals(successors, lifecycle.stats().revision)) {
    lifecycle.submit(proposal);
  }
  return lifecycle.admit(boundary);
}
