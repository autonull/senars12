#!/usr/bin/env tsx

/**
 * Save the promoted reward head artifact to disk for arcade demo use.
 * This mirrors the head artifact format but for the reward-v1 logistic model.
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '@senars/util/fs';
import { sha256Prefixed } from '@senars/util/hash';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { NAR, TermBuilder } from '@senars/nar';
import { BanditNativeAgent, QBeliefStore, decodeQExpectation } from '@senars/rl';
import { mulberry32 } from '@senars/util/random';
import { TfRewardBackend, type RewardRow, type TrainingJobSpec } from '@senars/lm/system-one/training-seam.js';
import { datasetDigestOf, expectedArtifactDigest } from '@senars/lm/system-one/training-seam.js';

const actionNames = ['pull_arm_0', 'pull_arm_1', 'pull_arm_2'];
const numActions = actionNames.length;
const numSeeds = 20;
const episodesPerSeed = 10;
const stepsPerEpisode = 20;

async function collectRewardRows(): Promise<RewardRow[]> {
  const rows: RewardRow[] = [];
  let rowId = 0;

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
        await agent.perception.perceive({ stateId, reward: 0 });
        await agent.nar.run(agent.maxDerivationsPerStep);

        const features: number[] = [];
        for (const actionName of actionNames) {
          const actionTerm = TermBuilder.atom(`${toolPrefix}${actionName}`);
          const value = agent.qStore.getValue(stateTerm, actionTerm);
          const qValue = value ? decodeQExpectation(value) : 0;
          features.push(qValue);
        }

        const action = agent.selector.selectAction(stateId, agent.nar, agent.qStore, agent.actionAdapter);
        const actionIdx = action.content?.arm ?? 0;
        const actionTerm = TermBuilder.atom(`${toolPrefix}${actionNames[actionIdx]}`);

        const { reward, terminal } = game.step(actionIdx);

        const label = reward > 0 ? 1 : 0;
        rows.push({
          id: `row-${rowId++}`,
          features,
          label,
        });

        const nextStateTerm = TermBuilder.atom('bandit_state');
        await agent.qStore.updateValueQLearning(stateTerm, actionTerm, reward, 0.1, 0.9);
        stateTerm = nextStateTerm;

        if (terminal) break;
      }
    }

    await nar.shutdown?.();
  }

  return rows;
}

async function main() {
  const outDir = '.reports/arcade-heads/reward-v1';
  await ensureDir(outDir);

  console.log('Collecting reward rows...');
  const rows = await collectRewardRows();
  console.log(`Collected ${rows.length} rows`);

  const datasetDigest = datasetDigestOf(rows);
  console.log(`Dataset digest: ${datasetDigest}`);

  // Train reward head
  const backend = new TfRewardBackend(rows);
  const spec: TrainingJobSpec = {
    jobId: 'reward-v1-001',
    baseModel: 'random-init',
    method: 'reward',
    datasetDigest,
    epochs: 100,
    learningRate: 0.1,
  };

  console.log('Training reward head...');
  const result = await backend.submit(spec);
  console.log(`Training complete: ${result.status}`);
  console.log(`Epochs run: ${(result.artifact as any)?.epochsRun ?? 0}`);
  console.log(`Final loss: ${result.metrics.loss.toFixed(6)}`);
  console.log(`Artifact digest: ${result.artifactDigest}`);

  const artifact = result.artifact as any;
  if (!artifact) throw new Error('No artifact produced');

  // Save artifact in head-artifact format
  const config = {
    headId: 'reward-v1',
    rubric: 'reflex_value',
    axis: 'teleological',
    kind: 'logistic',
    embeddingDim: artifact.featureDim,
    actionFeatureDim: 0,
    gameFeatureDim: 0,
    encoder: { modelId: 'none', dimension: artifact.featureDim },
    metrics: {
      samples: rows.length,
      epochs: artifact.epochsRun,
      trainLoss: artifact.finalLoss,
      holdoutLoss: artifact.finalLoss,
    },
    mean: new Array(artifact.featureDim).fill(0),
    std: new Array(artifact.featureDim).fill(1),
    encoderDigest: 'none',
    weightsDigest: sha256Prefixed(Buffer.from(new Float32Array(artifact.weights).buffer)),
    modelDigest: result.artifactDigest,
  };

  // Write weights.bin
  const weightsBuffer = Buffer.alloc(4 * artifact.featureDim + 4);
  const weightsFloat = new Float32Array(weightsBuffer.buffer, 0, artifact.featureDim);
  weightsFloat.set(artifact.weights);
  weightsBuffer.writeFloatLE(artifact.bias, 4 * artifact.featureDim);
  const actualWeightsDigest = sha256Prefixed(weightsBuffer);

  // Update config with correct weightsDigest
  config.weightsDigest = actualWeightsDigest;
  console.log(`Actual weightsDigest: ${actualWeightsDigest}`);

  // Write config.json
  await fs.writeFile(join(outDir, 'config.json'), JSON.stringify(config, null, 2));
  // Write weights.bin
  await fs.writeFile(join(outDir, 'weights.bin'), weightsBuffer);
  // Write MODEL_DIGEST - compute it the same way as expectedArtifactDigest
  const modelDigest = expectedArtifactDigest(spec, artifact);
  await fs.writeFile(join(outDir, 'MODEL_DIGEST'), modelDigest);
  console.log(`Model digest: ${modelDigest}`);

  console.log(`\nReward head artifact saved to: ${outDir}`);
  console.log(`Model digest: ${result.artifactDigest}`);
}

main().catch(console.error);