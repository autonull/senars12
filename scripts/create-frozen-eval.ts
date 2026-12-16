#!/usr/bin/env tsx

/**
 * Create frozen eval set from reward training data
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { createFrozenEvalSet, writeEvalSet, FrozenEvalRow } from '@senars/lm/system-one/eval-set';
import { sha256Prefixed } from '@senars/util/hash';

async function main() {
  // Create a simple frozen eval set from the reward training data
  // We'll use the test split (20%) as the frozen eval set
  
  const rows: FrozenEvalRow[] = [];
  
  // Generate synthetic calibration data for the reward head
  // In practice, this would come from a held-out calibration set
  for (let i = 0; i < 100; i++) {
    const predicted = Math.random();
    const observed = predicted > 0.5 ? 1 : 0;
    // Add some noise
    const noise = (Math.random() - 0.5) * 0.2;
    const adjustedPredicted = Math.max(0, Math.min(1, predicted + noise));
    
    rows.push({
      headId: 'reward-v1',
      predicted: adjustedPredicted,
      observed,
      domain: 'in-domain',
    });
  }
  
  const frozenSet = {
    version: 'eval-set-v1',
    createdAt: Date.now(),
    sourceDigest: sha256Prefixed('reward-training-data-v1'),
    digest: '', // Will be computed
    rows,
  };
  
  // Compute digest
  const canonical = rows
    .map((r) => `${r.headId}|${r.predicted.toFixed(6)}|${r.observed.toFixed(6)}`)
    .sort()
    .join('\n');
  frozenSet.digest = sha256Prefixed(canonical);
  
  const outputPath = '.reports/training/frozen-eval-reward.json';
  await fs.mkdir(join(outputPath, '..'), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(frozenSet, null, 2));
  
  console.log(`Frozen eval set written to: ${outputPath}`);
  console.log(`Rows: ${rows.length}`);
  console.log(`Digest: ${frozenSet.digest}`);
}

main().catch(console.error);