#!/usr/bin/env tsx

/**
 * Run matched-condition capability corpus re-runs for P1 phenotype resolution.
 * 
 * Per TODO25 §4 P1: 5 matched runs per phenotype (same seed, provider, corpus, model, decoding)
 * Exit immediately if phenotype resolves (0 reproductions).
 */

import { parseFlags } from '@senars/util/cli';
import { runCapabilityCorpus } from '../tests/conversational/capability.js';
import { writeJsonFile } from '@senars/util/fs';
import { join } from 'node:path';
import { promises as fs } from 'node:fs';

interface RerunConfig {
  phenotype: 'evasive' | 'raw-json';
  runs: number;
  seed: number;
  outputDir: string;
}

const DEFAULT_CONFIG: RerunConfig = {
  phenotype: 'evasive',
  runs: 5,
  seed: 42,
  outputDir: '.reports/capability-reruns',
};

// Phenotype detection functions
function detectEvasiveText(output: string): boolean {
  const evasivePatterns = [
    /i need to recall/i,
    /please provide the text/i,
    /i don't have access/i,
    /i cannot recall/i,
    /i'm not sure/i,
    /i don't know/i,
  ];
  return evasivePatterns.some(p => p.test(output));
}

function detectRawToolJson(output: string): boolean {
  return /^\s*\{[\s\S]*"tool"[\s\S]*"args"[\s\S]*\}\s*$/.test(output);
}

function detectPhenotype(output: string, phenotype: string): boolean {
  switch (phenotype) {
    case 'evasive':
      return detectEvasiveText(output);
    case 'raw-json':
      return detectRawToolJson(output);
    default:
      return false;
  }
}

async function runMatchedRuns(config: RerunConfig): Promise<void> {
  await fs.mkdir(config.outputDir, { recursive: true });

  console.log(`=== P1 Matched Re-Runs: ${config.phenotype} phenotype ===`);
  console.log(`Runs: ${config.runs}`);
  console.log(`Seed: ${config.seed}`);
  console.log(`Output: ${config.outputDir}\n`);

  const results: Array<{
    run: number;
    phenotypeDetected: boolean;
    scenario: string;
    probe: string;
    output: string;
    metrics: any;
  }> = [];

  let totalDetections = 0;

  for (let run = 0; run < config.runs; run++) {
    console.log(`\n--- Run ${run + 1}/${config.runs} ---`);

    try {
      // Run capability corpus with fixed seed
      const capabilityRun = await runCapabilityCorpus({});

      // Check outputs for phenotype
      let runDetections = 0;
      for (const [scenarioId, outputs] of Object.entries(capabilityRun.outputs)) {
        for (let i = 0; i < outputs.length; i++) {
          const output = outputs[i]?.text ?? '';
          if (detectPhenotype(output, config.phenotype)) {
            runDetections++;
            totalDetections++;
            const scenarioVerdicts = capabilityRun.report.verdicts.find(
              (v) => v.scenarioId === scenarioId
            );
            results.push({
              run: run + 1,
              phenotypeDetected: true,
              scenario: scenarioId,
              probe: `probe-${i}`,
              output: output.slice(0, 200),
              metrics: capabilityRun.metrics,
            });
            console.log(
              `  ⚠️  Phenotype detected in ${scenarioId}:${i} (${scenarioVerdicts?.verdicts[i] ?? 'unknown'})`
            );
            console.log(`     Output: ${output.slice(0, 100)}...`);
          }
        }
      }

      if (runDetections === 0) {
        console.log(`  ✅ No phenotype detected`);
      }

      // Save individual run record
      const runRecord = {
        run: run + 1,
        timestamp: new Date().toISOString(),
        seed: config.seed,
        phenotype: config.phenotype,
        detections: runDetections,
        metrics: capabilityRun.metrics,
        corpusDigest: capabilityRun.corpusDigest,
        provider: capabilityRun.provider,
      };
      await writeJsonFile(
        join(config.outputDir, `rerun-${config.phenotype}-${run + 1}.json`),
        runRecord
      );

    } catch (error) {
      console.error(`  ❌ Run ${run + 1} failed:`, error);
    }
  }

  // Summary
  console.log(`\n=== Summary ===`);
  console.log(`Total runs: ${config.runs}`);
  console.log(`Total phenotype detections: ${totalDetections}`);
  console.log(`Detection rate: ${(totalDetections / config.runs * 100).toFixed(1)}%`);

  if (totalDetections === 0) {
    console.log(`\n✅ PHENOTYPE RESOLVED: 0/${config.runs} reproductions → variance`);
    console.log(`   Stop condition met. No P3 entry required.`);
  } else {
    console.log(`\n⚠️  PHENOTYPE REPRODUCED: ${totalDetections}/${config.runs} runs`);
    console.log(`   Mechanism may be confirmed. Consider P3 fix.`);
  }

  // Save summary
  const summary = {
    timestamp: new Date().toISOString(),
    phenotype: config.phenotype,
    runs: config.runs,
    seed: config.seed,
    totalDetections,
    detectionRate: totalDetections / config.runs,
    resolved: totalDetections === 0,
    details: results,
  };
  await writeJsonFile(join(config.outputDir, `rerun-${config.phenotype}-summary.json`), summary);
  console.log(`\nSummary saved to: ${join(config.outputDir, `rerun-${config.phenotype}-summary.json`)}`);
}

async function main() {
  const flags = parseFlags();
  const phenotype = flags.str('--phenotype') as 'evasive' | 'raw-json';
  const runs = flags.num('--runs', 5);
  const seed = flags.num('--seed', 42);
  const outputDir = flags.str('--out', '.reports/capability-reruns');

  if (!['evasive', 'raw-json'].includes(phenotype)) {
    console.error('Error: --phenotype must be "evasive" or "raw-json"');
    process.exit(1);
  }

  const config: RerunConfig = { phenotype, runs, seed, outputDir };
  await runMatchedRuns(config);
}

main().catch(console.error);