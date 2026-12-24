import type { CognitiveParameters } from '@senars/config/cognitive-parameters';
import { isRetryableError } from '@senars/errors';
import { type GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { KernelBudgetGate } from '@senars/governance/gates/KernelBudgetGate';
import { PUBLIC_SOURCE_TRUST, SHADOW_EVIDENCE_TRUST } from '@senars/kernel/stamp';
import type { SourceReputation } from '@senars/kernel/source-reputation';
import { ShadowValidator } from '@senars/lm';
import type { Memory } from '@senars/memory';
import { ORACLE_OPERATIONS, type OracleOperation, type OracleRegistry } from '@senars/oracles/oracle';
import { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import type { RuleProcessor, RuleTableStore } from '@senars/rules';
import { VERIFIER_TRUTH_TABLE } from '@senars/rules/verifier-truth-table';
import type { CognitiveEvent } from '@senars/schemas/index';
import { StreamReasoner } from '@senars/stream/reasoner';
import { Truth, termParser } from '@senars/terms';

export interface ProposalSetupContext {
  memory: Memory;
  processor: RuleProcessor;
  gates: GateRegistry;
  budgetGate: KernelBudgetGate;
  ruleTable: RuleTableStore;
  cognitiveParams: CognitiveParameters;
  sourceReputation: () => SourceReputation | undefined;
  resolves: (narsese: string) => boolean;
  record: (event: CognitiveEvent) => void;
  effectOracles: OracleRegistry;
}

export function createProposalProducer(context: ProposalSetupContext): LMProposalProducer {
  const {
    memory,
    processor,
    gates,
    budgetGate,
    ruleTable,
    cognitiveParams,
    sourceReputation,
    resolves,
    record,
    effectOracles,
  } = context;
  const shadowValidator = new ShadowValidator();
  return new LMProposalProducer(
    new StreamReasoner({ gates, backendTimeoutMs: cognitiveParams.lm.callTimeoutMs }),
    processor,
    {
      resolves,
      record,
      // S2c production binding: stage-2 budget quote/reserve through the
      // NAR's budget gate; stage-3 trust floor bound over adapted task
      // stamps plus shadow receipts (S4.2 tier). Content candidates run
      // the shadow validator against current beliefs; rule candidates
      // must name a verifier-table truth function (params-only
      // recomputation coverage). A failing shadow verdict mints no
      // receipt, so floors requiring `shadow` evidence stay fail-closed.
      budgetPort: budgetGate,
      // Stage-5 production binding (TODO16 §1.7/P7): source standing is
      // the attached source-reputation multiplier (default-neutral 1
      // when no track record/reputation port is attached — the same
      // convention SourceReputation uses for unknown sources). Policy
      // programs resolve from the declared registry by default.
      standingOf: (source) => sourceReputation()?.multiplier(source) ?? 1,
      // Effect execution (P5/§1.3): every oracle-operation egress kind
      // performs through the registry post-commit — producers submit,
      // only the executor performs. Outcomes feed source standing:
      // done ⇒ confirmed, dead-letter ⇒ contradicted.
      effectHandlers: Object.fromEntries(
        ORACLE_OPERATIONS.map((op) => [
          op,
          async (effect, proposal) => {
            const payload = proposal.payload as
              | { term?: unknown; ruleId?: unknown; name?: unknown }
              | undefined;
            const input =
              typeof payload?.term === 'string'
                ? payload.term
                : String(payload?.ruleId ?? payload?.name ?? '');
            const out = await effectOracles.call(op as OracleOperation, {
              operation: op as OracleOperation,
              args: [input],
            });
            return {
              effectId: effect.id,
              ok: out.meta.error === undefined,
              detail: out.meta.error,
            };
          },
        ])
      ),
      effectIsRetryable: isRetryableError,
      onEffectOutcome: (outcome, proposal) => {
        sourceReputation()?.record(
          (proposal as { source?: string }).source ?? 'self',
          outcome.ok ? 'confirmed' : 'contradicted'
        );
      },
      trustTable: { ...PUBLIC_SOURCE_TRUST, shadow: SHADOW_EVIDENCE_TRUST },
      shadowValidate: (candidate) => {
        try {
          if (candidate.kind === 'rule') {
            const fn = candidate.proposal.payload.truthFn;
            return (
              fn in VERIFIER_TRUTH_TABLE.BINARY_TRUTH || fn in VERIFIER_TRUTH_TABLE.UNARY_TRUTH
            );
          }
          const term = termParser.parse(candidate.term);
          const beliefs = memory.listConcepts().flatMap((c) => c.getBeliefs());
          return shadowValidator.validate(
            {
              term,
              truth: candidate.truth
                ? Truth.create(candidate.truth.f, candidate.truth.c)
                : undefined,
            },
            beliefs
          ).valid;
        } catch {
          return false; // an unavailable shadow check mints no receipt (fail-closed)
        }
      },
      // A10: a rule proposal that clears the lifecycle becomes a table entry at
      // the revision the committing event stated. The table rebuilds the
      // processor's index, so dispatch and the artifact cannot agree.
      admitRule: {
        admit: (declaration, admitted) =>
          ruleTable.admit(declaration, admitted.revision, admitted.baseRevision, {
            proposalId: admitted.proposalId,
          }),
      },
    }
  );
}
