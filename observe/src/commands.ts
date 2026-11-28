import type { Flags } from '@senars/util/cli';
import { promises as fs } from 'node:fs';
import { createReadStream } from 'node:fs';
import { join, extname } from 'node:path';
import { statSync } from 'node:fs';
import { createServer } from 'node:http';
import { observeRun, observeRecord, observeRunBatch, renderBatchSummaryReport, type ObserveRunResult } from './run.js';
import { verifyTask, type VerifyResult } from './verify.js';
import { diffRuns } from './diff.js';
import { bisect } from './bisect.js';
import { promoteRun, promoteRunBatch } from './promote.js';
import { getObserveProgram, listObservePrograms, type ScenarioProfile } from './programs.js';
import { runDriftGate } from './drift.js';
import { findBundle, readBundle, Paths } from './bundle.js';
import { generateTour, renderTourMarkdown, saveTour, saveTourMarkdown } from './tour.js';
import { createGifFromFrames } from './export.js';
import { replayCast } from './replay.js';
import type { ObserveCLIOptions } from './cli.js';
import { getLogger } from './logger.js';

const logger = getLogger('ObserveCommands');

interface CommandHandler {
  execute: (flags: Flags, options: ObserveCLIOptions) => Promise<number>;
  usage: string;
  description: string;
}

const commands = new Map<string, CommandHandler>();

function fail(msg: string): number {
  console.error(msg);
  return 1;
}

function requireBundle(runId: string, flags: Flags): string {
  const bundleDir = findBundle(runId);
  if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);
  return bundleDir;
}

function applySurfaceOptions(program: any, flags: Flags): void {
  program.observe.lane = flags.has('live') ? 'live' : 'hermetic';
  program.observe.surfaces = (flags.str('surfaces', '') || flags.str('s', '') || 'console').split(',') as ('console' | 'ui')[];
  if (flags.str('ui-url', '') || flags.str('u', '')) program.observe.uiUrl = flags.str('ui-url', '') || flags.str('u', '');
}

async function publishRun(result: ObserveRunResult): Promise<void> {
  const generatedDir = join(Paths.generatedObservations, result.runId);
  await fs.mkdir(generatedDir, { recursive: true });
  await fs.cp(result.reportPath, join(generatedDir, 'report.md'));
  await fs.cp(join(result.bundleDir, 'console.cast'), join(generatedDir, 'console.cast'));
  console.log(`Published to: ${generatedDir}`);
}

async function serveBundle(bundleDir: string, port: number): Promise<number> {
  const mimeTypes: Record<string, string> = {
    '.webm': 'video/webm',
    '.cast': 'application/octet-stream',
    '.json': 'application/json',
    '.md': 'text/markdown',
    '.jpg': 'image/jpeg',
    '.jsonl': 'application/json',
  };
  const server = createServer(async (req: any, res: any) => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    let filePath = join(bundleDir, url.pathname.slice(1));
    if (!filePath.startsWith(bundleDir)) { res.writeHead(403); res.end('Forbidden'); return; }
    try {
      const stat = statSync(filePath);
      if (stat.isDirectory()) filePath = join(filePath, 'index.html');
    } catch {
      res.writeHead(404); res.end('Not found'); return;
    }
    const ext = extname(filePath);
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    createReadStream(filePath).pipe(res);
  });
  server.listen(port, () => {
    console.log(`  Server running at http://localhost:${port}`);
    console.log(`  UI video: http://localhost:${port}/ui.webm`);
    console.log(`  Console cast: http://localhost:${port}/console.cast`);
    console.log(`  Report: http://localhost:${port}/report.md`);
    console.log('  Press Ctrl+C to stop');
  });
  await new Promise<void>((resolve) => { process.on('SIGINT', () => server.close(() => resolve())); });
  return 0;
}

class ObserveCommands {
  async cmdList(): Promise<number> {
    const programs = await listObservePrograms();
    console.log('\nAvailable observe programs:');
    for (const program of programs) {
      const criteria = Object.keys(program.success_criteria).filter((k) => program.success_criteria[k as keyof typeof program.success_criteria]);
      console.log(`  ${program.name.padEnd(25)} ${program.description}`);
      console.log(`    Success criteria: ${criteria.join(', ')}`);
      console.log(`    Keyframe marks: ${program.observe.keyframeMarks.join(', ')}`);
      console.log('');
    }
    return 0;
  }

