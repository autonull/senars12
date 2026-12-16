#!/usr/bin/env tsx

/**
 * Create frozen eval set for Stage B application transfer.
 * Uses held-out EC-1/EC-2 data for promotion gate.
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { program } from 'commander';
import { evalMetrics, FrozenEvalRow, writeEvalSet } from '@senars/lm/system-one/eval-set';
import { sha256Prefixed } from '@senars/util/hash';

interface FrozenEvalRowWithFeatures extends FrozenEvalRow {
  features: number[];
}

program
  .name('create-application-frozen-eval')
  .description('Create frozen eval set for Stage B application transfer')
  .option('--ec1-path <path>', 'Path to EC-1 held-out episodes')
  .option('--ec2-path <path>', 'Path to EC-2 held-out mining results')
  .option('--output <path>', 'Output path', '.reports/training/frozen-eval-application.json')
  .option('--baseline-output <path>', 'Baseline metrics output', '.reports/training/baseline-metrics-application.json')
  .option('--features-output <path>', 'Features output path', '.reports/training/frozen-eval-application-features.json')
  .option('--feature-dim <number>', 'Feature dimension', '384')
  .parse();

const options = program.opts();
const ec1Path = options.ec1Path;
const ec2Path = options.ec2Path;
const outputPath = options.output;
const baselineOutputPath = options.baselineOutput;
const featuresOutputPath = options.featuresOutput;
const featureDim = parseInt(options.featureDim, 10);

async function collectHeldoutRows(ec1Path?: string, ec2Path?: string, featureDim: number = 384): Promise<FrozenEvalRowWithFeatures[]> {
  const rows: FrozenEvalRowWithFeatures[] = [];
  
  // Collect from EC-1 held-out
  if (ec1Path) {
    const { glob } = await import('glob');
    const files = await glob(join(ec1Path, '**/*.jsonl'));
    
    for (const file of files) {
      const content = await fs.readFile(file, 'utf-8');
      const lines = content.trim().split('\n').filter(l => l.trim());
      
      for (const line of lines) {
        try {
          const episode = JSON.parse(line);
          
          // Use last 20% as held-out
          // For simplicity, we'll use all and split later
          let features: number[] = new Array(featureDim).fill(0);
          if (episode.embedding && Array.isArray(episode.embedding)) {
            features = episode.embedding.slice(0, featureDim);
          } else if (episode.embeddingB64) {
            const buf = Buffer.from(episode.embeddingB64, 'base64');
            const arr = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
            features = Array.from(arr).slice(0, featureDim);
          }
          
          const reward = episode.reward ?? episode.metadata?.reward ?? 0;
          const observed = reward > 0 ? 1 : 0;
          
          // Predicted: use prior for baseline (will be computed later)
          rows.push({
            headId: 'reward-application',
            predicted: 0.5, // placeholder
            observed,
            domain: 'in-domain',
            features,
          });
        } catch (e) {
          // Skip malformed lines
        }
      }
    }
  }
  
  // Collect from EC-2 held-out
  if (ec2Path) {
    const { glob } = await import('glob');
    const files = await glob(join(ec2Path, 'repo-*.jsonl'));
    
    for (const file of files) {
      const content = await fs.readFile(file, 'utf-8');
      const lines = content.trim().split('\n').filter(l => l.trim());
      
      for (const line of lines) {
        try {
          const result = JSON.parse(line);
          
          // Process schemas
          for (const schema of result.schemas || []) {
            const features = new Array(featureDim).fill(0);
            const typeMap: Record<string, number> = {
              'sequence': 0.1, 'association': 0.2, 'causal': 0.3, 
              'hierarchical': 0.4, 'temporal': 0.5
            };
            features[0] = typeMap[schema.type] ?? 0;
            features[1] = schema.confidence ?? 0;
            features[2] = Math.min(1, (schema.support ?? 0) / 10);
            
            const label = (schema.confidence >= 0.6 && schema.support >= 3) ? 1 : 0;
            
            rows.push({
              headId: 'reward-application',
              predicted: 0.5,
              observed: label,
              domain: 'in-domain',
              features,
            });
          }
          
          // Process domain_learned events (have rewards)
          for (const event of result.events || []) {
            if (event.type === 'domain_learned' && event.data?.reward !== undefined) {
              const features = new Array(featureDim).fill(0);
              features[0] = 0.6; // domain_learned marker
              features[1] = event.data.reward;
              
              const label = event.data.reward > 0 ? 1 : 0;
              
              rows.push({
                headId: 'reward-application',
                predicted: 0.5,
                observed: label,
                domain: 'in-domain',
                features,
              });
            }
          }
        } catch (e) {
          // Skip
        }
      }
    }
  }
  
  return rows;
}

