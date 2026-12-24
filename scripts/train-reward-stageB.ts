#!/usr/bin/env tsx

/**
 * P2.B Stage B: Train Reward Head from Application Data (EC-1 + EC-2)
 *
 * Usage:
 *   pnpm exec tsx scripts/train-reward-stageB.ts --jobId reward-app-v1-001 \
 *     --ec1-path .reports/dialogue-episodes \
 *     --ec2-path .reports/mining-runs \
 *     --frozen-eval .reports/training/frozen-eval-application.json \
 *     --promote
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { program } from 'commander';
import { glob } from 'glob';
import {
  TfRewardBackend,
  ModelRegistry,
  RewardRow,
  TrainingJobSpec,
  TrainingJobResult,
  datasetDigestOf,
  expectedArtifactDigest,
  RewardArtifact,
} from '@senars/lm/system-one/training-seam';
import { createFrozenEvalSet, evalMetrics, assertFrozenNonRegression, loadEvalSet, type EvalMetrics } from '@senars/lm/system-one/eval-set';
import { sha256Prefixed } from '@senars/util/hash';
import { mean } from '@senars/util/numeric';

program
  .name('train-reward-stageB')
  .description('Train and promote reward head from application data (EC-1 + EC-2)')
  .requiredOption('--jobId <string>', 'Training job ID')
  .option('--ec1-path <path>', 'Path to EC-1 dialogue episodes (EpisodicMemory JSONL)')
  .option('--ec2-path <path>', 'Path to EC-2 mining results (.reports/mining-runs/)')
  .option('--epochs <number>', 'Training epochs (default: 100)', '100')
  .option('--lr <number>', 'Learning rate (default: 0.1)', '0.1')
  .option('--promote', 'Promote model after training')
  .option('--frozen-eval <path>', 'Path to frozen eval set for promotion gate')
  .option('--output <dir>', 'Output directory for reports', '.reports/training')
  .option('--feature-dim <number>', 'Feature dimension (default: 384 for embeddings)', '384')
  .option('--artifact-dir <path>', 'Persist reward-head artifact bundle (config.json + weights.bin + MODEL_DIGEST) to this dir')
  .parse();

const options = program.opts();
const jobId = options.jobId;
const ec1Path = options.ec1Path;
const ec2Path = options.ec2Path;
const epochs = parseInt(options.epochs, 10);
const learningRate = parseFloat(options.lr);
const shouldPromote = options.promote ?? false;
const frozenEvalPath = options.frozenEval;
const outputDir = options.output;
const featureDim = parseInt(options.featureDim, 10);
const artifactDir = options.artifactDir as string | undefined;

async function collectEC1RewardRows(ec1Path: string, featureDim: number): Promise<RewardRow[]> {
  const rows: RewardRow[] = [];
  
  if (!ec1Path) {
    console.log('EC-1 path not provided, skipping EC-1 data');
    return rows;
  }

  console.log(`Collecting EC-1 reward rows from: ${ec1Path}`);
  
  // Find all JSONL files in the EC-1 directory
  const files = await glob(join(ec1Path, '**/*.jsonl'));
  
  for (const file of files) {
    const content = await fs.readFile(file, 'utf-8');
    const lines = content.trim().split('\n').filter(l => l.trim());
    
    for (const line of lines) {
      try {
        const episode = JSON.parse(line);
        
        // Extract features from episode (embedding if available)
        let features: number[];
        if (episode.embedding && Array.isArray(episode.embedding)) {
          features = episode.embedding.slice(0, featureDim);
          if (features.length < featureDim) {
            features = [...features, ...new Array(featureDim - features.length).fill(0)];
          }
        } else if (episode.embeddingB64) {
          // Decode base64 embedding
          const buf = Buffer.from(episode.embeddingB64, 'base64');
          const arr = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
          features = Array.from(arr).slice(0, featureDim);
          if (features.length < featureDim) {
            features = [...features, ...new Array(featureDim - features.length).fill(0)];
          }
        } else {
          // No embedding - use zero features (will be filtered out later)
          features = new Array(featureDim).fill(0);
        }
        
        // Label: reward > 0 (positive outcome)
        const reward = episode.reward ?? episode.metadata?.reward ?? 0;
        const label = reward > 0 ? 1 : 0;
        
        rows.push({
          id: `ec1-${episode.id ?? episode.turnId ?? Date.now()}`,
          features,
          label,
        });
      } catch (e) {
        console.warn(`Failed to parse EC-1 line in ${file}:`, e);
      }
    }
  }
  
  console.log(`  Collected ${rows.length} EC-1 rows`);
  return rows;
}

