#!/usr/bin/env tsx

/**
 * Create frozen eval set from reward training holdout data
 * with proper baseline for first model promotion
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { program } from 'commander';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { NAR, TermBuilder } from '@senars/nar';
import { BanditNativeAgent, QBeliefStore, decodeQExpectation } from '@senars/rl';
import { mulberry32 } from '@senars/util/random';
import { writeEvalSet, FrozenEvalRow, evalMetrics } from '@senars/lm/system-one/eval-set';
import { sha256Prefixed } from '@senars/util/hash';

program
  .name('create-reward-frozen-eval')
  .description('Create frozen eval set from reward training holdout')
  .option('--seeds <number>', 'Number of seeds (default: 5)', '5')
  .option('--episodes <number>', 'Episodes per seed (default: 5)', '5')
  .option('--steps <number>', 'Steps per episode (default: 20)', '20')
  .option('--output <path>', 'Output path', '.reports/training/frozen-eval-reward.json')
  .option('--baseline-output <path>', 'Baseline metrics output', '.reports/training/baseline-metrics.json')
  .parse();

const options = program.opts();
const numSeeds = parseInt(options.seeds, 10);
const episodesPerSeed = parseInt(options.episodes, 10);
const stepsPerEpisode = parseInt(options.steps, 10);
const outputPath = options.output;
const baselineOutputPath = options.baselineOutput;

const actionNames = ['pull_arm_0', 'pull_arm_1', 'pull_arm_2'];
const numActions = actionNames.length;

async function collectHoldoutData(
  numSeeds: number,
  episodesPerSeed: number,
  stepsPerEpisode: number
): Promise<{ rows: FrozenEvalRow[]; labels: number[] }> {
  const rows: FrozenEvalRow[] = [];
  const labels: number[] = [];

  for (let seed = 0; seed < numSeeds; seed++) {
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

    // Register tools with seed-specific prefix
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

    for (let ep = 0; ep < episodesPerSeed; ep++) {
      game.reset();
      let stateId = 'bandit_state';
      let stateTerm = TermBuilder.atom(stateId);

      for (let step = 0; step < stepsPerEpisode; step++) {
        // Perceive using agent's perception adapter
        await agent.perception.perceive({ stateId, reward: 0 });

        // Run NAR inference
        await agent.nar.run(agent.maxDerivationsPerStep);

        // Get Q-values for ALL actions at this state BEFORE acting
        const features: number[] = [];
        for (const actionName of actionNames) {
          const actionTerm = TermBuilder.atom(`${toolPrefix}${actionName}`);
          const value = agent.qStore.getValue(stateTerm, actionTerm);
          const qValue = value ? decodeQExpectation(value) : 0;
          features.push(qValue);
        }

        // Select action using selector
        const actionIdx: number = agent.selector.selectAction(stateId, agent.nar, agent.qStore, agent.actionAdapter);
        const actionTerm = TermBuilder.atom(`${toolPrefix}${actionNames[actionIdx]}`);

        // Execute action
        const { reward, terminal } = game.step(actionIdx);

        // Get predicted probability from Q-value of chosen action
        const chosenQValue = features[actionIdx] ?? 0;
        // Convert Q-value to probability using sigmoid
        const predicted = 1 / (1 + Math.exp(-chosenQValue * 2)); // Scale for better spread
        
        // Observed: reward > 0
        const observed = reward > 0 ? 1 : 0;
        labels.push(observed);

        rows.push({
          headId: 'reward-v1',
          predicted,
          observed,
          domain: 'in-domain',
        });

        // Update Q-values
        const nextStateTerm = TermBuilder.atom('bandit_state');
        await agent.qStore.updateValueQLearning(stateTerm, actionTerm, reward, 0.1, 0.9);

        stateTerm = nextStateTerm;

        if (terminal) break;
      }
    }

    // NAR doesn't have a shutdown method
  // await nar.shutdown?.();
  }

  return { rows, labels };
}

async function main() {
  console.log('Collecting holdout data for frozen eval set...');
  const { rows, labels } = await collectHoldoutData(numSeeds, episodesPerSeed, stepsPerEpisode);
  
  console.log(`Collected ${rows.length} rows`);
  
  // Compute prior probability of reward > 0
  const prior = labels.reduce((a, b) => a + b, 0) / labels.length;
  console.log(`Prior P(reward>0): ${prior.toFixed(4)}`);
  
  // Create baseline predictions (always predict prior)
  const baselineRows: FrozenEvalRow[] = rows.map(r => ({
    headId: r.headId,
    predicted: prior,
    observed: r.observed,
    domain: r.domain,
  }));
  
  // Compute metrics for baseline and candidate
  const baselineMetrics = evalMetrics(baselineRows);
  const candidateMetrics = evalMetrics(rows);
  
  console.log(`\nBaseline (prior) metrics:`);
  console.log(`  Brier: ${baselineMetrics.brier.toFixed(6)}`);
  console.log(`  ECE: ${baselineMetrics.ece.toFixed(6)}`);
  console.log(`  Count: ${baselineMetrics.count}`);
  
  console.log(`\nCandidate metrics:`);
  console.log(`  Brier: ${candidateMetrics.brier.toFixed(6)}`);
  console.log(`  ECE: ${candidateMetrics.ece.toFixed(6)}`);
  console.log(`  Count: ${candidateMetrics.count}`);
  
  console.log(`\nDifference (candidate - baseline): ${(candidateMetrics.brier - baselineMetrics.brier).toFixed(6)}`);
  console.log(`Tolerance: 0.02`);
  console.log(`Pass: ${candidateMetrics.brier <= baselineMetrics.brier + 0.02 ? 'YES' : 'NO'}`);
  
  // Write frozen eval set with candidate predictions
  const canonical = rows
    .map((r) => `${r.headId}|${r.predicted.toFixed(6)}|${r.observed.toFixed(6)}`)
    .sort()
    .join('\n');
  const digest = sha256Prefixed(canonical);
  
  const frozenSet = {
    version: 'eval-set-v1',
    createdAt: Date.now(),
    sourceDigest: sha256Prefixed('reward-holdout-data-v1'),
    digest,
    rows,
  };
  
  await fs.mkdir(join(outputPath, '..'), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(frozenSet, null, 2));
  
  console.log(`\nFrozen eval set written to: ${outputPath}`);
  console.log(`Rows: ${rows.length}`);
  console.log(`Digest: ${digest}`);
  
  // Write baseline metrics for promotion gate
  await fs.writeFile(baselineOutputPath, JSON.stringify(baselineMetrics, null, 2));
  console.log(`Baseline metrics written to: ${baselineOutputPath}`);
}

main().catch(console.error);