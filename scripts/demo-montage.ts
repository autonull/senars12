#!/usr/bin/env tsx
/**
 * SeNARS Demo Montage — Showcases the self-observation & repair loop
 * 
 * This script demonstrates:
 * 1. Running observe programs (contradictory_sensors, temporal_reasoning, etc.)
 * 2. Recording sessions with console/UI capture
 * 3. Generating narrative tours from runs
 * 4. Exporting artifacts (GIF, WebM, cast, report)
 * 5. Drift detection between runs
 * 6. Promoting verified fixes to regression fixtures
 * 7. MCP tools for programmatic access
 * 
 * Usage:
 *   pnpm tsx scripts/demo-montage.ts
 *   pnpm tsx scripts/demo-montage.ts --program contradictory_sensors --output ./demo-output
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { createAgentFromEnv } from '../src/bin/lib/lifecycle';
import { getObserveProgram } from '@senars/observe/programs.js';
import { observeRun, observeRecord } from '@senars/observe/run.js';
import { generateTour, renderTourMarkdown, saveTour, saveTourMarkdown } from '@senars/observe/tour.js';
import { createGifFromFrames } from '@senars/observe/export.js';
import { replayCast } from '@senars/observe/replay.js';
import { runDriftGate } from '@senars/observe/drift.js';
import { promoteRun } from '@senars/observe/promote.js';
import { findBundle, Paths } from '@senars/observe/bundle.js';
import { parseFlags } from '@senars/util/cli';

interface DemoOptions {
  program: string;
  outputDir: string;
  surfaces: ('console' | 'ui')[];
  uiUrl?: string;
  live: boolean;
  recordCommand?: string;
  recordName?: string;
}

async function main() {
  const argv = process.argv.slice(2);
  const flags = parseFlags(argv);
  
  const options: DemoOptions = {
    program: flags.str('program', 'contradictory_sensors'),
    outputDir: flags.str('output', './demo-output'),
    surfaces: (flags.str('surfaces', '') || 'console').split(',') as ('console' | 'ui')[],
    uiUrl: flags.str('ui-url', '') || undefined,
    live: flags.has('live'),
    recordCommand: flags.str('record-command', ''),
    recordName: flags.str('record-name', ''),
  };

  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║       SeNARS Demo Montage — Self-Observation Loop          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`Program: ${options.program}`);
  console.log(`Output:  ${options.outputDir}`);
  console.log(`Surfaces: ${options.surfaces.join(', ')}`);
  console.log(`Live mode: ${options.live ? 'yes' : 'no'}`);
  console.log('');

  await fs.mkdir(options.outputDir, { recursive: true });

  // Create shared agent dependencies
  const { nar, agent, lmService } = await createAgentFromEnv();
  const deps = {
    nar,
    episodicMemory: agent.episodicMemory,
    rlfpLearner: agent.rlfpLearner,
    lmService,
  };

  const runIds: string[] = [];

  // 1. Run observe program
  console.log('━━━ Step 1: Run Observe Program ━━━');
  const program = await getObserveProgram(options.program as any, `demo-${Date.now()}`);
  program.observe.lane = options.live ? 'live' : 'hermetic';
  program.observe.surfaces = options.surfaces;
  program.observe.uiUrl = options.uiUrl;

  console.log(`Running ${program.name} (${program.observe.lane})...`);
  const result = await observeRun({ program, deps, runReview: true });
  runIds.push(result.runId);

  console.log(`✅ Run completed: ${result.runId}`);
  console.log(`   Verdict: ${result.verdict.overall.toUpperCase()}`);
  console.log(`   Findings: ${result.verdict.findings.length}`);
  console.log(`   Bundle: ${result.bundleDir}`);
  console.log(`   Report: ${result.reportPath}`);
  console.log('');

  // 2. Generate narrative tour
  console.log('━━━ Step 2: Generate Narrative Tour ━━━');
  const tour = await generateTour(result.runId);
  console.log(`✅ Tour generated: ${tour.steps.length} steps`);
  console.log(`   Summary: ${tour.summary.split('\n')[0]}`);

  const tourJsonPath = join(options.outputDir, `${tour.runId}-tour.json`);
  await saveTour(tour, tourJsonPath);
  console.log(`   JSON: ${tourJsonPath}`);

  const markdown = await renderTourMarkdown(tour);
  const tourMdPath = join(options.outputDir, `${tour.runId}-tour.md`);
  await saveTourMarkdown(markdown, tour.runId, tourMdPath);
  console.log(`   Markdown: ${tourMdPath}`);
  console.log('');

  // 3. Export artifacts
  console.log('━━━ Step 3: Export Artifacts ━━━');
  const bundleDir = result.bundleDir;

  // Export report
  const reportOut = join(options.outputDir, `${result.runId}-report.md`);
  await fs.cp(result.reportPath, reportOut);
  console.log(`✅ Report: ${reportOut}`);

  // Export console cast
  const castOut = join(options.outputDir, `${result.runId}.cast`);
  await fs.cp(join(bundleDir, 'console.cast'), castOut);
  console.log(`✅ Cast: ${castOut}`);

  // Export UI video if available
  const videoPath = join(bundleDir, 'ui.webm');
  try {
    await fs.access(videoPath);
    const videoOut = join(options.outputDir, `${result.runId}.webm`);
    await fs.cp(videoPath, videoOut);
    console.log(`✅ Video: ${videoOut}`);
  } catch {
    console.log('   (No UI video captured)');
  }

  // Export GIF from frames
  const framesDir = join(bundleDir, 'frames');
  try {
    const frameFiles = (await fs.readdir(framesDir)).filter(f => f.endsWith('.jpg') || f.endsWith('.png'));
    if (frameFiles.length > 0) {
      const gifOut = join(options.outputDir, `${result.runId}.gif`);
      await createGifFromFrames(bundleDir, gifOut);
      console.log(`✅ GIF: ${gifOut}`);
    } else {
      console.log('   (No frames for GIF)');
    }
  } catch {
    console.log('   (Frames directory not found)');
  }
  console.log('');

  // 4. Record a custom command (if specified)
  if (options.recordCommand && options.recordName) {
    console.log('━━━ Step 4: Record Custom Command ━━━');
    console.log(`Recording: ${options.recordCommand}`);
    const recordResult = await observeRecord(
      options.recordCommand,
      options.recordName,
      options.surfaces,
      options.live ? 'live' : 'hermetic',
      options.uiUrl
    );
    runIds.push(recordResult.runId);
    console.log(`✅ Recording completed: ${recordResult.runId}`);
    console.log('');
  }

  // 5. Drift detection (if we have multiple runs)
  if (runIds.length >= 2) {
    console.log('━━━ Step 5: Drift Detection ━━━');
    for (let i = 1; i < runIds.length; i++) {
      const drift = await runDriftGate(runIds[i]);
      console.log(`Drift check ${runIds[i]} vs baseline ${drift.baselineRunId}:`);
      console.log(`  Passed: ${drift.passed ? '✅ YES' : '❌ NO'}`);
      console.log(`  Event digest match: ${drift.eventDigestMatch ? '✅' : '❌'}`);
      console.log(`  Frame similarity: ${(drift.frameSimilarity * 100).toFixed(1)}%`);
      console.log(`  Gate state match: ${drift.gateStateMatch ? '✅' : '❌'}`);
      if (drift.details.length > 0) {
        for (const detail of drift.details) console.log(`  ${detail}`);
      }
    }
    console.log('');
  }

  // 6. Promote first run to fixture (if it has findings that were resolved)
  console.log('━━━ Step 6: Promote to Regression Fixture ━━━');
  try {
    const promoteResult = await promoteRun(runIds[0]);
    console.log(`✅ Promoted ${runIds[0]} to fixture: ${promoteResult.profileName}`);
    console.log(`   Path: ${promoteResult.fixturePath}`);
    if (promoteResult.hardeningSuggestion) {
      console.log(`   Hardening suggestion generated`);
    }
  } catch (error) {
    console.log(`   (Promotion skipped: ${error instanceof Error ? error.message : String(error)})`);
  }
  console.log('');

  // 7. Show MCP tools availability
  console.log('━━━ Step 7: MCP Tools Available ━━━');
  console.log('The following MCP tools are now available via `senars serve mcp`:');
  console.log('  • observe_run      — Run observe program');
  console.log('  • observe_task     — Get repair task');
  console.log('  • observe_verify   — Verify repair task');
  console.log('  • observe_diff     — Compare two runs');
  console.log('  • observe_promote  — Promote to fixture');
  console.log('  • observe_drift    — Check for drift');
  console.log('  • observe_tour     — Generate narrative tour');
  console.log('  • observe_export   — Export bundle (gif/webm/cast/report)');
  console.log('  • observe_replay   — Replay cast or serve video');
  console.log('');

  // Summary
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║                    DEMO COMPLETE                             ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`Output directory: ${options.outputDir}`);
  console.log(`Runs executed: ${runIds.length}`);
  for (const runId of runIds) {
    console.log(`  • ${runId}`);
  }
  console.log('');
  console.log('Next steps:');
  console.log('  • View tour: cat demo-output/*-tour.md');
  console.log('  • View report: cat demo-output/*-report.md');
  console.log('  • Replay cast: pnpm tsx -e "import {replayCast} from \'@senars/observe/replay.js\'; await replayCast(\'demo-output/*.cast\')"');
  console.log('  • Serve video: senars observe replay <runId> --serve --port 8080');
  console.log('  • MCP server: senars serve mcp --transport http --port 8766');
}

main().catch((error) => {
  console.error('Demo failed:', error);
  process.exit(1);
});