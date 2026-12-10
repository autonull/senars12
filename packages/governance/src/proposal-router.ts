/**
 * ProposalRouter — routes self-improvement proposals through validation/approval.
 * Extracted to break SelfMetaGame.ts <-> governance/pipeline.ts cycle.
 * Single home (TODO17 P6 wiring): pipeline.ts imports and re-exports from here.
 */

import type { AutonomyMode, SelfImprovementProposal } from '@senars/schemas/governance';
import { permitsExecution } from '@senars/schemas/governance';
import { findKnobSpec } from '@senars/rlfp/knobs';

export type ProposalRoute = 'auto-apply' | 'sandbox-validate' | 'human-approval';

export interface ProposalActuators {
  applyFocusWeight?: (focusId: string, weight: number) => void;
  applyKnob?: (knob: string, value: number) => void;
  applySchemaPatch?: (patch: {
    schemaId: string;
    mettaProgram: string;
    sourceDerivationIds: string[];
  }) => void;
}

export interface ValidationVerdict {
  approved: boolean;
  reason: string;
}

export class SandboxValidator {
  validate(proposal: SelfImprovementProposal): ValidationVerdict {
    if (proposal.kind !== 'knob-tune')
      return {
        approved: false,
        reason: `No automated checks for ${proposal.kind}; requires human review`,
      };
    const { knob, value } = proposal.payload;
    const knobName = String(knob);

    const spec = findKnobSpec(knobName);
    if (!spec)
      return {
        approved: false,
        reason: `Unknown ${knobName.startsWith('systemOne.') ? 'systemOne ' : ''}knob '${knobName}'`,
      };
    // The `typeof` narrows `unknown` for the range test below; `Number.isFinite`
    // then closes what the `isNaN` pair let through — `Infinity` passed as
    // "numeric" and was only rejected later by accident of the range compare.
    if (typeof value !== 'number' || !Number.isFinite(value))
      return { approved: false, reason: `Non-numeric value for '${spec.name}'` };
    if (value < spec.min || value > spec.max)
      return {
        approved: false,
        reason: `'${spec.name}'=${value} outside [${spec.min}, ${spec.max}]`,
      };
    return { approved: true, reason: `'${spec.name}'=${value} within [${spec.min}, ${spec.max}]` };
  }
}

export class ProposalRouter {
  private awaitingValidation: SelfImprovementProposal[] = [];
  private awaitingApproval: SelfImprovementProposal[] = [];

  route(
    proposal: SelfImprovementProposal,
    mode: AutonomyMode,
    actuators: ProposalActuators = {},
    validator?: SandboxValidator
  ): { route: ProposalRoute; applied: boolean; reason: string } {
    if (proposal.riskTier === 'high') {
      this.awaitingApproval.push(proposal);
      return {
        route: 'human-approval',
        applied: false,
        reason: `High-risk ${proposal.kind} requires human/external approval`,
      };
    }
    if (proposal.riskTier === 'medium') {
      const verdict = validator?.validate(proposal);
      const executable = permitsExecution(mode);
      if (
        verdict?.approved &&
        executable &&
        proposal.kind === 'knob-tune' &&
        actuators.applyKnob &&
        typeof proposal.payload['knob'] === 'string' &&
        typeof proposal.payload['value'] === 'number'
      ) {
        actuators.applyKnob(
          proposal.payload['knob'] as string,
          proposal.payload['value'] as number
        );
        return {
          route: 'auto-apply',
          applied: true,
          reason: `Sandbox-validated: ${verdict.reason}`,
        };
      }
      this.awaitingValidation.push(proposal);
      return {
        route: 'sandbox-validate',
        applied: false,
        reason: verdict
          ? `Held: ${verdict.reason}`
          : `Medium-risk ${proposal.kind} requires sandbox validation`,
      };
    }
    if (!permitsExecution(mode)) {
      this.awaitingApproval.push(proposal);
      return {
        route: 'human-approval',
        applied: false,
        reason: `Mode ${mode} prohibits auto-apply`,
      };
    }
    const { kind, payload } = proposal;
    if (
      kind === 'focus-weight' &&
      actuators.applyFocusWeight &&
      typeof payload['focusId'] === 'string' &&
      typeof payload['weight'] === 'number'
    ) {
      actuators.applyFocusWeight(payload['focusId'] as string, payload['weight'] as number);
      return { route: 'auto-apply', applied: true, reason: 'Low-risk focus-weight auto-applied' };
    }
    if (kind === 'strategy-switch' && mode !== 'sandbox-execute') {
      return {
        route: 'auto-apply',
        applied: false,
        reason: 'No actuator registered for strategy-switch; held as approved-pending',
      };
    }
    // Phase E: Governance-gated schema evolution
    if (
      kind === 'schema-evolution' &&
      actuators.applySchemaPatch &&
      typeof payload['schemaId'] === 'string' &&
      typeof payload['mettaProgram'] === 'string' &&
      Array.isArray(payload['sourceDerivationIds'])
    ) {
      actuators.applySchemaPatch({
        schemaId: payload['schemaId'] as string,
        mettaProgram: payload['mettaProgram'] as string,
        sourceDerivationIds: payload['sourceDerivationIds'] as string[],
      });
      return { route: 'auto-apply', applied: true, reason: 'Schema evolution patch auto-applied' };
    }
    // Phase E: Metta↔NAL arbiter loop closure
    if (
      kind === 'metta-rule-adoption' &&
      actuators.applySchemaPatch &&
      typeof payload['mettaProgram'] === 'string' &&
      Array.isArray(payload['sourceDerivationIds'])
    ) {
      actuators.applySchemaPatch({
        schemaId: `metta-rule-${Date.now()}`,
        mettaProgram: payload['mettaProgram'] as string,
        sourceDerivationIds: payload['sourceDerivationIds'] as string[],
      });
      return { route: 'auto-apply', applied: true, reason: 'MeTTa rule adoption auto-applied' };
    }
    if (kind === 'schema-promotion') {
      return {
        route: 'auto-apply',
        applied: false,
        reason: 'Schema promotion recorded; requires manual adoption',
      };
    }
    this.awaitingApproval.push(proposal);
    return {
      route: 'human-approval',
      applied: false,
      reason: `No actuator for low-risk ${kind}; queued for review`,
    };
  }

  getAwaitingValidation(): ReadonlyArray<SelfImprovementProposal> {
    return this.awaitingValidation;
  }

  getAwaitingApproval(): ReadonlyArray<SelfImprovementProposal> {
    return this.awaitingApproval;
  }

  /** D14: consume held validation proposals — nothing queues forever. Each is
   *  re-routed (with the supplied validator/actuators) and removed from the queue. */
  drainAwaitingValidation(
    actuators: ProposalActuators = {},
    validator?: SandboxValidator
  ): Array<{
    proposal: SelfImprovementProposal;
    route: ProposalRoute;
    applied: boolean;
    reason: string;
  }> {
    const held = this.awaitingValidation.splice(0);
    return held.map((proposal) => ({
      proposal,
      ...this.route(proposal, 'low-risk-auto-merge', actuators, validator),
    }));
  }

  /** D14: consume held approval proposals (callers apply their own human-review flow). */
  drainAwaitingApproval(): SelfImprovementProposal[] {
    return this.awaitingApproval.splice(0);
  }

  /** Reset held queues (retained from the extracted router, TODO17 P6 wiring). */
  clear(): void {
    this.awaitingValidation = [];
    this.awaitingApproval = [];
  }
}