async function main() {
  console.log('=== Create Stage B Application Frozen Eval Set ===\n');
  
  // Collect held-out rows
  const allRows = await collectHeldoutRows(ec1Path, ec2Path, featureDim);
  console.log(`Collected ${allRows.length} held-out rows`);
  
  if (allRows.length === 0) {
    console.log('No held-out data available. Create dummy frozen eval set for pipeline testing.');
    
    // Create dummy frozen eval set
    const dummyRows: FrozenEvalRow[] = [];
    const prior = 0.3; // assumed prior
    
    for (let i = 0; i < 1000; i++) {
      const observed = Math.random() < prior ? 1 : 0;
      dummyRows.push({
        headId: 'reward-application',
        predicted: prior,
        observed,
        domain: 'in-domain',
      });
    }
    
    const canonical = dummyRows
      .map((r) => `${r.headId}|${r.predicted.toFixed(6)}|${r.observed.toFixed(6)}`)
      .sort()
      .join('\n');
    const digest = sha256Prefixed(canonical);
    
    const frozenSet = {
      version: 'eval-set-v1',
      createdAt: Date.now(),
      sourceDigest: sha256Prefixed('application-holdout-dummy'),
      digest,
      rows: dummyRows,
    };
    
    await fs.mkdir(join(outputPath, '..'), { recursive: true });
    await fs.writeFile(outputPath, JSON.stringify(frozenSet, null, 2));
    
    // Baseline metrics (prior)
    const baselineMetrics = evalMetrics(dummyRows);
    await fs.writeFile(baselineOutputPath, JSON.stringify(baselineMetrics, null, 2));
    
    console.log(`Dummy frozen eval set written to: ${outputPath}`);
    console.log(`Rows: ${dummyRows.length}`);
    console.log(`Digest: ${digest}`);
    console.log(`Baseline Brier: ${baselineMetrics.brier.toFixed(6)}`);
    console.log(`Baseline metrics written to: ${baselineOutputPath}`);
    return;
  }
  
  // Split 80/20 for train/holdout (simplified - in reality would be separate)
  const splitIdx = Math.floor(allRows.length * 0.8);
  const holdoutRows = allRows.slice(splitIdx);
  
  // Compute prior
  const prior = holdoutRows.reduce((a, b) => a + b.observed, 0) / holdoutRows.length;
  console.log(`Prior P(reward>0): ${prior.toFixed(4)}`);
  
  // Set baseline predictions to prior
  const baselineRows = holdoutRows.map(r => ({ ...r, predicted: prior }));
  
  // Compute baseline metrics
  const baselineMetrics = evalMetrics(baselineRows);
  console.log(`Baseline Brier: ${baselineMetrics.brier.toFixed(6)}`);
  
  // Extract features for holdout rows
  const holdoutFeatures = holdoutRows.map(r => r.features);
  
  // Write frozen eval set with candidate predictions (prior for now)
  const canonical = holdoutRows
    .map((r) => `${r.headId}|${r.predicted.toFixed(6)}|${r.observed.toFixed(6)}`)
    .sort()
    .join('\n');
  const digest = sha256Prefixed(canonical);
  
  const frozenSet = {
    version: 'eval-set-v1',
    createdAt: Date.now(),
    sourceDigest: sha256Prefixed('application-holdout-data-v1'),
    digest,
    rows: holdoutRows.map(({ features, ...r }) => r), // Strip features for standard eval set
  };
  
  await fs.mkdir(join(outputPath, '..'), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(frozenSet, null, 2));
  await fs.writeFile(baselineOutputPath, JSON.stringify(baselineMetrics, null, 2));
  
  // Write features file for model evaluation
  await fs.writeFile(featuresOutputPath, JSON.stringify({
    featureDim,
    features: holdoutFeatures,
  }, null, 2));
  
  console.log(`\nFrozen eval set written to: ${outputPath}`);
  console.log(`Rows: ${holdoutRows.length}`);
  console.log(`Digest: ${digest}`);
  console.log(`Baseline metrics written to: ${baselineOutputPath}`);
  console.log(`Features written to: ${featuresOutputPath}`);
}

main().catch(console.error);