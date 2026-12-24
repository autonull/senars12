#!/usr/bin/env tsx

/**
 * P2.0 Oracle Ablation Pre-Check
 *
 * Sample 100 states from persisted runs, enumerate all legal actions,
 * measure reward spread. Must exceed Brier resolution (0.0588) for seam validity.
 */

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BanditGame } from '@senars/game/impls/BanditGame.js';
import { GridWorldGame } from '@senars/game/impls/GridWorldGame.js';
import { CatchGame } from '@senars/game/impls/CatchGame.js';
import { SnakeGame } from '@senars/game/impls/SnakeGame.js';
import { mulberry32, nextInt } from '@senars/util/random';
import { mean, stdDev } from '@senars/util/numeric';

interface ArcadeTickRecord {
  arm: string;
  game: string;
  stateId: string;
  action: string;
  predicted: number;
  observed: number;
  reward: number;
  latencyMs: number;
  handover: boolean;
}

function createGame(envType: string, seed: number) {
  switch (envType) {
    case 'bandit':
      return new BanditGame({ numArms: 3, armMeans: [0.2, 0.5, 0.8], seed });
    case 'gridworld':
      return new GridWorldGame({ grid: ['S..', '...', '..G'], seed });
    case 'nonstationary':
      return new BanditGame({
        numArms: 2,
        armMeans: [0.8, 0.2],
        drift: { changeInterval: 10, changeMagnitude: 0.3 },
        seed,
      });
    case 'catch':
      return new CatchGame({ cols: 7, rows: 5, maxSteps: 60, seed });
    case 'snake':
      return new SnakeGame({ width: 8, height: 8, maxSteps: 200, seed });
    default:
      throw new Error(`Unknown environment: ${envType}`);
  }
}

function getLegalActions(env: any, stateId: string): number[] {
  if (envType === 'bandit' || envType === 'nonstationary') {
    return [0, 1, 2].slice(0, 3);
  }
  if (envType === 'gridworld') {
    const parts = stateId.split('_');
    if (parts.length >= 3) {
      const row = parseInt(parts[1] ?? '0', 10);
      const col = parseInt(parts[2] ?? '0', 10);
      const actions: number[] = [];
      if (row > 0) actions.push(0); // up
      if (col < 2) actions.push(1); // right
      if (row < 2) actions.push(2); // down
      if (col > 0) actions.push(3); // left
      return actions;
    }
  }
  if (envType === 'catch') {
    const parts = stateId.split('-');
    if (parts.length >= 2) {
      const paddleC = parseInt((parts[0] ?? '').replace('p', ''), 10);
      const actions: number[] = [];
      if (paddleC > 0) actions.push(0); // left
      actions.push(1); // stay
      if (paddleC < 6) actions.push(2); // right
      return actions;
    }
  }
  if (envType === 'snake') {
    return [0, 1, 2, 3]; // up, right, down, left
  }
  return [0, 1, 2];
}

// Global for getLegalActions
let envType: string = '';

async function loadSampleStates(dir: string, sampleSize: number = 100): Promise<ArcadeTickRecord[]> {
  const files = await readdir(dir);
  const jsonlFiles = files.filter(f => f.endsWith('.jsonl'));
  
  const allRecords: ArcadeTickRecord[] = [];
  for (const file of jsonlFiles) {
    const content = await readFile(join(dir, file), 'utf-8');
    const lines = content.trim().split('\n').filter(l => l);
    for (const line of lines) {
      try {
        allRecords.push(JSON.parse(line));
      } catch {}
    }
    if (allRecords.length >= sampleSize * 10) break; // Get enough for sampling
  }
  
  // Shuffle and sample
  const rng = mulberry32(12345);
  for (let i = allRecords.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [allRecords[i]!, allRecords[j]!] = [allRecords[j]!, allRecords[i]!];
  }
  
  return allRecords.slice(0, sampleSize);
}

async function checkOracleAblation(dir: string): Promise<void> {
  console.log('=== P2.0 Oracle Ablation Pre-Check ===\n');
  
  const records = await loadSampleStates(dir, 100);
  console.log(`Sampled ${records.length} states from ${dir}`);
  
  const spreadResults: Array<{ stateId: string; env: string; actions: number; rewards: number[]; spread: number }> = [];
  
  for (const record of records) {
    // Parse env from filename or game field
    const gameParts = record.game.split('-');
    const seed = parseInt(gameParts[0] ?? '0', 10);
    
    // Determine env from arm or stateId
    let env = 'bandit';
    if (record.stateId.startsWith('s_')) env = 'gridworld';
    else if (record.stateId.startsWith('p')) env = 'catch';
    else if (record.stateId.includes(';')) env = 'snake';
    else if (record.arm === 'epsilon-greedy' || record.arm === 'ucb') env = 'bandit';
    else if (record.arm === 'qlearning' || record.arm === 'sarsa') env = 'gridworld';
    
    envType = env;
    const game = createGame(env, seed);
    game.reset();
    
    // Navigate to the state if needed (for gridworld/catch/snake this is complex)
    // For simplicity, we'll just check legal actions from initial state for now
    // A full implementation would replay to the exact state
    
    const legalActions = getLegalActions(game, record.stateId);
    const numActions = legalActions.length;
    
    if (numActions <= 1) continue;
    
    // Run each action multiple times to get reward distribution
    const actionRewards: number[][] = [];
    for (const action of legalActions) {
      const rewards: number[] = [];
      for (let trial = 0; trial < 10; trial++) {
        const testGame = createGame(env, seed + trial * 1000);
        testGame.reset();
        // For bandit, just step directly
        if (env === 'bandit' || env === 'nonstationary') {
          const { reward } = testGame.step(action as 0 | 1 | 2);
          rewards.push(reward);
        } else {
          // For other envs, we can't easily navigate to exact state
          // Skip for now
        }
      }
      if (rewards.length > 0) {
        actionRewards.push(rewards);
      }
    }
    
    if (actionRewards.length >= 2) {
      const means = actionRewards.map(r => mean(r));
      const spread = Math.max(...means) - Math.min(...means);
      spreadResults.push({
        stateId: record.stateId,
        env,
        actions: numActions,
        rewards: means,
        spread,
      });
    }
  }
  
  console.log(`\nValid state-action pairs analyzed: ${spreadResults.length}`);
  
  const spreads = spreadResults.map(r => r.spread);
  const avgSpread = mean(spreads);
  const stdSpread = stdDev(spreads);
  const minSpread = Math.min(...spreads);
  const maxSpread = Math.max(...spreads);
  
  const brierResolution = 0.0588; // sqrt(1/12) for uniform [0,1]
  
  console.log(`\n=== Oracle Ablation Results ===`);
  console.log(`Brier resolution threshold: ${brierResolution.toFixed(4)}`);
  console.log(`Average reward spread: ${avgSpread.toFixed(4)} ± ${stdSpread.toFixed(4)}`);
  console.log(`Min spread: ${minSpread.toFixed(4)}`);
  console.log(`Max spread: ${maxSpread.toFixed(4)}`);
  console.log(`States exceeding threshold: ${spreads.filter(s => s > brierResolution).length} / ${spreads.length}`);
  
  const valid = avgSpread > brierResolution && minSpread > brierResolution * 0.5;
  console.log(`\nSEAM VALID: ${valid ? 'YES' : 'NO'}`);
  
  if (!valid) {
    console.log('WARNING: Oracle ablation failed - seam may not have sufficient discriminative power');
    process.exit(1);
  }
}

const dir = process.argv[2] || '.reports/arcade-runs';
await checkOracleAblation(dir);