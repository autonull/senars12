import type { NAR } from '@senars/agent';
import { TermBuilder } from '@senars/terms';
import { Truth } from '@senars/kernel/truth';
import { SeededRNG } from '@senars/util/random';
import { SenarsError } from '@senars/errors/senars-error';
import { rewardBeliefTerm } from '../reward-term';

export interface RLObservation {
  stateId: string;
  features?: Record<string, number>;
  reward?: number;
  terminal?: boolean;
  timestamp?: number;
}

export interface BeliefPerceptionAdapterConfig {
  sensorConfidence?: number;
  featureConfidence?: number;
}

interface ResolvedBeliefPerceptionAdapterConfig {
  sensorConfidence: number;
  featureConfidence: number;
}

export class BeliefPerceptionAdapter {
  private readonly nar: NAR;
  private readonly config: ResolvedBeliefPerceptionAdapterConfig;
  private readonly rng: SeededRNG;

  constructor(nar: NAR, config: BeliefPerceptionAdapterConfig = {}, seed = 1) {
    this.nar = nar;
    this.config = {
      sensorConfidence: config.sensorConfidence ?? 0.95,
      featureConfidence: config.featureConfidence ?? 0.9,
    };
    this.rng = new SeededRNG(seed);
  }

  /** Convert an RL observation to belief tasks and input them to NAR */
  async perceive(observation: RLObservation): Promise<void> {
    // State observation: (self --> state:s_X_Y)
    const sanitizedStateId = observation.stateId.replace(/:/g, '_');
    const stateTerm = TermBuilder.atom(sanitizedStateId);
    const selfTerm = TermBuilder.atom('self');
    const stateInheritance = TermBuilder.inheritance(selfTerm, stateTerm);
    if (!stateInheritance)
      throw new SenarsError(
        `Invalid inheritance: ${selfTerm} --> ${stateTerm}`,
        'VALIDATION_ERROR',
        { selfTerm, stateTerm }
      );
    await this.nar.believe(stateInheritance, Truth.create(1.0, this.config.sensorConfidence));

    // Feature observations
    if (observation.features) {
      for (const [feature, value] of Object.entries(observation.features)) {
        const featureTerm = TermBuilder.atom(`feature_${feature}`);
        const valueTerm = TermBuilder.atom(value > 0 ? 'present' : 'absent');
        const featureInheritance = TermBuilder.inheritance(featureTerm, valueTerm);
        if (!featureInheritance)
          throw new SenarsError(
            `Invalid inheritance: ${featureTerm} --> ${valueTerm}`,
            'VALIDATION_ERROR',
            { featureTerm, valueTerm }
          );
        await this.nar.believe(
          featureInheritance,
          Truth.create(1.0, this.config.featureConfidence)
        );
      }
    }

    // Reward observation if present
    if (observation.reward !== undefined) {
      const { reward } = observation;
      const confidence = Math.min(0.95, 0.5 + Math.abs(reward) * 0.4);
      await this.nar.believe(rewardBeliefTerm(reward), Truth.create(Math.abs(reward), confidence));
    }

    // Terminal state observation
    if (observation.terminal) {
      const terminalTerm = TermBuilder.inheritance(
        TermBuilder.atom('state_terminal'),
        TermBuilder.atom('reached')
      );
      if (!terminalTerm)
        throw new SenarsError(
          `Invalid inheritance: state:terminal --> reached`,
          'VALIDATION_ERROR'
        );
      await this.nar.believe(terminalTerm, Truth.create(1.0, this.config.sensorConfidence));
    }
  }

  /** Add noisy observation (for testing sensor reliability) */
  async perceiveNoisy(observation: RLObservation, noiseLevel: number): Promise<void> {
    const baseConfidence = this.config.sensorConfidence;
    const noisyConfidence = Math.max(0.1, baseConfidence - noiseLevel * this.rng.next());

    const sanitizedStateId = observation.stateId.replace(/:/g, '_');
    const stateTerm = TermBuilder.atom(sanitizedStateId);
    const selfTerm = TermBuilder.atom('self');
    const stateInheritance = TermBuilder.inheritance(selfTerm, stateTerm);
    if (!stateInheritance)
      throw new SenarsError(
        `Invalid inheritance: ${selfTerm} --> ${stateTerm}`,
        'VALIDATION_ERROR',
        { selfTerm, stateTerm }
      );
    await this.nar.believe(stateInheritance, Truth.create(1.0, noisyConfidence));
  }

  getNAR(): NAR {
    return this.nar;
  }
}
