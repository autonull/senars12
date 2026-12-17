#!/usr/bin/env tsx

/**
 * P2.A-TANGIBLE: Arcade demo with promoted reward head arm.
 * Runs bandit environment with reward-head arm vs baselines.
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '@senars/util/fs';
import { mean, stdDev } from '@senars/util/numeric';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { NAR, TermBuilder } from '@senars/nar';
import { BanditNativeAgent, QBeliefStore, decodeQExpectation } from '@senars/rl';
import { mulberry32 } from '@senars/util/random';
import { loadHeadArtifacts } from '@senars/lm/system-one/head-artifacts.js';
import { BrierHarness } from '@senars/eval/brier-harness.js';

const actionNames = ['pull_arm_0', 'pull_arm_1', 'pull_arm_2'];
const numActions = actionNames.length;

interface ArmResult {
  name: string;
  rewards: number[];
  brierScores: number[];
}

class RewardHeadAgent {
  private head: any;
  private qStore: QBeliefStore;
  private nar: NAR;
  private agent: BanditNativeAgent;
  private stateTerm: any;
  private toolPrefix: string;

  constructor(nar: NAR, qStore: QBeliefStore, agent: BanditNativeAgent, head: any, toolPrefix: string) {
    this.nar = nar;
    this.qStore = qStore;
    this.agent = agent;
    this.head = head;
    this.toolPrefix = toolPrefix;
    this.stateTerm = TermBuilder.atom('bandit_state');
  }

  async step(game: BanditGame): Promise<{ actionIdx: number; reward: number; terminal: boolean; predicted: number; qValues: number[] }> {
    const stateId = 'bandit_state';
    
    // Perceive
    await this.agent.perception.perceive({ stateId, reward: 0 });
    await this.agent.nar.run(this.agent.maxDerivationsPerStep);

    // Get Q-values for ALL actions
    const qValues: number[] = [];
    for (const actionName of actionNames) {
      const actionTerm = TermBuilder.atom(`${this.toolPrefix}${actionName}`);
      const value = this.agent.qStore.getValue(this.stateTerm, actionTerm);
      const qValue = value ? decodeQExpectation(value) : 0;
      qValues.push(qValue);
    }

    // Use reward head to predict P(reward > 0) for each action
    // The reward head expects 4 features: Q-values for 3 actions + padding
    const features = new Float32Array([...qValues, 0]); // 4th feature is padding
    const predictions = actionNames.map((action, i) => {
      const score = this.head.score(features, action);
      return { action, score, qValue: qValues[i] };
    });

    // Pick action with highest predicted probability
    predictions.sort((a, b) => b.score - a.score);
    const bestPrediction = predictions[0];
    if (!bestPrediction) throw new Error('No predictions available');
    const bestAction = bestPrediction.action;
    const actionIdx = actionNames.indexOf(bestAction);
    const predicted = bestPrediction.score;

    // Execute action
    const actionTerm = TermBuilder.atom(`${this.toolPrefix}${actionNames[actionIdx]}`);
    const { reward, terminal } = game.step(actionIdx);

    // Update Q-values
    const nextStateTerm = TermBuilder.atom('bandit_state');
    await this.agent.qStore.updateValueQLearning(this.stateTerm, actionTerm, reward, 0.1, 0.9);
    this.stateTerm = nextStateTerm;

    return { actionIdx, reward, terminal, predicted, qValues };
  }
}

async function runBanditExperiment(
  armName: string,
  seed: number,
  episodes: number,
  stepsPerEpisode: number,
  useRewardHead: boolean,
  head?: any
): Promise<ArmResult> {
  const game = new BanditGame({ numArms: 3, armMeans: [0.2, 0.5, 0.8], seed });
  const nar = new NAR({
    enableTools: true,
    enableSelf: false,
    enableRLFP: false,
    persistState: false,
    maxConcepts: 10000,
    maxDerivationsPerStep: 200,
    maxDerivationDepth: 15,
    activationDecayRate: 0.01,
    consolidationInterval: 1000,
    cpuThrottleMs: 0,
    sampleSize: 100,
    cyclesPerStep: 10,
    rng: mulberry32(seed),
  });

  const toolPrefix = `bandit_seed${seed}_`;
  for (let i = 0; i < numActions; i++) {
    const actionName = actionNames[i]!;
    const toolName = `${toolPrefix}${actionName}`;
    nar.tools.register({
      name: toolName,
      description: actionName,
      parameters: { type: 'object', properties: {} },
      execute: async () => ({ success: true, content: { arm: i } }),
    });
  }

  const qStore = new QBeliefStore(nar, nar.rng, { capacity: 10000 });
  const agent = new BanditNativeAgent(nar, numActions, 3);
  (agent as any).getAvailableActions = () => actionNames.map(name => TermBuilder.atom(`${toolPrefix}${name}`));
  (agent as any).getActionName = (action: number) => `${toolPrefix}${actionNames[action]}`;

  let rewardHeadAgent: RewardHeadAgent | null = null;
  if (useRewardHead && head) {
    rewardHeadAgent = new RewardHeadAgent(nar, qStore, agent, head, toolPrefix);
  }

  const harness = new BrierHarness();
  const rewards: number[] = [];

  for (let ep = 0; ep < episodes; ep++) {
    game.reset();
    let episodeReward = 0;

    for (let step = 0; step < stepsPerEpisode; step++) {
      let actionIdx: number;
      let reward: number;
      let terminal: boolean;
      let predicted: number;

      if (useRewardHead && rewardHeadAgent) {
        const result = await rewardHeadAgent.step(game);
        actionIdx = result.actionIdx;
        reward = result.reward;
        terminal = result.terminal;
        predicted = result.predicted;
      } else {
        // Baseline: use agent's selector (epsilon-greedy)
        await agent.perception.perceive({ stateId: 'bandit_state', reward: 0 });
        await agent.nar.run(agent.maxDerivationsPerStep);
        
        actionIdx = agent.selector.selectAction('bandit_state', agent.nar, agent.qStore, agent.actionAdapter);
        const actionTerm = TermBuilder.atom(`${toolPrefix}${actionNames[actionIdx]}`);
        const stepResult = game.step(actionIdx);
        reward = stepResult.reward;
        terminal = stepResult.terminal;
        
        // Get Q-value for predicted probability
        const stateTerm = TermBuilder.atom('bandit_state');
        const value = agent.qStore.getValue(stateTerm, actionTerm);
        const qValue = value ? decodeQExpectation(value) : 0;
        predicted = 1 / (1 + Math.exp(-qValue * 2));
        
        await agent.qStore.updateValueQLearning(stateTerm, actionTerm, reward, 0.1, 0.9);
      }

      episodeReward += reward;
      
      // Record to BrierHarness
      const actionName = actionNames[actionIdx]!;
      harness.record({
        arm: armName,
        game: `${seed}-ep${ep}`,
        stateId: 'bandit_state',
        action: actionName,
        predicted,
        observed: reward > 0 ? 1 : 0,
        reward,
        latencyMs: 0,
        handover: false,
      });

      if (terminal) break;
    }
    rewards.push(episodeReward);
  }

  // NAR doesn't have a shutdown method; just let it be garbage collected
  // await nar.shutdown?.();

  // Compute Brier scores per game
  const brierScores = harness.gamesByArm(armName).map(game => {
    const rows = harness.byArm(armName).filter(r => r.game === game);
    return rows.reduce((sum, r) => sum + (r.predicted - r.observed) ** 2, 0) / rows.length;
  });

  return { name: armName, rewards, brierScores };
}

async function main() {
  const outDir = '.reports/arcade-reward-demo';
  await ensureDir(outDir);

  console.log('=== P2.A-TANGIBLE: Arcade Reward Head Demo ===\n');

  // Load reward head
  console.log('Loading reward head artifact...');
  const head = await loadHeadArtifacts('.reports/arcade-heads/reward-v1');
  console.log(`Loaded: ${head.modelDigest}\n`);

  const seeds = 5;
  const episodes = 10;
  const steps = 20;

  const results: ArmResult[] = [];

  // Run reward head arm
  console.log('Running reward-head arm...');
  for (let seed = 0; seed < seeds; seed++) {
    const result = await runBanditExperiment('reward-head', seed, episodes, steps, true, head);
    results.push(result);
    console.log(`  Seed ${seed}: mean reward = ${mean(result.rewards).toFixed(3)}, macro Brier = ${mean(result.brierScores).toFixed(4)}`);
  }

  // Run baseline (epsilon-greedy)
  console.log('\nRunning epsilon-greedy baseline...');
  for (let seed = 0; seed < seeds; seed++) {
    const result = await runBanditExperiment('epsilon-greedy', seed, episodes, steps, false);
    results.push(result);
    console.log(`  Seed ${seed}: mean reward = ${mean(result.rewards).toFixed(3)}, macro Brier = ${mean(result.brierScores).toFixed(4)}`);
  }

  // Aggregate results
  console.log('\n=== Aggregate Results ===');
  const arms = ['reward-head', 'epsilon-greedy'];
  for (const arm of arms) {
    const armResults = results.filter(r => r.name === arm);
    const allRewards = armResults.flatMap(r => r.rewards);
    const allBriers = armResults.flatMap(r => r.brierScores);
    console.log(`${arm}:`);
    console.log(`  Mean reward: ${mean(allRewards).toFixed(3)} ± ${stdDev(allRewards).toFixed(3)}`);
    console.log(`  Macro Brier: ${mean(allBriers).toFixed(4)} ± ${stdDev(allBriers).toFixed(4)}`);
  }

  // Save results
  const report = {
    timestamp: Date.now(),
    rewardHeadDigest: head.modelDigest,
    seeds,
    episodes,
    stepsPerEpisode: steps,
    results: results.map(r => ({
      arm: r.name,
      rewards: r.rewards,
      meanReward: mean(r.rewards),
      brierScores: r.brierScores,
      meanBrier: mean(r.brierScores),
    })),
  };
  await fs.writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\nReport saved to: ${join(outDir, 'report.json')}`);

  // Determine if reward head outperforms baseline
  const rewardHeadRewards = results.filter(r => r.name === 'reward-head').flatMap(r => r.rewards);
  const baselineRewards = results.filter(r => r.name === 'epsilon-greedy').flatMap(r => r.rewards);
  const rewardHeadBrier = results.filter(r => r.name === 'reward-head').flatMap(r => r.brierScores);
  const baselineBrier = results.filter(r => r.name === 'epsilon-greedy').flatMap(r => r.brierScores);

  const rewardHeadMeanReward = mean(rewardHeadRewards);
  const baselineMeanReward = mean(baselineRewards);
  const rewardHeadMeanBrier = mean(rewardHeadBrier);
  const baselineMeanBrier = mean(baselineBrier);

  console.log('\n=== Comparison ===');
  console.log(`Reward Head:  reward=${rewardHeadMeanReward.toFixed(3)}, Brier=${rewardHeadMeanBrier.toFixed(4)}`);
  console.log(`Baseline:     reward=${baselineMeanReward.toFixed(3)}, Brier=${baselineMeanBrier.toFixed(4)}`);
  console.log(`Diff (reward): ${(rewardHeadMeanReward - baselineMeanReward).toFixed(3)}`);
  console.log(`Diff (Brier):  ${(rewardHeadMeanBrier - baselineMeanBrier).toFixed(4)}`);

  if (rewardHeadMeanReward > baselineMeanReward) {
    console.log('\n✅ REWARD HEAD OUTPERFORMS BASELINE ON REWARD');
  } else {
    console.log('\n❌ Reward head does not outperform baseline on reward');
  }

  if (rewardHeadMeanBrier < baselineMeanBrier) {
    console.log('✅ REWARD HEAD OUTPERFORMS BASELINE ON BRIER (better calibration)');
  } else {
    console.log('❌ Reward head does not outperform baseline on Brier');
  }
}

main().catch(console.error);