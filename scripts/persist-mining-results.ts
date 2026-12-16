#!/usr/bin/env tsx

/**
 * Persist MiningResult from MiningLane/ArenaLanes to JSONL for EC-2 data acquisition.
 * This enables Stage B application transfer with self-improvement/test-repair data.
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '@senars/util/fs';
import { createMiningLane, runMiningCycle, DEFAULT_MINING_LANE_CONFIG } from '@senars/worlds/mining-lane';
import type { MiningContext, MiningEvent, InductionResult } from '@senars/mining/schema-mining';
import type { Episode } from '@senars/types/episodic-memory';
import type { Task } from '@senars/types/task';
import { NAR } from '@senars/nar';

interface MiningResult {
  /** Mining session ID. */
  sessionId: string;
  /** Timestamp of mining run. */
  timestamp: number;
  /** Induced schemas. */
  schemas: InductionResult[];
  /** Mining events. */
  events: MiningEvent[];
  /** Surprise count. */
  surpriseCount: number;
  /** Mining stats. */
  stats: {
    chainsPending: number;
    schemasInduced: number;
    eventsLogged: number;
    lastMiningTime: number;
  };
  /** Repository/task identifier. */
  repoId: string;
}

interface MiningConfig {
  repos: string[];
  seeds: number[];
  episodesPerRepo: number;
  maxStepsPerEpisode: number;
  outputDir: string;
}

const DEFAULT_CONFIG: MiningConfig = {
  repos: ['repo-1', 'repo-2', 'repo-3', 'repo-4', 'repo-5', 'repo-6', 'repo-7', 'repo-8', 'repo-9', 'repo-10',
          'repo-11', 'repo-12', 'repo-13', 'repo-14', 'repo-15', 'repo-16', 'repo-17', 'repo-18', 'repo-19', 'repo-20',
          'repo-21', 'repo-22', 'repo-23', 'repo-24', 'repo-25', 'repo-26', 'repo-27', 'repo-28', 'repo-29', 'repo-30'],
  seeds: [42, 123, 456, 789, 999],
  episodesPerRepo: 3,
  maxStepsPerEpisode: 50,
  outputDir: '.reports/mining-runs',
};

async function createMockMiningContext(repoId: string, seed: number): Promise<MiningContext> {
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
    rng: () => Math.random(),
  });

  // Register some mock tools for the repo
  for (let i = 0; i < 5; i++) {
    const toolName = `${repoId}_tool_${i}`;
    nar.tools.register({
      name: toolName,
      description: `Tool ${i} for ${repoId}`,
      parameters: { type: 'object', properties: {} },
      execute: async () => ({ success: true, content: { result: `output_${i}` } }),
    });
  }

  const episodes: Episode[] = [];
  const derivationChains: Task[][] = [];

  // Generate mock episodes and derivation chains - more diverse for better mining
  const termPool = [
    'analyze_code', 'run_test', 'fix_bug', 'refactor', 'add_feature',
    'update_docs', 'review_pr', 'deploy', 'monitor', 'rollback',
    'create_issue', 'assign_task', 'estimate_effort', 'plan_sprint', 'retrospective'
  ];

  for (let ep = 0; ep < 20; ep++) {
    const episode: Episode = {
      id: `ep-${repoId}-${ep}`,
      sessionId: `session-${repoId}`,
      correlationId: `corr-${repoId}-${ep}`,
      timestamp: Date.now() + ep * 1000,
      type: 'input',
      content: `Task ${ep} for ${repoId}`,
      metadata: { repoId, seed },
    };
    episodes.push(episode);

    // Mock derivation chain - varied lengths and terms
    const chainLength = 3 + Math.floor(Math.random() * 5); // 3-7 steps
    const chain: Task[] = [];
    for (let step = 0; step < chainLength; step++) {
      const term = termPool[Math.floor(Math.random() * termPool.length)];
      chain.push({
        id: `task-${repoId}-${ep}-${step}`,
        term: { type: 'atom', value: term, toString: () => term } as any,
        truth: { f: 0.6 + Math.random() * 0.4, c: 0.5 + Math.random() * 0.5 },
        timestamp: Date.now() + step * 100,
      } as Task);
    }
    derivationChains.push(chain);
  }

  // Add some reward episodes for domain learning
  for (let i = 0; i < 5; i++) {
    episodes.push({
      id: `reward-${repoId}-${i}`,
      sessionId: `session-${repoId}`,
      correlationId: `corr-reward-${repoId}-${i}`,
      timestamp: Date.now() + 10000 + i * 100,
      type: 'reaction',
      content: 'reward',
      metadata: { 
        type: 'reward', 
        repoId, 
        seed,
        domain: ['coding', 'testing', 'deployment', 'planning', 'review'][i % 5],
        reward: 0.5 + Math.random() * 0.5,
        key: `task-${i}`,
      },
    });
  }

  return {
    getLog: () => episodes,
    getDerivationChains: () => derivationChains,
    getLMClient: () => null,
    getMemory: () => ({
      read: async () => null,
      write: async () => {},
    }),
  };
}

