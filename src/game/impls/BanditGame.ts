import { maxScore } from '@senars/util/collections';
import { clamp01, safeRatio } from '@senars/util/numeric';
import { SeededRNG } from '@senars/util/random';
import { SenarsError } from '@senars/errors/senars-error';
import type { GameOutcome, Perception } from '../Game';
import { GameBase } from '../GameBase';

export interface BanditDriftConfig {
  changeInterval: number;
  changeMagnitude: number;
}

export interface BanditGameConfig {
  numArms: number;
  armMeans: number[];
  seed: number;
  /** Optional non-stationarity: means drift every `changeInterval` steps. */
  drift?: BanditDriftConfig;
  id?: string;
  [key: string]: unknown;
}

/**
 * Multi-armed bandit as a `Game` (DQ2: no Environment layer). Bernoulli rewards;
 * drift draws happen before reward draws to preserve the historical RNG order.
 */
export class BanditGame extends GameBase<number, number> {
  private armMeans: number[];
  private readonly drift?: BanditDriftConfig;
  private readonly pulls: number[];
  private readonly rewardSum: number[];

  constructor(config: BanditGameConfig) {
    super(config.id ?? 'bandit', config);
    this.armMeans = [...config.armMeans];
    this.drift = config.drift;
    this.pulls = config.armMeans.map(() => 0);
    this.rewardSum = config.armMeans.map(() => 0);
  }

  protected override getInitialState(): number {
    return 0;
  }

  protected getStateId(_state: number): string {
    return 'bandit';
  }

  override step(action: number): GameOutcome {
    if (action < 0 || action >= this.armMeans.length) {
      throw new SenarsError(`Invalid action: ${action}`, 'VALIDATION_ERROR');
    }
    this.incrementStep();
    if (this.drift && this.stepCount % this.drift.changeInterval === 0) {
      this.driftMeans();
    }
    const reward = this.rng.next() < (this.armMeans[action] ?? 0) ? 1 : 0;
    this.pulls[action] = (this.pulls[action] ?? 0) + 1;
    this.rewardSum[action] = (this.rewardSum[action] ?? 0) + reward;
    return { reward, terminal: false };
  }

  override isTerminal(_state: number): boolean {
    return false;
  }

  override legalActions(_state: number): number[] {
    return this.armMeans.map((_, i) => i);
  }

  override state(): number {
    return this.stepCount;
  }

  override observe(): Perception {
    const features: Record<string, number> = { step: this.stepCount };
    for (let i = 0; i < this.armMeans.length; i++) {
      features[`arm${i}_pulls`] = this.pulls[i] ?? 0;
      features[`arm${i}_avg`] = safeRatio(this.rewardSum[i] ?? 0, this.pulls[i] ?? 0, 0.5);
    }
    return { stateId: 'bandit', features, confidence: 1.0, terminal: false };
  }

  override reset(): number {
    this.stepCount = 0;
    this.pulls.fill(0);
    this.rewardSum.fill(0);
    return this.getInitialState();
  }

  getNumArms(): number {
    return this.armMeans.length;
  }

  getCurrentMeans(): number[] {
    return [...this.armMeans];
  }

  getOptimalArm(): number {
    return this.armMeans.indexOf(maxScore(this.armMeans, (mean) => mean));
  }

  private driftMeans(): void {
    const magnitude = this.drift?.changeMagnitude ?? 0;
    this.armMeans = this.armMeans.map((mean) => {
      const next = mean + (this.rng.next() * 2 - 1) * magnitude;
      return clamp01(next);
    });
  }
}

export function createBanditGame(config: BanditGameConfig): BanditGame {
  return new BanditGame(config);
}