async function collectEC2RewardRows(ec2Path: string, featureDim: number): Promise<RewardRow[]> {
  const rows: RewardRow[] = [];
  
  if (!ec2Path) {
    console.log('EC-2 path not provided, skipping EC-2 data');
    return rows;
  }

  console.log(`Collecting EC-2 reward rows from: ${ec2Path}`);
  
  // Find all repo JSONL files
  const files = await glob(join(ec2Path, 'repo-*.jsonl'));
  
  for (const file of files) {
    const content = await fs.readFile(file, 'utf-8');
    const lines = content.trim().split('\n').filter(l => l.trim());
    
    for (const line of lines) {
      try {
        const result = JSON.parse(line);
        
        // Extract schemas and events as features
        // For each schema, create a row with schema features
        for (const schema of result.schemas || []) {
          // Create feature vector from schema properties
          // This is a simplified feature extraction - in practice would use embeddings
          const features = new Array(featureDim).fill(0);
          
          // Encode schema type
          const typeMap: Record<string, number> = {
            'sequence': 0.1, 'association': 0.2, 'causal': 0.3, 
            'hierarchical': 0.4, 'temporal': 0.5
          };
          features[0] = typeMap[schema.type] ?? 0;
          
          // Encode confidence and support
          features[1] = schema.confidence ?? 0;
          features[2] = Math.min(1, (schema.support ?? 0) / 10);
          
          // Label: schema with high confidence and support = positive
          const label = (schema.confidence >= 0.6 && schema.support >= 3) ? 1 : 0;
          
          rows.push({
            id: `ec2-${result.sessionId}-${schema.id}`,
            features,
            label,
          });
        }
        
        // Also create rows from domain learning events
        for (const event of result.events || []) {
          if (event.type === 'domain_learned' && event.data?.reward !== undefined) {
            const features = new Array(featureDim).fill(0);
            features[0] = 0.6; // domain_learned marker
            features[1] = event.data.reward;
            
            const label = event.data.reward > 0 ? 1 : 0;
            
            rows.push({
              id: `ec2-${result.sessionId}-domain-${Date.now()}`,
              features,
              label,
            });
          }
        }
      } catch (e) {
        console.warn(`Failed to parse EC-2 line in ${file}:`, e);
      }
    }
  }
  
  console.log(`  Collected ${rows.length} EC-2 rows`);
  return rows;
}

async function runFrozenEval(
  allRows: RewardRow[],
  result: TrainingJobResult,
  frozenEvalPath: string
): Promise<{ metrics: EvalMetrics; baselineMetrics: EvalMetrics }> {
  console.log(`\nRunning frozen evaluation on: ${frozenEvalPath}`);
  
  const evalSet = await loadEvalSet(frozenEvalPath);
  const evalRows = evalSet.rows;
  
  // Load features for eval rows
  const featuresPath = frozenEvalPath.replace('.json', '-features.json');
  let evalFeatures: number[][] = [];
  try {
    const featuresContent = await fs.readFile(featuresPath, 'utf-8');
    const featuresData = JSON.parse(featuresContent);
    evalFeatures = featuresData.features || [];
  } catch {
    console.warn(`  Features file not found: ${featuresPath}, using prior baseline`);
    evalFeatures = [];
  }
  
  // Get trained weights from artifact
  const artifact = result.artifact as RewardArtifact | undefined;
  if (!artifact || !artifact.weights) {
    console.warn('  No trained artifact available, using prior baseline');
    const prior = evalRows.reduce((a, b) => a + b.observed, 0) / evalRows.length;
    const baselineRows = evalRows.map(r => ({ ...r, predicted: prior }));
    const baselineMetrics = evalMetrics(baselineRows);
    return { metrics: baselineMetrics, baselineMetrics };
  }
  
  const weights = artifact.weights;
  const bias = artifact.bias ?? 0;
  const featureDim = artifact.featureDim;
  
  // Compute predictions using trained logistic regression: sigmoid(X * W + b)
  const evalRowsWithPred = evalRows.map((row, idx) => {
    const features = evalFeatures[idx];
    let pred = 0.5;
    if (features && features.length === featureDim) {
      // Dot product
      let dot = 0;
      for (let i = 0; i < featureDim; i++) {
        dot += (features[i] ?? 0) * (weights[i] ?? 0);
      }
      dot += bias;
      pred = 1 / (1 + Math.exp(-dot)); // sigmoid
    }
    return { ...row, predicted: pred };
  });
  
  // Calculate metrics
  const metrics = evalMetrics(evalRowsWithPred);
  
  // Baseline: prior probability
  const prior = evalRows.reduce((a, b) => a + b.observed, 0) / evalRows.length;
  const baselineRows = evalRows.map(r => ({ ...r, predicted: prior }));
  const baselineMetrics = evalMetrics(baselineRows);
  
  console.log(`  Candidate Brier: ${metrics.brier.toFixed(6)}`);
  console.log(`  Baseline Brier:  ${baselineMetrics.brier.toFixed(6)}`);
  console.log(`  Difference:      ${(metrics.brier - baselineMetrics.brier).toFixed(6)}`);
  
  return { metrics, baselineMetrics };
}