async function runMiningForRepo(repoId: string, config: MiningConfig): Promise<MiningResult[]> {
  const results: MiningResult[] = [];

  for (const seed of config.seeds) {
    for (let ep = 0; ep < config.episodesPerRepo; ep++) {
      const sessionId = `${repoId}-seed${seed}-ep${ep}`;
      
      console.log(`  Mining: ${sessionId}`);

      const context = await createMockMiningContext(repoId, seed);
      const { miner } = createMiningLane(context, { 
        ...DEFAULT_MINING_LANE_CONFIG,
        config: {
          ...DEFAULT_MINING_LANE_CONFIG.config,
          inductionIntervalMs: 1000,
          minDerivationSteps: 2,
          minConfidenceForInduction: 0.5,
        }
      });

      // Admit derivation chains from context to the inducer's bag
      const chains = context.getDerivationChains();
      for (const chain of chains) {
        miner.admitDerivationChain(chain);
      }

      // Force induction to generate schemas (bypasses pressure gate)
      const cycleResult = await miner.induceNow({});
      
      // Also run a cycle for events
      const fullCycleResult = await runMiningCycle(miner);
      
      // Get stats
      const stats = miner.getStats();

      const result: MiningResult = {
        sessionId,
        timestamp: Date.now(),
        schemas: cycleResult,
        events: fullCycleResult.events,
        surpriseCount: fullCycleResult.surpriseCount,
        stats,
        repoId,
      };

      results.push(result);
    }
  }

  return results;
}

async function writeMiningResults(results: MiningResult[], outputDir: string): Promise<void> {
  await ensureDir(outputDir);

  // Group by repo
  const byRepo = new Map<string, MiningResult[]>();
  for (const result of results) {
    const list = byRepo.get(result.repoId) ?? [];
    list.push(result);
    byRepo.set(result.repoId, list);
  }

  // Write one file per repo
  for (const [repoId, repoResults] of byRepo) {
    const fileName = `${repoId}.jsonl`;
    const filePath = join(outputDir, fileName);
    
    const lines = repoResults.map(r => JSON.stringify(r)).join('\n');
    await fs.writeFile(filePath, lines + '\n');
    
    console.log(`  Written: ${filePath} (${repoResults.length} sessions)`);
  }

  // Also write a combined index
  const indexPath = join(outputDir, 'index.json');
  const index = {
    timestamp: Date.now(),
    totalSessions: results.length,
    repos: Array.from(byRepo.keys()),
    sessionsPerRepo: Object.fromEntries(
      Array.from(byRepo.entries()).map(([k, v]) => [k, v.length])
    ),
    totalSchemas: results.reduce((sum, r) => sum + r.schemas.length, 0),
    totalEvents: results.reduce((sum, r) => sum + r.events.length, 0),
  };
  await fs.writeFile(indexPath, JSON.stringify(index, null, 2));
  console.log(`  Written: ${indexPath}`);
}

async function main() {
  const config = DEFAULT_CONFIG;
  
  console.log('=== Mining Results Persistence (EC-2 Data Acquisition) ===');
  console.log(`Repos: ${config.repos.length}`);
  console.log(`Seeds per repo: ${config.seeds.length}`);
  console.log(`Episodes per repo: ${config.episodesPerRepo}`);
  console.log(`Output: ${config.outputDir}\n`);

  await ensureDir(config.outputDir);

  const allResults: MiningResult[] = [];

  for (const repoId of config.repos) {
    console.log(`\nProcessing repo: ${repoId}`);
    const results = await runMiningForRepo(repoId, config);
    allResults.push(...results);
  }

  console.log('\n=== Writing Results ===');
  await writeMiningResults(allResults, config.outputDir);

  console.log('\n=== Summary ===');
  console.log(`Total sessions: ${allResults.length}`);
  console.log(`Total schemas induced: ${allResults.reduce((sum, r) => sum + r.schemas.length, 0)}`);
  console.log(`Total events: ${allResults.reduce((sum, r) => sum + r.events.length, 0)}`);
  console.log(`Total surprises: ${allResults.reduce((sum, r) => sum + r.surpriseCount, 0)}`);
  console.log(`Output directory: ${config.outputDir}`);
  console.log('\nReady for EC-2 Stage B application transfer.');
}

main().catch(console.error);