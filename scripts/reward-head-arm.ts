#!/usr/bin/env tsx

/**
 * Arcade arm that uses the promoted reward head (reward-v1) for action selection.
 * The reward head takes Q-values as features and predicts P(reward > 0).
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { loadHeadArtifacts } from '@senars/lm/system-one/head-artifacts.js';
import type { Game } from '@senars/game/Game.js';
import type { ActionProposal, Reflex } from '@senars/reflex/Reflex.js';
import type { Perception } from '@senars/game/Game.js';

export interface RewardHeadArmOptions {
  artifactDir?: string;
  epsilon?: number;
}

export class RewardHeadArm implements Reflex<Perception, string> {
  readonly id = 'reward-head';
  private head: any;
  private epsilon: number;
  private readonly artifactDir: string;

  constructor(options: RewardHeadArmOptions = {}) {
    this.epsilon = options.epsilon ?? 0.1;
    this.artifactDir = options.artifactDir ?? '.reports/arcade-heads/reward-v1';
  }

  async load(): Promise<void> {
    this.head = await loadHeadArtifacts(this.artifactDir);
    console.log(`Loaded reward head: ${this.head.modelDigest}`);
  }

  propose(state: Perception, legalActions: string[]): ActionProposal[] {
    if (!this.head) {
      // Fallback: uniform random
      return legalActions.map((action, i) => ({
        action,
        value: 1 / legalActions.length,
        confidence: 1 / legalActions.length,
        source: this.id,
      }));
    }

    // Get Q-values for each action from the state
    // The state needs to carry Q-value information
    const qValues = this.extractQValues(state, legalActions);
    
    if (!qValues || qValues.length === 0) {
      // Fallback: uniform random
      return legalActions.map((action, i) => ({
        action,
        value: 1 / legalActions.length,
        confidence: 1 / legalActions.length,
        source: this.id,
      }));
    }

    // Use reward head to predict P(reward > 0) for each action
    const predictions = legalActions.map((action, i) => {
      const features = new Float32Array(qValues[i] ?? [0, 0, 0, 0]);
      const score = this.head.score(features, action);
      return { action, score };
    });

    // Sort by predicted value
    predictions.sort((a, b) => b.score - a.score);

    // Epsilon-greedy: with epsilon, explore randomly
    if (Math.random() < this.epsilon) {
      const randomIdx = Math.floor(Math.random() * legalActions.length);
      return [{
        action: legalActions[randomIdx]!,
        value: predictions[randomIdx]!.score,
        confidence: predictions[randomIdx]!.score,
        source: this.id,
      }];
    }

    // Exploit: pick best action
    const best = predictions[0];
    if (!best) {
      return legalActions.map((action) => ({
        action,
        value: 0,
        confidence: 0,
        source: this.id,
      }));
    }
    return [{
      action: best.action,
      value: best.score,
      confidence: best.score,
      source: this.id,
    }];
  }

  learn(event: { perception?: Perception; actionProposed: string; actionExecuted?: string; reward: number }): void {
    // No learning - this is a fixed head
  }

  private extractQValues(state: Perception, legalActions: string[]): number[][] | null {
    // The state needs to carry Q-values. Check if it has them.
    // For bandit, the state is simple and Q-values are in the agent's QBeliefStore.
    // We need to pass Q-values through the perception or state.
    if ('qValues' in state && Array.isArray((state as any).qValues)) {
      return (state as any).qValues;
    }
    return null;
  }
}

export async function createRewardHeadArm(options: RewardHeadArmOptions = {}): Promise<RewardHeadArm> {
  const arm = new RewardHeadArm(options);
  await arm.load();
  return arm;
}