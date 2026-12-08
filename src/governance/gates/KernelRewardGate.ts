import { SenarsError } from '@senars/errors';
import type { PolicyViolationEvent } from '@senars/schemas/cognitive-events';
import type { GateOutcome, RewardGateInput, RewardGateOutput } from '@senars/schemas/gate-io';
import type { RewardDomain, SelfImprovementProposal } from '@senars/schemas/governance';
import { proposalRisk, SelfImprovementProposalSchema } from '@senars/schemas/governance';
import { makeId } from '@senars/util/id';
import { checkEffects, findClass } from '@senars/kernel/admission';
import { MUTATION_CLASS_TABLE } from '../mutation-classes';
import { KernelGate, projectOutcome } from './gate-base';

/** The targets a reward signal may mutate — trust and scheduling, never a belief's
 *  frequency or confidence. Derived from the loaded mutation-class table
 *  (TODO15 S2c): the reward row's allowed ports are the ceiling, and gate
 *  config may only narrow them — never widen into barred ports. */
const REWARD_ROW = findClass(MUTATION_CLASS_TABLE, 'reward');
const DEFAULT_ALLOWED_TARGETS = new Set(REWARD_ROW?.allowedPorts ?? []);

export class EpistemicFirewallViolation extends SenarsError {
  constructor(
    public readonly targetType: string,
    public readonly targetId: string,
    public readonly correlationId: string,
    allowedTargets: Iterable<string> = DEFAULT_ALLOWED_TARGETS,
    options?: ErrorOptions
  ) {
    super(
      `Epistemic firewall violation: Reward signal cannot mutate ${targetType} (target: ${targetId}). Allowed targets: ${[...allowedTargets].join(', ')}`,
      'CROSS_DOMAIN',
      { targetType, targetId, correlationId, allowedTargets: [...allowedTargets] },
      options
    );
    this.name = 'EpistemicFirewallViolation';
  }
}

export interface KernelRewardGateConfig {
  allowedTargets: ReadonlySet<string>;
  /** Measurement port (C57); absent ⇒ gate default telemetry fan-out. */
  measurement?: import('@senars/kernel/measurement').MeasurementPort;
}

export class KernelRewardGate extends KernelGate<PolicyViolationEvent> {
  private allowedTargets: ReadonlySet<string>;

  constructor(config?: Partial<KernelRewardGateConfig>) {
    super();
    this.setMeasurement(config?.measurement);
    // Config narrows the table ceiling; it can never widen past it.
    this.allowedTargets = config?.allowedTargets
      ? new Set([...config.allowedTargets].filter((t) => DEFAULT_ALLOWED_TARGETS.has(t)))
      : DEFAULT_ALLOWED_TARGETS;
  }

  protected override outcomeOf(output: unknown): GateOutcome {
    return projectOutcome<RewardGateOutput>(
      output,
      // A proposal requirement is a restriction, not a grant: nothing was mutated.
      (o) => o.accepted && !o.requiresProposal,
      (o) => (o.requiresProposal ? 'requires-proposal' : o.rejectionReason)
    );
  }

  process(input: RewardGateInput): RewardGateOutput {
    return this.decideAndRecord(
      'reward',
      input.targetType,
      input,
      (inp, correlation) => this.decideReward(inp, correlation),
      (inp) => inp.correlationId
    );
  }

  private decideReward(input: RewardGateInput, correlation: () => string): RewardGateOutput {
    const domain: RewardDomain = input.domain ?? 'external-reflex';

    const effectOk = REWARD_ROW
      ? checkEffects(REWARD_ROW, { writes: [input.targetType], egress: [] }).ok
      : false;
    if (!this.allowedTargets.has(input.targetType) || !effectOk) {
      const violation = new EpistemicFirewallViolation(
        input.targetType,
        input.targetId,
        correlation(),
        this.allowedTargets
      );

      this.recordPolicyViolation({
        policyId: 'epistemic-firewall',
        violationType: 'epistemic-firewall',
        detail: violation.message,
        correlationId: violation.correlationId,
      });

      return {
        accepted: false,
        epistemicFirewallViolation: true,
        rejectionReason: violation.message,
      };
    }

    if (domain !== 'external-reflex') {
      return { accepted: true, mutationApplied: false, requiresProposal: true };
    }

    return { accepted: true, mutationApplied: true };
  }
}

export class ExternalRewardGate extends KernelRewardGate {
  ingest(outcome: {
    rewardSignal: number;
    rewardType: RewardGateInput['rewardType'];
    targetId: string;
    eventId?: string;
  }): RewardGateOutput {
    return this.process({
      eventId: outcome.eventId ?? makeId(),
      rewardSignal: outcome.rewardSignal,
      rewardType: outcome.rewardType,
      targetType: 'policy-weights',
      targetId: outcome.targetId,
      domain: 'external-reflex',
    });
  }
}

export class SelfRewardGate extends KernelRewardGate {
  private queue: SelfImprovementProposal[] = [];

  propose(
    kind: SelfImprovementProposal['kind'],
    payload: Record<string, unknown>,
    rewardDomain: RewardDomain,
    correlationId = makeId()
  ): SelfImprovementProposal {
    return SelfImprovementProposalSchema.parse({
      proposalId: makeId(),
      kind,
      riskTier: proposalRisk(kind),
      payload,
      rewardDomain,
      correlationId,
    });
  }

  submit(
    kind: SelfImprovementProposal['kind'],
    payload: Record<string, unknown>,
    rewardDomain: RewardDomain,
    correlationId = makeId()
  ): SelfImprovementProposal {
    const proposal = this.propose(kind, payload, rewardDomain, correlationId);
    this.queue.push(proposal);
    return proposal;
  }

  pending(): ReadonlyArray<SelfImprovementProposal> {
    return this.queue;
  }

  drain(): SelfImprovementProposal[] {
    const out = [...this.queue];
    this.queue = [];
    return out;
  }
}
