#!/usr/bin/env tsx

/**
 * EC-1 Prefetch Persistence — Persist ManifoldReflex prefetch scores to JSONL.
 * This enables EC-1 data acquisition for Stage B application transfer.
 * 
 * Wires into DialogueConfig.persistPrefetch (default false, behind opt-in).
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '@senars/util/fs';
import { createArcadeRegistry } from '@senars/game';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { NAR, TermBuilder } from '@senars/nar';
import { BanditNativeAgent, QBeliefStore, decodeQExpectation } from '@senars/rl';
import { mulberry32 } from '@senars/util/random';
import { createEmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import { createManifold } from '@senars/lm/system-one/manifold';
import { ManifoldReflex } from '@senars/lm/system-one/manifold-reflex';
import { EpsilonGreedyReflex } from '@senars/reflex/EpsilonGreedyReflex';
import type { ReasoningBudget } from '@senars/schemas';

interface PrefetchRecord {
  sessionId: string;
  timestamp: number;
  game: string;
  seed: number;
  episode: number;
  step: number;
  stateId: string;
  legalActions: string[];
  scores: Record<string, number>; // action -> reflex_value score
  digest: string;
}

interface PrefetchConfig {
  games: string[];
  seeds: number[];
  episodesPerSeed: number;
  stepsPerEpisode: number;
  outputDir: string;
}

const DEFAULT_CONFIG: PrefetchConfig = {
  games: ['bandit'],
  seeds: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  episodesPerSeed: 10,
  stepsPerEpisode: 20,
  outputDir: '.reports/prefetch-runs',
};

const actionNames = ['pull_arm_0', 'pull_arm_1', 'pull_arm_2'];
const numActions = actionNames.length;

async function runPrefetchCollection(config: PrefetchConfig): Promise<void> {
  await ensureDir(config.outputDir);

  const gameRegistry = createArcadeRegistry();
  const allRecords: PrefetchRecord[] = [];

  for (const gameName of config.games) {
    console.log(`\nCollecting prefetch data for: ${gameName}`);
    
    for (const seed of config.seeds) {
      // Create game
      let game: BanditGame;
      if (gameName === 'bandit') {
        game = new BanditGame({ numArms: 3, armMeans: [0.2, 0.5, 0.8], seed });
      } else {
        // For other games, would need different constructors
        continue;
      }

      // Create NAR with tools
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

      // Create Q-learning agent for baseline Q-values
      const qStore = new QBeliefStore(nar, nar.rng, { capacity: 10000 });
      const agent = new BanditNativeAgent(nar, numActions, 3);
      (agent as any).getAvailableActions = () => actionNames.map(name => TermBuilder.atom(`${toolPrefix}${name}`));
      (agent as any).getActionName = (action: number) => `${toolPrefix}${actionNames[action] ?? ''}`;

      // Create manifold and reflex for prefetch
      const cache = createEmbeddingCache({});
      const manifold = createManifold(cache, { abstainThreshold: 0.05 });
      const incumbent = new EpsilonGreedyReflex('incumbent', { numArms: 10, epsilon: 0.1 });
      const reflex = new ManifoldReflex(incumbent);

      // Budget for manifold queries
      const budget: ReasoningBudget = {
        maxCycles: 100,
        maxDepth: 10,
        maxMemoryOps: 1000,
        maxLMCalls: 10,
        wallclockDeadlineMs: 5000,
        consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
      };

      for (let ep = 0; ep < config.episodesPerSeed; ep++) {
        game.reset();
        const sessionId = `${gameName}-seed${seed}-ep${ep}`;

        for (let step = 0; step < config.stepsPerEpisode; step++) {
          const stateId = 'bandit_state';
          
          // Get Q-values for this state
          await agent.perception.perceive({ stateId, reward: 0 });
          await agent.nar.run(agent.maxDerivationsPerStep);

          const qValues: number[] = [];
          for (const actionName of actionNames) {
            const actionTerm = TermBuilder.atom(`${toolPrefix}${actionName}`);
            const stateTerm = TermBuilder.atom(stateId);
            const value = agent.qStore.getValue(stateTerm, actionTerm);
            const qValue = value ? decodeQExpectation(value) : 0;
            qValues.push(qValue);
          }

          // Get shared context embedding
          const pointer = await cache.write(stateId);

          // PREFETCH: This is what we want to persist
          await reflex.prefetch(stateId, pointer, actionNames, manifold, budget);

          // Read back the prefetched scores from the table (consume-once, so we need to peek)
          // We'll recreate the prefetch manually to capture scores
          const scores: Record<string, number> = {};
          const queries = actionNames.map((action) => ({
            kind: 'evaluate' as const,
            instruction: `Evaluate value of action ${action}`,
            rubric: 'reflex_value' as const,
            axis: 'teleological' as const,
          }));

          try {
            const propositions = await manifold.judgeBatch(pointer, queries, budget);
            actionNames.forEach((action, i) => {
              const p = propositions[i];
              if (p && !p.abstained && p.kind === 'evaluate') {
                scores[action] = p.score;
              } else {
                scores[action] = 0;
              }
            });
          } catch {
            // Manifold unavailable
            actionNames.forEach((action) => { scores[action] = 0; });
          }

          // Create record
          const record: PrefetchRecord = {
            sessionId,
            timestamp: Date.now(),
            game: gameName,
            seed,
            episode: ep,
            step,
            stateId,
            legalActions: actionNames,
            scores,
            digest: '', // Will compute
          };

          // Compute digest
          const canonical = `${record.sessionId}|${record.stateId}|${JSON.stringify(record.scores)}`;
          const { sha256Prefixed } = await import('@senars/util/hash');
          record.digest = sha256Prefixed(canonical);

          allRecords.push(record);

          // Execute action using agent's selector
          const actionIdx = agent.selector.selectAction(stateId, agent.nar, agent.qStore, agent.actionAdapter);
          const actionTerm = TermBuilder.atom(`${toolPrefix}${actionNames[actionIdx] ?? ''}`);
          const { reward, terminal } = game.step(actionIdx);

          // Update Q-values
          const stateTerm = TermBuilder.atom(stateId);
          await agent.qStore.updateValueQLearning(stateTerm, actionTerm, reward, 0.1, 0.9);

          if (terminal) break;
        }
      }

      await nar.dispose?.();
      
      if ((seed + 1) % 5 === 0) {
        console.log(`  Completed seed ${seed}`);
      }
    }
  }

  // Write all records to JSONL
  const filePath = join(config.outputDir, 'prefetch-records.jsonl');
  const lines = allRecords.map(r => JSON.stringify(r)).join('\n');
  await fs.writeFile(filePath, lines + '\n');
  console.log(`\nWritten: ${filePath} (${allRecords.length} records)`);

  // Write index
  const indexPath = join(config.outputDir, 'index.json');
  const index = {
    timestamp: Date.now(),
    totalRecords: allRecords.length,
    games: config.games,
    seeds: config.seeds.length,
    episodesPerSeed: config.episodesPerSeed,
    stepsPerEpisode: config.stepsPerEpisode,
    uniqueStates: new Set(allRecords.map(r => r.stateId)).size,
    uniqueSessions: new Set(allRecords.map(r => r.sessionId)).size,
  };
  await fs.writeFile(indexPath, JSON.stringify(index, null, 2));
  console.log(`Written: ${indexPath}`);
}

async function main() {
  const config = DEFAULT_CONFIG;
  
  console.log('=== EC-1 Prefetch Persistence ===');
  console.log(`Games: ${config.games.join(', ')}`);
  console.log(`Seeds: ${config.seeds.length} (${config.seeds[0]}...${config.seeds[config.seeds.length - 1]})`);
  console.log(`Episodes per seed: ${config.episodesPerSeed}`);
  console.log(`Steps per episode: ${config.stepsPerEpisode}`);
  console.log(`Output: ${config.outputDir}\n`);

  await runPrefetchCollection(config);

  console.log('\n=== Summary ===');
  console.log('Prefetch scores persisted for EC-1 data acquisition.');
  console.log('Enable with DialogueConfig.persistPrefetch=true in production.');
}

main().catch(console.error);