async function writeTrainingReport(
  outputDir: string,
  jobId: string,
  rows: RewardRow[],
  result: TrainingJobResult,
  metrics: EvalMetrics,
  baselineMetrics: EvalMetrics | null
): Promise<void> {
  await fs.mkdir(outputDir, { recursive: true });
  const reportPath = join(outputDir, `training-report-${jobId}.json`);
  
  const report = {
    jobId,
    timestamp: Date.now(),
    stage: 'B',
    dataset: {
      ec1Rows: rows.filter(r => r.id.startsWith('ec1-')).length,
      ec2Rows: rows.filter(r => r.id.startsWith('ec2-')).length,
      totalRows: rows.length,
      featureDim: rows[0]?.features.length ?? 0,
      labelDist: {
        '0': rows.filter(r => r.label === 0).length,
        '1': rows.filter(r => r.label === 1).length,
      }
    },
    training: {
      epochs: result.artifact ? (result.artifact as RewardArtifact).epochsRun : 0,
      finalLoss: result.metrics.loss,
      artifactDigest: result.artifactDigest,
    },
    eval: {
      brier: metrics.brier,
      ece: metrics.ece,
      count: metrics.count,
    },
    baseline: baselineMetrics ? {
      brier: baselineMetrics.brier,
      ece: baselineMetrics.ece,
      count: baselineMetrics.count,
      regression: (() => { try { assertFrozenNonRegression(baselineMetrics, metrics, 0.02); return 'NO_REGRESSION'; } catch { return 'REGRESSION'; } })()
    } : null,
  };
  
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nTraining report written to: ${reportPath}`);
}

/** Persist the trained head in the on-disk bundle format `loadHeadArtifacts` reads. */
async function writeRewardArtifact(
  outDir: string,
  jobId: string,
  samples: number,
  result: TrainingJobResult,
  holdoutBrier: number | null
): Promise<void> {
  const artifact = result.artifact as RewardArtifact | undefined;
  if (!artifact?.weights || artifact.weights.length !== artifact.featureDim) {
    throw new Error('No trained artifact weights to persist');
  }
  const weightsBuffer = Buffer.alloc(4 * artifact.featureDim + 4);
  new Float32Array(weightsBuffer.buffer, 0, artifact.featureDim).set(artifact.weights);
  weightsBuffer.writeFloatLE(artifact.bias, 4 * artifact.featureDim);
  const config = {
    headId: jobId,
    rubric: 'reflex_value',
    axis: 'teleological',
    kind: 'logistic',
    embeddingDim: artifact.featureDim,
    actionFeatureDim: 0,
    gameFeatureDim: 0,
    encoder: { modelId: 'none', dimension: artifact.featureDim },
    metrics: {
      samples,
      epochs: artifact.epochsRun,
      trainLoss: artifact.finalLoss,
      holdoutLoss: holdoutBrier ?? artifact.finalLoss,
    },
    mean: new Array(artifact.featureDim).fill(0),
    std: new Array(artifact.featureDim).fill(1),
    encoderDigest: 'none',
    weightsDigest: sha256Prefixed(weightsBuffer),
    modelDigest: result.artifactDigest,
  };
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(join(outDir, 'config.json'), JSON.stringify(config, null, 2));
  await fs.writeFile(join(outDir, 'weights.bin'), weightsBuffer);
  await fs.writeFile(join(outDir, 'MODEL_DIGEST'), result.artifactDigest);
  console.log(`\nReward head artifact persisted to: ${outDir} (digest ${result.artifactDigest})`);
}

async function main() {
  await fs.mkdir(outputDir, { recursive: true });
  
  console.log(`=== P2.B Stage B: Application Transfer ===`);
  console.log(`Job ID: ${jobId}`);
  console.log(`EC-1 Path: ${ec1Path ?? 'NOT PROVIDED'}`);
  console.log(`EC-2 Path: ${ec2Path ?? 'NOT PROVIDED'}`);
  console.log(`Epochs: ${epochs}`);
  console.log(`Learning Rate: ${learningRate}`);
  console.log(`Feature Dim: ${featureDim}`);
  console.log('');
  
  // Collect reward rows from EC-1 and EC-2
  let allRows: RewardRow[] = [];
  
  if (ec1Path) {
    const ec1Rows = await collectEC1RewardRows(ec1Path, featureDim);
    allRows = allRows.concat(ec1Rows);
  }
  
  if (ec2Path) {
    const ec2Rows = await collectEC2RewardRows(ec2Path, featureDim);
    allRows = allRows.concat(ec2Rows);
  }
  
  console.log(`\nTotal rows: ${allRows.length}`);
  
  // Filter out rows with all-zero features
  const validRows = allRows.filter(r => r.features.some(f => f !== 0));
  console.log(`Valid rows (non-zero features): ${validRows.length}`);
  
  if (validRows.length < 100) {
    console.error('Insufficient valid training data (< 100 rows). Need EC-1 dialogue capture enabled.');
    process.exit(1);
  }
  
  // Check feature consistency
  const featureDimActual = validRows[0]?.features.length ?? 0;
  const inconsistent = validRows.filter(r => r.features.length !== featureDimActual).length;
  if (inconsistent > 0) {
    throw new Error(`Feature dimension mismatch: ${inconsistent} rows have wrong dimension`);
  }
  console.log(`Feature dimension: ${featureDimActual} (consistent)`);
  
  // Train reward head
  console.log('\nTraining reward head...');
  const backend = new TfRewardBackend(validRows);
  const spec: TrainingJobSpec = {
    jobId,
    baseModel: 'random-init',
    method: 'reward',
    datasetDigest: datasetDigestOf(validRows),
    epochs,
    learningRate,
  };
  
  const result = await backend.submit(spec);
  console.log(`  Status: ${result.status}`);
  console.log(`  Epochs run: ${(result.artifact as RewardArtifact)?.epochsRun ?? 0}`);
  console.log(`  Final loss: ${result.metrics.loss.toFixed(6)}`);
  console.log(`  Artifact digest: ${result.artifactDigest}`);
  
  // Evaluate on frozen eval set if provided
  let metrics: EvalMetrics = { brier: result.metrics.loss, ece: 0, count: validRows.length };
  let baselineMetrics: EvalMetrics | null = null;
  
  if (frozenEvalPath) {
    const evalResult = await runFrozenEval(validRows, result, frozenEvalPath);
    metrics = evalResult.metrics;
    baselineMetrics = evalResult.baselineMetrics;
  }
  
  // Write training report
  await writeTrainingReport(outputDir, jobId, validRows, result, metrics, baselineMetrics);

  if (artifactDir) {
    await writeRewardArtifact(artifactDir, jobId, validRows.length, result, baselineMetrics ? metrics.brier : null);
  }
  
  // Stage B: Promote via frozen eval gate
  if (shouldPromote && baselineMetrics) {
    console.log('\n=== PROMOTION GATE ===');
    const registry = new ModelRegistry();
    
    const registered = registry.register(
      {
        jobId,
        baseModel: 'random-init',
        method: 'reward',
        datasetDigest: datasetDigestOf(validRows),
        epochs,
        learningRate,
      },
      result,
      metrics
    );
    console.log(`Registered as candidate: ${registered.id}`);
    
    try {
      const promoted = registry.promote(jobId, baselineMetrics, 0.02);
      console.log(`PROMOTED: ${promoted.id} (status: ${promoted.status})`);
      console.log(`Previous approved model superseded: ${promoted.id !== jobId ? 'YES' : 'NO (first model)'}`);
    } catch (error) {
      console.error(`PROMOTION FAILED: ${error}`);
      process.exit(1);
    }
  }
  
  console.log('\n=== STAGE B COMPLETE ===');
  console.log(`Reward head trained: ${jobId}`);
  console.log(`Artifact digest: ${result.artifactDigest}`);
  console.log(`Final loss: ${result.metrics.loss.toFixed(6)}`);
  if (shouldPromote) {
    console.log(`Promotion: ${baselineMetrics ? 'ATTEMPTED' : 'SKIPPED (no frozen eval)'}`);
  }
}

main().catch(console.error);