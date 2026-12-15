#!/usr/bin/env tsx
/**
 * SeNARS Demo Montage — Showcases the self-observation & repair loop
 *
 * This script demonstrates:
 * 1. Running observe programs (contradictory_sensors, temporal_reasoning, etc.)
 * 2. Batch runs with aggregated summary
 * 3. Recording sessions with console/UI capture
 * 4. Generating narrative tours from runs
 * 5. Exporting artifacts (GIF, WebM, cast, report)
 * 6. Drift detection between runs
 * 7. Promoting verified fixes to regression fixtures
 * 8. MCP tools for programmatic access
 *
 * Usage:
 *   pnpm demo:montage
 *   pnpm demo:montage --program contradictory_sensors --output ./demo-output
 *   pnpm demo:montage --all-programs --output ./demo-output --batch
 *   pnpm demo:montage --record-command "pnpm senars run --profile logic" --record-name logic-session
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { findBundle, Paths } from '@senars/observe/bundle';
import { runDriftGate } from '@senars/observe/drift';
import { createGifFromFrames } from '@senars/observe/export';
import {
  getObserveProgram,
  listObservePrograms,
  SCENARIO_PROFILES,
} from '@senars/observe/programs';
import { promoteRun, promoteRunBatch } from '@senars/observe/promote';
import { replayCast } from '@senars/observe/replay';
import {
  observeRecord,
  observeRun,
  observeRunBatch,
  renderBatchSummaryReport,
} from '@senars/observe/run';
import { generateTour, renderTourMarkdown, saveTour, saveTourMarkdown } from '@senars/observe/tour';
import { parseFlags } from '@senars/util/cli';
import { createAgentFromEnv } from '@senars/bin/lib/lifecycle';

interface DemoOptions {
  program: string;
  allPrograms: boolean;
  batch: boolean;
  outputDir: string;
  surfaces: ('console' | 'ui')[];
  uiUrl?: string;
  live: boolean;
  recordCommand?: string;
  recordName?: string;
  jsonOutput: boolean;
  quiet: boolean;
}

function log(msg: string, quiet = false) {
  if (!quiet) console.log(msg);
}

async function main() {
  const argv = process.argv.slice(2);
  const flags = parseFlags(argv);

  const options: DemoOptions = {
    program: flags.str('program', 'contradictory_sensors'),
    allPrograms: flags.has('all-programs') || flags.has('all'),
    batch: flags.has('batch'),
    outputDir: flags.str('output', './demo-output'),
    surfaces: (flags.str('surfaces', '') || 'console').split(',') as ('console' | 'ui')[],
    uiUrl: flags.str('ui-url', '') || undefined,
    live: flags.has('live'),
    recordCommand: flags.str('record-command', ''),
    recordName: flags.str('record-name', ''),
    jsonOutput: flags.has('json'),
    quiet: flags.has('quiet'),
  };

  if (!options.quiet) {
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║       SeNARS Demo Montage — Self-Observation Loop          ║');
    console.log('╚══════════════════════════════════════════════════════════════╝');
    console.log('');
  }

  await fs.mkdir(options.outputDir, { recursive: true });

  // Create shared agent dependencies
  const { nar, agent, lmService } = await createAgentFromEnv();
  const deps = {
    nar,
    episodicMemory: agent.episodicMemory,
    rlfpLearner: nar.getRLFP(),
    lmService,
  };

  const runIds: string[] = [];
  const runResults: Awaited<ReturnType<typeof observeRun>>[] = [];

  // Determine which programs to run
  const programsToRun: Awaited<ReturnType<typeof getObserveProgram>>[] = [];

  if (options.allPrograms) {
    log('Loading all observe programs...');
    for (const profile of SCENARIO_PROFILES) {
      if (profile === 'auto' || profile === 'regression') continue; // Skip meta programs
      const program = await getObserveProgram(profile, `demo-${Date.now()}-${profile}`);
      program.observe.lane = options.live ? 'live' : 'hermetic';
      program.observe.surfaces = options.surfaces;
      program.observe.uiUrl = options.uiUrl;
      programsToRun.push(program);
    }
  } else {
    log(`Loading program: ${options.program}...`);
    const program = await getObserveProgram(options.program as any, `demo-${Date.now()}`);
    program.observe.lane = options.live ? 'live' : 'hermetic';
    program.observe.surfaces = options.surfaces;
    program.observe.uiUrl = options.uiUrl;
    programsToRun.push(program);
  }

  log(`Running ${programsToRun.length} program(s)...`);
  console.log('');

  // Run programs
  if (options.batch && programsToRun.length > 1) {
    log('━━━ Batch Run ━━━');
    const batchResult = await observeRunBatch({
      programs: programsToRun,
      deps,
      baseBundleDir: join(options.outputDir, 'batches'),
      runReview: true,
      onProgress: (completed, total, result) => {
        log(
          `  [${completed}/${total}] ${result.manifest.program?.name ?? 'unknown'}: ${result.verdict.overall.toUpperCase()} (${result.verdict.findings.length} findings)`
        );
      },
    });

    runResults.push(...batchResult.results);
    for (const r of batchResult.results) runIds.push(r.runId);

    log('');
    log('Batch Summary:');
    log(`  Total: ${batchResult.summary.total}`);
    log(
      `  Passed: ${batchResult.summary.passed}, Warned: ${batchResult.summary.warned}, Failed: ${batchResult.summary.failed}, Uncertain: ${batchResult.summary.uncertain}`
    );
    log(`  Total Findings: ${batchResult.summary.totalFindings}`);
    log(`  Duration: ${(batchResult.summary.totalDurationMs / 1000).toFixed(1)}s`);
    console.log('');

    // Generate batch summary report
    const batchReport = renderBatchSummaryReport(batchResult.summary, batchResult.results);
    const batchReportPath = join(options.outputDir, 'batch-summary.md');
    await fs.writeFile(batchReportPath, batchReport);
    log(`Batch report: ${batchReportPath}`);
    console.log('');

    if (options.jsonOutput) {
      const jsonPath = join(options.outputDir, 'batch-results.json');
      await fs.writeFile(jsonPath, JSON.stringify(batchResult, null, 2));
      log(`JSON results: ${jsonPath}`);
    }
  } else {
    // Run sequentially
    for (const program of programsToRun) {
      log(`━━━ Running: ${program.name} ━━━`);
      const result = await observeRun({ program, deps, runReview: true });
      runResults.push(result);
      runIds.push(result.runId);

      log(
        `✅ ${program.name}: ${result.verdict.overall.toUpperCase()} (${result.verdict.findings.length} findings)`
      );
      log(`   Bundle: ${result.bundleDir}`);
      log(`   Report: ${result.reportPath}`);
      console.log('');
    }
  }

  // Process each run for tours, exports, etc.
  for (const result of runResults) {
    await processRun(result, options);
  }

  // Drift detection (if we have multiple runs)
  if (runIds.length >= 2) {
    await processDriftChecks(runIds, options);
  }

  // Promote first run to fixture (if it has findings that were resolved)
  await processPromotion(runIds, options);

  // Record a custom command (if specified)
  if (options.recordCommand && options.recordName) {
    await processCustomRecording(options, deps);
  }

  // Show MCP tools availability
  if (!options.quiet) {
    showMCPToolsInfo();
  }

  // Final summary
  if (!options.quiet) {
    printFinalSummary(runIds, options.outputDir);
  }
}

async function processRun(result: Awaited<ReturnType<typeof observeRun>>, options: DemoOptions) {
  const { runId, bundleDir, manifest, verdict } = result;

  // Generate narrative tour
  log(`━━━ Tour: ${runId} ━━━`);
  const tour = await generateTour(runId);
  log(`✅ Tour generated: ${tour.steps.length} steps`);

  const tourJsonPath = join(options.outputDir, `${tour.runId}-tour.json`);
  await saveTour(tour, tourJsonPath);
  log(`   JSON: ${tourJsonPath}`);

  const markdown = await renderTourMarkdown(tour);
  const tourMdPath = join(options.outputDir, `${tour.runId}-tour.md`);
  await saveTourMarkdown(markdown, tour.runId, tourMdPath);
  log(`   Markdown: ${tourMdPath}`);
  console.log('');

  // Export artifacts
  log(`━━━ Export: ${runId} ━━━`);

  // Export report
  const reportOut = join(options.outputDir, `${runId}-report.md`);
  await fs.cp(result.reportPath, reportOut);
  log(`✅ Report: ${reportOut}`);

  // Export console cast
  const castOut = join(options.outputDir, `${runId}.cast`);
  await fs.cp(join(bundleDir, 'console.cast'), castOut);
  log(`✅ Cast: ${castOut}`);

  // Export UI video if available
  const videoPath = join(bundleDir, 'ui.webm');
  try {
    await fs.access(videoPath);
    const videoOut = join(options.outputDir, `${runId}.webm`);
    await fs.cp(videoPath, videoOut);
    log(`✅ Video: ${videoOut}`);
  } catch {
    log('   (No UI video captured)');
  }

  // Export GIF from frames
  const framesDir = join(bundleDir, 'frames');
  try {
    const frameFiles = (await fs.readdir(framesDir)).filter(
      (f) => f.endsWith('.jpg') || f.endsWith('.png')
    );
    if (frameFiles.length > 0) {
      const gifOut = join(options.outputDir, `${runId}.gif`);
      await createGifFromFrames(bundleDir, gifOut);
      log(`✅ GIF: ${gifOut}`);
    } else {
      log('   (No frames for GIF)');
    }
  } catch {
    log('   (Frames directory not found)');
  }
  console.log('');
}

async function processDriftChecks(runIds: string[], options: DemoOptions) {
  log('━━━ Drift Detection ━━━');
  for (let i = 1; i < runIds.length; i++) {
    const runId = runIds[i]!;
    const drift = await runDriftGate(runId);
    log(`Drift check ${runId} vs baseline ${drift.baselineRunId}:`);
    log(`  Passed: ${drift.passed ? '✅ YES' : '❌ NO'}`);
    log(`  Event digest match: ${drift.eventDigestMatch ? '✅' : '❌'}`);
    log(`  Frame similarity: ${(drift.frameSimilarity * 100).toFixed(1)}%`);
    log(`  Gate state match: ${drift.gateStateMatch ? '✅' : '❌'}`);
    if (drift.details.length > 0) {
      for (const detail of drift.details) log(`  ${detail}`);
    }
  }
  console.log('');
}

async function processPromotion(runIds: string[], options: DemoOptions) {
  log('━━━ Promotion ━━━');
  try {
    if (runIds.length === 1) {
      const promoteResult = await promoteRun(runIds[0]!);
      log(`✅ Promoted ${runIds[0]} to fixture: ${promoteResult.profileName}`);
      log(`   Path: ${promoteResult.fixturePath}`);
      if (promoteResult.hardeningSuggestion) {
        log(`   Hardening suggestion generated`);
      }
    } else {
      log(`Batch promoting ${runIds.length} runs...`);
      const batchResult = await promoteRunBatch({
        runIds,
        onProgress: (completed, total, result) => {
          log(
            `  [${completed}/${total}] ${result.profileName || 'failed'}: ${result.hardeningSuggestion ? 'hardening suggested' : 'no hardening'}`
          );
        },
      });
      log('');
      log('Promote Batch Summary:');
      log(`  Total: ${batchResult.summary.total}`);
      log(`  Succeeded: ${batchResult.summary.succeeded}`);
      log(`  Failed: ${batchResult.summary.failed}`);
      log(`  Total Hardening Suggestions: ${batchResult.summary.totalClearedSignatures}`);
    }
  } catch (error) {
    log(`   (Promotion skipped: ${error instanceof Error ? error.message : String(error)})`);
  }
  console.log('');
}

async function processCustomRecording(options: DemoOptions, deps: any) {
  log('━━━ Custom Recording ━━━');
  log(`Recording: ${options.recordCommand}`);
  const recordResult = await observeRecord(
    options.recordCommand!,
    options.recordName!,
    options.surfaces,
    options.live ? 'live' : 'hermetic',
    options.uiUrl
  );
  log(`✅ Recording completed: ${recordResult.runId}`);
  console.log('');

  // Process the recording too
  await processRun(
    {
      runId: recordResult.runId,
      bundleDir: recordResult.bundleDir,
      manifest: recordResult.manifest,
      verdict: {
        runId: recordResult.runId,
        programId: 'ad-hoc',
        overall: 'pass',
        perception: 'text',
        findings: [],
      },
      reportPath: '',
      taskPath: undefined,
      checks: [],
      scenarioResult: null as any,
      eventDigest: '',
    } as any,
    options
  );
}

function showMCPToolsInfo() {
  log('━━━ MCP Tools Available ━━━');
  log('The following MCP tools are available via `senars serve mcp`:');
  const tools = [
    'observe_run         — Run single observe program',
    'observe_run_batch   — Run multiple programs with aggregated results',
    'observe_list_programs — List all available programs with configs',
    'observe_task        — Get repair task',
    'observe_verify      — Verify repair task',
    'observe_diff        — Compare two runs',
    'observe_promote     — Promote single run to fixture',
    'observe_promote_batch — Promote multiple runs to fixtures',
    'observe_drift       — Check for drift',
    'observe_tour        — Generate narrative tour',
    'observe_export      — Export bundle (gif/webm/cast/report)',
    'observe_replay      — Replay cast or serve video',
  ];
  for (const tool of tools) log(`  • ${tool}`);
  console.log('');
}

function printFinalSummary(runIds: string[], outputDir: string) {
  log('╔══════════════════════════════════════════════════════════════╗');
  log('║                    DEMO COMPLETE                             ║');
  log('╚══════════════════════════════════════════════════════════════╝');
  log('');
  log(`Output directory: ${outputDir}`);
  log(`Runs executed: ${runIds.length}`);
  for (const runId of runIds) {
    log(`  • ${runId}`);
  }
  log('');
  log('Next steps:');
  log('  • View tour: cat demo-output/*-tour.md');
  log('  • View report: cat demo-output/*-report.md');
  log('  • View batch summary: cat demo-output/batch-summary.md');
  log(
    "  • Replay cast: pnpm tsx -e \"import {replayCast} from '@senars/observe/replay.js'; await replayCast('demo-output/*.cast')\""
  );
  log('  • Serve video: senars observe replay <runId> --serve --port 8080');
  log('  • MCP server: senars serve mcp --transport http --port 8766');
}

main().catch((error) => {
  console.error('Demo failed:', error);
  process.exit(1);
});
