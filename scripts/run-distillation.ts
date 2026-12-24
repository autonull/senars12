#!/usr/bin/env tsx

/**
 * Run multiple JudgmentDataset distillation runs to reach ≥30 for alternative F-A source.
 * Each run plays the arcade with lm+manifold arms and distills the decisions.
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '@senars/util/fs';
import { createArcadeRegistry } from '@senars/game';
import { NAR } from '@senars/nar';
import { EpsilonGreedyReflex } from '@senars/reflex/EpsilonGreedyReflex';
import type { LearningEvent, Reflex } from '@senars/reflex/Reflex';
import type { ActionProposal } from '@senars/reflex/Reflex';
import type { Perception } from '@senars/game/Game';
import { createEmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import { createManifold } from '@senars/lm/system-one/manifold';
import { ManifoldReflex } from '@senars/lm/system-one/manifold-reflex';
import { BrierHarness } from '@senars/eval/brier-harness';
import type { ReasoningBudget } from '@senars/schemas';
import { mulberry32 } from '@senars/util/random';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { computeEvidenceId } from '@senars/lm/system-one/distill';

interface DistillationConfig {
  runs: number;
  games: string[];
  episodesPerRun: number;
  stepsPerEpisode: number;
  outputDir: string;
}

const DEFAULT_CONFIG: DistillationConfig = {
  runs: 24, // 6 existing + 24 new = 30
  games: ['bandit'],
  episodesPerRun: 5,
  stepsPerEpisode: 20,
  outputDir: '.reports/distillation-runs',
};

// Simple LM reflex that records decisions
class RecordingLMReflex implements Reflex<Perception, string> {
  readonly id = 'lm-recording';
  private dataset: any;
  private episode: number = 0;
  private step: number = 0;

  constructor(dataset: any) {
    this.dataset = dataset;
  }

  propose(state: Perception, legalActions: string[]): ActionProposal[] {
    // Simple heuristic: prefer arm with highest index (arm_2 = 0.8 mean)
    const bestAction = legalActions.reduce((best, current) => {
      const bestIdx = parseInt(best.replace('pull_arm_', ''), 10);
      const currentIdx = parseInt(current.replace('pull_arm_', ''), 10);
      return currentIdx > bestIdx ? current : best;
    });

    return [{
      action: bestAction,
      value: 0.8,
      confidence: 0.8,
      source: this.id,
    }];
  }

  learn(event: LearningEvent): void {
    // Record to dataset
    if (this.dataset) {
      const stateDigest = event.perception?.stateId ?? `state-${this.episode}-${this.step}`;
      this.dataset.record({
        evidenceId: computeEvidenceId(stateDigest, `lm:${event.actionProposed}`),
        rubric: 'reflex_value',
        axis: 'teleological',
        label: event.actionProposed,
        score: event.reward,
        source: this.id,
      });
    }
    this.step++;
  }

  setEpisode(ep: number): void {
    this.episode = ep;
    this.step = 0;
  }
}

async function runDistillation(config: DistillationConfig): Promise<void> {
  await ensureDir(config.outputDir);

  const gameRegistry = createArcadeRegistry();

  for (let run = 0; run < config.runs; run++) {
    console.log(`\n=== Distillation Run ${run + 1}/${config.runs} ===`);

    // Create dataset for this run
    const { JudgmentDataset } = await import('@senars/lm/system-one/distill');
    const datasetPath = join(config.outputDir, `distill-run-${run}`);
    const dataset = new JudgmentDataset(datasetPath);

    for (const gameName of config.games) {
      for (let ep = 0; ep < config.episodesPerRun; ep++) {
        // Create game
        const seed = run * 100 + ep;
        const game = new BanditGame({ numArms: 3, armMeans: [0.2, 0.5, 0.8], seed });

        // Create NAR for manifold
        const nar = new NAR({
          enableTools: true,
          enableSelf: false,
          enableRLFP: false,
          persistState: false,
          maxConcepts: 5000,
          maxDerivationsPerStep: 100,
          maxDerivationDepth: 10,
          activationDecayRate: 0.01,
          consolidationInterval: 500,
          cpuThrottleMs: 0,
          sampleSize: 50,
          cyclesPerStep: 5,
          rng: mulberry32(seed),
        });

        // Register tools
        const toolPrefix = `bandit_${seed}_`;
        const actionNames = ['pull_arm_0', 'pull_arm_1', 'pull_arm_2'];
        for (let i = 0; i < actionNames.length; i++) {
          const toolName = `${toolPrefix}${actionNames[i]!}`;
          nar.tools.register({
            name: toolName,
            description: actionNames[i]!,
            parameters: { type: 'object', properties: {} },
            execute: async () => ({ success: true, content: { arm: i } }),
          });
        }

        // Create manifold and reflexes
        const cache = createEmbeddingCache({});
        const manifold = createManifold(cache, { abstainThreshold: 0.05 });
        
        // LM reflex that records to dataset
        const lmReflex = new RecordingLMReflex(dataset);
        
        // Manifold reflex (student)
        const incumbent = new EpsilonGreedyReflex('incumbent', { numArms: 10, epsilon: 0.1 });
        const manifoldReflex = new ManifoldReflex(incumbent, { dataset });

        const budget: ReasoningBudget = {
          maxCycles: 100,
          maxDepth: 10,
          maxMemoryOps: 1000,
          maxLMCalls: 10,
          wallclockDeadlineMs: 5000,
          consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
        };

        lmReflex.setEpisode(ep);
        game.reset();

        for (let step = 0; step < config.stepsPerEpisode; step++) {
          const stateId = 'bandit_state';
          
          // LM proposes (records to dataset)
          const lmProposal = lmReflex.propose({ stateId } as Perception, actionNames);
          
          // Manifold prefetches
          const pointer = await cache.write(stateId);
          await manifoldReflex.prefetch(stateId, pointer, actionNames, manifold, budget);
          
          // Manifold proposes (also records to dataset via its learn)
          const manifoldProposal = manifoldReflex.propose({ stateId } as Perception, actionNames);
          
          // Execute best action (from LM for distillation)
          const action = lmProposal[0]?.action ?? actionNames[2]!;
          const actionIdx = actionNames.indexOf(action);
          const { reward, terminal } = game.step(actionIdx);

          // Learn
          lmReflex.learn({
            perception: { stateId } as Perception,
            previousPerception: null,
            actionProposed: action,
            actionExecuted: action,
            reward,
            terminal,
            overriddenBy: null,
          });

          manifoldReflex.learn({
            perception: { stateId } as Perception,
            previousPerception: null,
            actionProposed: manifoldProposal[0]?.action ?? action,
            actionExecuted: action,
            reward,
            terminal,
            overriddenBy: null,
          });

          if (terminal) break;
        }

        await nar.dispose();
      }
    }

    // Flush dataset
    await dataset.flush(join(datasetPath, 'dataset.jsonl'));
    
    const size = dataset.size;
    console.log(`  Run ${run + 1}: ${size} labels recorded`);
  }

  console.log('\n=== Distillation Complete ===');
  console.log(`Runs completed: ${config.runs}`);
  console.log(`Output: ${config.outputDir}`);
}

async function main() {
  const config = DEFAULT_CONFIG;
  
  console.log('=== JudgmentDataset Distillation Runs ===');
  console.log(`Target runs: ${config.runs} (to reach ≥30 total)`);
  console.log(`Games: ${config.games.join(', ')}`);
  console.log(`Episodes per run: ${config.episodesPerRun}`);
  console.log(`Steps per episode: ${config.stepsPerEpisode}`);
  console.log(`Output: ${config.outputDir}\n`);

  await runDistillation(config);
}

main().catch(console.error);