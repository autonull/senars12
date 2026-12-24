import type { DerivationRecord } from '@senars/schemas';
import type { NALDerivation, NegotiationDecision } from '@senars/reflex/Negotiator';
import { asBeliefTruth, type TermTruth } from '@senars/terms/truth';
import { BoundedRing } from '@senars/util/collections';
import { makeId } from '@senars/util/id';
import { safeRatio, sumBy } from '@senars/util/numeric';
import { FOCUS_LOG_CAPACITY } from './game-focus-types';

export interface VetoDetail {
  cycle: number;
  action: string;
  vetoReason: string;
  derivation: { action: string; truth: TermTruth; source: string };
}

export interface VetoStats {
  totalVetos: number;
  episodeVetoCounts: number[];
  vetoRate: number;
  vetoDetails: VetoDetail[];
}

/** Veto bookkeeping (2C): counters, details, and the E7 justification records. */
export class VetoTracker {
  private vetoCount = 0;
  private vetoDetails: VetoDetail[] = [];
  private episodeVetoCounts: number[] = [];
  private currentEpisodeVetos = 0;
  private readonly justifications = new BoundedRing<DerivationRecord>(FOCUS_LOG_CAPACITY);

  track(cycle: number, decision: NegotiationDecision, nalDerivations: NALDerivation[]): void {
    this.vetoCount++;
    this.currentEpisodeVetos++;
    const vetoDerivation =
      nalDerivations.find(
        (d) => d.action === decision.action && d.truth.f < 0.3 && d.truth.c >= 0.8
      ) ?? nalDerivations[0];
    this.vetoDetails.push({
      cycle,
      action: decision.action!,
      vetoReason: decision.vetoedBy ?? 'unknown',
      derivation: vetoDerivation
        ? {
            action: vetoDerivation.action,
            truth: vetoDerivation.truth,
            source: vetoDerivation.source,
          }
        : { action: '', truth: { f: 0, c: 0 }, source: 'none' },
    });
    if (vetoDerivation)
      this.justifications.push(
        this.buildJustification(cycle, decision.action!, vetoDerivation)
      );
  }

  /** E7: build a DerivationRecord for a veto from the matched NAL derivation. */
  private buildJustification(
    cycle: number,
    action: string,
    derivation: NALDerivation
  ): DerivationRecord {
    const premise = derivation.premise ?? action;
    const premiseTruth = asBeliefTruth(derivation.truth);
    const stepId = makeId();
    const derived = {
      frequency: premiseTruth.frequency * premiseTruth.frequency,
      confidence: premiseTruth.confidence * premiseTruth.confidence,
    };
    return {
      derivationId: makeId(),
      taskId: makeId(),
      goalTerm: `veto(${action})`,
      steps: [
        {
          stepId,
          ruleId: 'deduction',
          ruleCategory: 'logic',
          premises: [premise, premise],
          conclusion: `veto(${action})`,
          truth: derived,
          premiseTruths: [premiseTruth, premiseTruth],
          evidenceLineage: [],
          independence: 'independent',
        },
      ],
      finalTruth: derived,
      totalCycles: 0,
      maxDepthReached: 0,
      timestamp: Date.now() + cycle,
      engine: 'nar',
    };
  }

  /** E7: recorder-verifiable justification record for every NAL veto. */
  getJustifications(): readonly DerivationRecord[] {
    return this.justifications.toArray();
  }

  /** Call at the end of each episode to track veto rate (2C). */
  markEpisodeEnd(): void {
    this.episodeVetoCounts.push(this.currentEpisodeVetos);
    this.currentEpisodeVetos = 0;
  }

  /** Get veto statistics (2C). */
  getStats(): VetoStats {
    const totalEpisodes = this.episodeVetoCounts.length + (this.currentEpisodeVetos > 0 ? 1 : 0);
    const totalVetosInEpisodes =
      sumBy(this.episodeVetoCounts, (count) => count) + this.currentEpisodeVetos;
    return {
      totalVetos: this.vetoCount,
      episodeVetoCounts: [...this.episodeVetoCounts, this.currentEpisodeVetos].filter((v) => v > 0),
      vetoRate: safeRatio(totalVetosInEpisodes, totalEpisodes),
      vetoDetails: [...this.vetoDetails],
    };
  }

  /** Reset veto tracking for a new run. */
  reset(): void {
    this.vetoCount = 0;
    this.vetoDetails = [];
    this.episodeVetoCounts = [];
    this.currentEpisodeVetos = 0;
    this.justifications.clear();
  }
}