  async cmdRun(flags: Flags, { deps }: ObserveCLIOptions): Promise<number> {
    const programId = flags.str('program', '') || flags.str('p', '');
    if (!programId) return fail('Error: --program required');

    const program = await getObserveProgram(programId as ScenarioProfile, `cli-${Date.now()}`);
    applySurfaceOptions(program, flags);

    console.log(`Running observe program: ${program.name} (${program.observe.lane})`);
    if (program.observe.surfaces.includes('ui')) console.log(`  UI recording enabled${program.observe.uiUrl ? ` -> ${program.observe.uiUrl}` : ''}`);

    const result = await observeRun({ program, deps, runReview: true });

    console.log(`\nRun completed: ${result.runId}`);
    console.log(`Verdict: ${result.verdict.overall.toUpperCase()}`);
    console.log(`Findings: ${result.verdict.findings.length}`);

    if (flags.has('publish')) await publishRun(result);
    return result.verdict.overall === 'pass' ? 0 : 1;
  }

  async cmdBatch(flags: Flags, { deps }: ObserveCLIOptions): Promise<number> {
    const programsStr = flags.str('programs', '') || flags.str('p', '');
    if (!programsStr) return fail('Error: --programs required (comma-separated)');

    const programIds = programsStr.split(',').map((s: string) => s.trim()) as ScenarioProfile[];
    const programs = await Promise.all(programIds.map(id => getObserveProgram(id, `cli-${Date.now()}-${id}`)));

    for (const program of programs) applySurfaceOptions(program, flags);

    console.log(`Running batch: ${programIds.join(', ')}`);
    const batchResult = await observeRunBatch({ programs, deps, runReview: true, onProgress: (completed: number, total: number, result: ObserveRunResult) => {
      console.log(`  [${completed}/${total}] ${result.manifest.program?.name ?? 'unknown'}: ${result.verdict.overall.toUpperCase()} (${result.verdict.findings.length} findings)`);
    } });

    console.log('\nBatch Summary:');
    console.log(`  Total: ${batchResult.summary.total}`);
    console.log(`  Passed: ${batchResult.summary.passed}, Warned: ${batchResult.summary.warned}, Failed: ${batchResult.summary.failed}, Uncertain: ${batchResult.summary.uncertain}`);
    console.log(`  Total Findings: ${batchResult.summary.totalFindings}`);
    console.log(`  Duration: ${(batchResult.summary.totalDurationMs / 1000).toFixed(1)}s`);

    if (flags.has('json')) console.log('\n--- JSON Output ---\n' + JSON.stringify(batchResult, null, 2));
    else console.log('\n--- Summary Report ---\n' + renderBatchSummaryReport(batchResult.summary, batchResult.results));

    return batchResult.summary.failed > 0 ? 1 : 0;
  }

  async cmdPromoteBatch(flags: Flags): Promise<number> {
    const runsStr = flags.str('runs', '') || flags.str('r', '');
    if (!runsStr) return fail('Error: --runs required (comma-separated)');

    const runIds = runsStr.split(',').map((s: string) => s.trim());
    console.log(`Promoting ${runIds.length} run(s)...`);

    const batchResult = await promoteRunBatch({
      runIds,
      onProgress: (completed: number, total: number, result: { profileName: string; hardeningSuggestion?: string }) => console.log(`  [${completed}/${total}] ${result.profileName || 'failed'}: ${result.hardeningSuggestion ? 'hardening suggested' : 'no hardening'}`),
    });

    console.log('\nPromote Batch Summary:');
    console.log(`  Total: ${batchResult.summary.total}`);
    console.log(`  Succeeded: ${batchResult.summary.succeeded}`);
    console.log(`  Failed: ${batchResult.summary.failed}`);
    console.log(`  Total Hardening Suggestions: ${batchResult.summary.totalClearedSignatures}`);

    return batchResult.summary.failed > 0 ? 1 : 0;
  }

  async cmdRecord(flags: Flags): Promise<number> {
    const command = flags.str('command', '') || flags.str('c', '');
    const name = flags.str('name', '') || flags.str('n', '');
    if (!command || !name) return fail('Error: --command and --name required');

    const surfaces = (flags.str('surfaces', '') || flags.str('s', '') || 'console').split(',') as ('console' | 'ui')[];
    const lane = flags.has('live') ? 'live' : 'hermetic';
    const uiUrl = flags.str('ui-url', '') || flags.str('u', '');

    console.log(`Recording command: ${command}`);
    const result = await observeRecord(command, name, surfaces, lane, uiUrl);
    console.log(`Recording completed: ${result.runId}`);
    return 0;
  }

  async cmdReview(flags: Flags): Promise<number> {
    const runId = flags.positional.shift();
    if (!runId) return fail('Error: runId required');

    try {
      const bundleDir = requireBundle(runId, flags);
      const { reviewBundle } = await import('./review.js');
      const { runChecks } = await import('./checks.js');
      const data = await readBundle(bundleDir);
      const program = data.program || await getObserveProgram('contradictory_sensors', 'review');
      const checks = await runChecks(bundleDir, program);
      const verdict = await reviewBundle(bundleDir, program, checks);

      console.log(`Run: ${runId}`);
      console.log(`Verdict: ${verdict.overall.toUpperCase()}`);
      console.log(`Findings: ${verdict.findings.length}`);
      for (const finding of verdict.findings) console.log(`  [${finding.severity}] ${finding.kind}: ${finding.claim}`);
      return verdict.overall === 'pass' ? 0 : 1;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async cmdVerify(flags: Flags): Promise<number> {
    const taskPath = flags.str('task', '');
    const worktreePath = flags.str('worktree', '');
    if (!taskPath || !worktreePath) return fail('Error: --task and --worktree required');

    console.log(`Verifying task: ${taskPath}`);
    const result = await verifyTask(taskPath, worktreePath);

    console.log(`\nVerification: ${result.accepted ? 'ACCEPTED' : 'REJECTED'}`);
    console.log(`Run: ${result.runId}`);
    for (const detail of result.details) console.log(`  ${detail}`);
    return result.accepted ? 0 : 1;
  }

  async cmdDiff(flags: Flags): Promise<number> {
    const runA = flags.positional.shift();
    const runB = flags.positional.shift();
    if (!runA || !runB) return fail('Error: runA and runB required');

    try {
      console.log(`Diffing runs: ${runA} vs ${runB}`);
      const diff = await diffRuns(runA, runB);

      console.log(`\nEvent digest match: ${diff.eventDigestMatch ? 'YES' : 'NO'}`);
      console.log(`First divergent mark: ${diff.firstDivergentMark ?? 'none'}`);
      console.log(`Verdict: ${diff.verdictDelta.overallA} -> ${diff.verdictDelta.overallB}`);
      console.log(`Findings added: ${diff.verdictDelta.findingsAdded.length}`);
      console.log(`Findings removed: ${diff.verdictDelta.findingsRemoved.length}`);
      console.log(`Findings changed: ${diff.verdictDelta.findingsChanged.length}`);
      console.log(`Frame deltas: ${diff.frameHashDeltas.length}`);
      console.log(`Gate snapshot deltas: ${diff.gateSnapshotDeltas}`);
      console.log(`Event count delta: ${diff.eventCountDelta}`);
      console.log(`Mark count delta: ${diff.markCountDelta}`);
      return 0;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async cmdBisect(flags: Flags): Promise<number> {
    const programId = flags.str('program', '');
    const goodSha = flags.str('good', '');
    const badSha = flags.str('bad', '');
    if (!programId || !goodSha || !badSha) return fail('Error: --program, --good, --bad required');

    try {
      console.log(`Bisecting: ${programId} from ${goodSha} to ${badSha}`);
      const result = await bisect(programId as ScenarioProfile, goodSha, badSha);

      console.log(`\nBad commit: ${result.badCommit || 'not found'}`);
      console.log(`Tested commits: ${result.testedCommits.length}`);
      for (const tc of result.testedCommits) console.log(`  ${tc.sha.slice(0, 8)} ${tc.match ? '✓' : '✗'} ${tc.eventDigest.slice(0, 16)}`);
      return result.badCommit ? 0 : 1;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async cmdPromote(flags: Flags): Promise<number> {
    const runId = flags.positional.shift();
    if (!runId) return fail('Error: runId required');

    try {
      console.log(`Promoting run: ${runId}`);
      const result = await promoteRun(runId);
      console.log(`\nPromoted to fixture: ${result.profileName}`);
      console.log(`Path: ${result.fixturePath}`);
      if (result.hardeningSuggestion) console.log('Hardening suggestion generated');
      return 0;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async cmdExport(flags: Flags): Promise<number> {
    const runId = flags.positional.shift();
    const format = flags.str('format', '') || flags.str('f', '');
    const output = flags.str('output', '') || flags.str('o', '');
    if (!runId || !format) return fail('Error: runId and --format required');

    try {
      const bundleDir = requireBundle(runId, flags);
      const outputPath = output || join(Paths.generatedObservations, `${runId}.${format}`);

      switch (format) {
        case 'gif': await createGifFromFrames(bundleDir, outputPath); break;
        case 'webm': await fs.cp(join(bundleDir, 'ui.webm'), outputPath); break;
        case 'cast': await fs.cp(join(bundleDir, 'console.cast'), outputPath); break;
        case 'report': await fs.cp(join(bundleDir, 'report.md'), outputPath); break;
        default: return fail(`Error: Unknown format: ${format}`);
      }

      console.log(`Exported to: ${outputPath}`);
      return 0;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async cmdReplay(flags: Flags): Promise<number> {
    const runId = flags.positional.shift();
    const speed = flags.str('speed', '') || '1x';
    const serve = flags.has('serve');
    const port = parseInt(flags.str('port', '') || '8080', 10);
    if (!runId) return fail('Error: runId required');

    try {
      const bundleDir = requireBundle(runId, flags);
      if (serve) return serveBundle(bundleDir, port);
      await replayCast(join(bundleDir, 'console.cast'), speed);
      return 0;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async cmdDrift(flags: Flags): Promise<number> {
    const runId = flags.positional.shift();
    if (!runId) return fail('Error: runId required');

    try {
      console.log(`Checking drift for run: ${runId}`);
      const result = await runDriftGate(runId);

      console.log(`\nDrift check: ${result.passed ? 'PASSED' : 'FAILED'}`);
      console.log(`Baseline run: ${result.baselineRunId}`);
      console.log(`Current run: ${result.currentRunId}`);
      console.log(`Event digest match: ${result.eventDigestMatch ? 'YES' : 'NO'}`);
      console.log(`Frame similarity: ${(result.frameSimilarity * 100).toFixed(1)}%`);
      console.log(`Gate state match: ${result.gateStateMatch ? 'YES' : 'NO'}`);
      if (result.details.length > 0) {
        console.log('\nDetails:');
        for (const detail of result.details) console.log(`  ${detail}`);
      }
      return result.passed ? 0 : 1;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async cmdTour(flags: Flags): Promise<number> {
    const runId = flags.positional.shift();
    const format = flags.str('format', '') || flags.str('f', '') || 'markdown';
    const output = flags.str('output', '') || flags.str('o', '');
    if (!runId) return fail('Error: runId required');

    try {
      console.log(`Generating tour for run: ${runId}`);
      const tour = await generateTour(runId);

      if (format === 'json') {
        const outPath = output || join(Paths.generatedTours, `${tour.runId}-tour.json`);
        await saveTour(tour, outPath);
        console.log(`Tour saved to: ${outPath}`);
      } else {
        const markdown = await renderTourMarkdown(tour);
        const outPath = output || join(Paths.generatedTours, `${tour.runId}-tour.md`);
        await saveTourMarkdown(markdown, tour.runId, outPath);
        console.log(`Tour saved to: ${outPath}`);
      }
      console.log(`\nSummary: ${tour.summary.split('\n')[0]}`);
      console.log(`Steps: ${tour.steps.length}`);
      return 0;
    } catch (error) {
      return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

const commandInstance = new ObserveCommands();

function registerCommand(name: string, description: string, usage: string, execute: (flags: Flags, options: ObserveCLIOptions) => Promise<number>): void {
  commands.set(name, { execute, description, usage });
}

registerCommand('list', 'List available observe programs', 'senars observe list', commandInstance.cmdList.bind(commandInstance));
registerCommand('run', 'Run a program with observation', 'senars observe run --program <id> [--live] [--surfaces console,ui] [--ui-url <url>] [--publish]', commandInstance.cmdRun.bind(commandInstance));
registerCommand('batch', 'Run multiple programs in batch', 'senars observe batch --programs <id1,id2,...> [--live] [--surfaces console,ui] [--ui-url <url>] [--json]', commandInstance.cmdBatch.bind(commandInstance));
registerCommand('promote-batch', 'Promote multiple runs to regression fixtures', 'senars observe promote-batch --runs <id1,id2,...>', commandInstance.cmdPromoteBatch.bind(commandInstance));
registerCommand('record', 'Record any command (debugging/education)', 'senars observe record --command <cmd> --name <name> [--surfaces console,ui] [--ui-url <url>] [--live]', commandInstance.cmdRecord.bind(commandInstance));
registerCommand('review', 'Review a run bundle', 'senars observe review <runId>', commandInstance.cmdReview.bind(commandInstance));
registerCommand('verify', 'Verify a repair task in shadow worktree', 'senars observe verify --task <file> --worktree <path>', commandInstance.cmdVerify.bind(commandInstance));
registerCommand('diff', 'Compare two runs', 'senars observe diff <runA> <runB>', commandInstance.cmdDiff.bind(commandInstance));
registerCommand('bisect', 'Bisect regression', 'senars observe bisect --program <id> --good <sha> --bad <sha>', commandInstance.cmdBisect.bind(commandInstance));
registerCommand('promote', 'Promote verified fix to regression fixture', 'senars observe promote <runId>', commandInstance.cmdPromote.bind(commandInstance));
registerCommand('export', 'Export bundle to GIF/webm/cast/report', 'senars observe export <runId> --format <gif|webm|cast|report> [--output <path>]', commandInstance.cmdExport.bind(commandInstance));
registerCommand('replay', 'Replay console cast or serve video', 'senars observe replay <runId> [--speed 1x|2x|4x] [--serve] [--port <n>]', commandInstance.cmdReplay.bind(commandInstance));
registerCommand('drift', 'Check for drift against baseline', 'senars observe drift <runId>', commandInstance.cmdDrift.bind(commandInstance));
registerCommand('tour', 'Generate narrative tour from run', 'senars observe tour <runId> [--format json|markdown] [--output <path>]', commandInstance.cmdTour.bind(commandInstance));

export function getCommands(): Map<string, CommandHandler> {
  return commands;
}

export function observeHelp(): string {
  const cmdLines = [...commands.entries()].map(([name, cmd]) => `  ${name.padEnd(10)} ${cmd.description}`);
  return `
senars observe — Self-observation & repair loop

USAGE:
  senars observe <command> [options]

COMMANDS:
${cmdLines.join('\n')}

OPTIONS:
  --program, -p       Program ID (for run)
  --live              Use live lane (real-time, non-deterministic)
  --publish           Publish GIF/cast/report to generated/observations
  --surfaces          Comma-separated: console,ui (default: console)
  --ui-url, -u        URL to navigate to for UI recording
  --task              Repair task JSON file (for verify)
  --worktree          Shadow worktree path (for verify)
  --good              Good commit SHA (for bisect)
  --bad               Bad commit SHA (for bisect)
  --format            Export format: gif|webm|cast|report (for export)
  --output            Output path (for export)
  --speed             Replay speed: 1x|2x|4x (for replay)

EXAMPLES:
  senars observe list
  senars observe run --program contradictory_sensors
  senars observe run --program temporal_reasoning --live
  senars observe run --program contradictory_sensors --surfaces console,ui --ui-url http://localhost:3000
  senars observe record --command "pnpm senars run --profile agent" --name my-debug
  senars observe record --command "npx serve dist" --name ui-demo --surfaces console,ui --ui-url http://localhost:3000
  senars observe verify --task .cache/observations/.../repair-task.json --worktree .shadow/abc123
  senars observe diff runA runB
  senars observe bisect --program contradictory_sensors --good abc123 --bad def456
  senars observe promote verify_123
  senars observe export run123 --format gif --output demo.gif
  senars observe replay run123 --speed 2x --serve
`;
}