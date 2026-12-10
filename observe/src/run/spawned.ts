/**
 * Spawned-program executor (TODO17 §1.1–1.3) — the thin executor that, with
 * the in-process observe runner and the tarball journey, consumes programs
 * declared in `observe/programs.json`. It spawns the surface, records the
 * session through the one Recorder substrate, judges with the one tools
 * validator registry, and promotes a dogfood receipt.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'crypto';
import { promises as fs } from 'node:fs';
import { join, resolve } from 'node:path';
import { evaluateScenario, scenarioPassed, type ScenarioResult } from '@senars/tools/adapters';
import { EventBus } from '@senars/events';
import { Paths, writeBundle } from '../bundle.js';
import { runChecks } from '../checks.js';
import type { SpawnedProgram } from '../programs.js';
import { createRecorder } from '../recorders.js';
import { generateId, type CheckResult, type Manifest, type Verdict } from '../schema.js';
import { updateManifest } from './manifest-update.js';
import { createVerdict } from './verdict.js';

export interface SpawnedRunOptions {
  bundleDir?: string;
  receiptDir?: string;
  cwd?: string;
  env?: Record<string, string | undefined>;
  /** Tarball lane: plain-Node senars entry instead of tsx-from-source. */
  senarsBin?: string;
}

export interface SpawnedRunResult {
  runId: string;
  bundleDir: string;
  manifest: Manifest;
  eventDigest: string;
  result: ScenarioResult;
  checks: CheckResult[];
  verdict: Verdict;
  walls: Record<string, number>;
  passed: boolean;
  receiptPath?: string;
}

const FULL_ARGV = new Set(['pnpm', 'node', 'npx']);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export function resolveCommand(
  program: SpawnedProgram,
  opts: SpawnedRunOptions
): { file: string; args: string[] } {
  const [head, ...rest] = program.command;
  if (head && FULL_ARGV.has(head)) return { file: head, args: rest };
  if (opts.senarsBin) return { file: 'node', args: [opts.senarsBin, ...program.command] };
  const senarsTs = resolve(process.cwd(), 'packages/bin/src/senars.ts');
  return {
    file: 'pnpm',
    args: ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', senarsTs, ...program.command],
  };
}

const childEnv = (opts: SpawnedRunOptions, program: SpawnedProgram): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = { ...process.env, ...program.env };
  for (const [k, v] of Object.entries(opts.env ?? {})) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  return env;
};

interface DriveOutcome {
  exitCode: number;
  output: string;
  httpStatus?: number;
  walls: Record<string, number>;
}

async function driveCli(
  program: SpawnedProgram,
  file: string,
  args: string[],
  opts: SpawnedRunOptions,
  timeoutMs: number
): Promise<DriveOutcome> {
  const started = Date.now();
  const child = spawn(file, args, {
    cwd: opts.cwd ?? process.cwd(),
    env: childEnv(opts, program),
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (d: Buffer) => (output += d.toString()));
  child.stderr?.on('data', (d: Buffer) => (output += d.toString()));
  if (program.stdin?.length) child.stdin?.end(program.stdin.join('\n') + '\n');
  else child.stdin?.end();
  const exitCode = await new Promise<number>((res) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      res(-1);
    }, timeoutMs);
    child.on('exit', (c) => {
      clearTimeout(timer);
      res(c ?? 1);
    });
    child.on('error', () => {
      clearTimeout(timer);
      res(-1);
    });
  });
  return { exitCode, output, walls: { durationMs: Date.now() - started } };
}

async function driveBot(
  program: SpawnedProgram,
  file: string,
  args: string[],
  opts: SpawnedRunOptions,
  timeoutMs: number
): Promise<DriveOutcome> {
  const started = Date.now();
  const child = spawn(file, args, {
    cwd: opts.cwd ?? process.cwd(),
    env: childEnv(opts, program),
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let output = '';
  let firstOutputMs = -1;
  child.stdout?.on('data', (d: Buffer) => {
    if (firstOutputMs < 0) firstOutputMs = Date.now() - started;
    output += d.toString();
  });
  child.stderr?.on('data', (d: Buffer) => {
    if (firstOutputMs < 0) firstOutputMs = Date.now() - started;
    output += d.toString();
  });
  const exited = new Promise<number>((res) => child.on('exit', (c) => res(c ?? 1)));
  const stdinLines = program.stdin ?? [];
  for (const [lineIdx, line] of stdinLines.entries()) {
    if (child.stdin?.destroyed) break;
    child.stdin?.write(line + '\n');
    // Pace by reply stream, not a fixed delay: a chat generation can take
    // far longer than the old 1.5s gap, and /exit queued behind it raced
    // shutdown and ate the reply (TODO17 P3). Proceed once a grounded answer
    // needle lands, or output grew and went quiet, or after a bounded wait.
    // Needle-wait only on the chat line (second-to-last): earlier lines are
    // commands (.help) whose replies never contain answer needles.
    const needles =
      lineIdx === stdinLines.length - 2
        ? (program.success_criteria.response_answers ?? []).map((n) => n.toLowerCase())
        : [];
    const lineStart = Date.now();
    const startLen = output.length;
    let lastLen = output.length;
    let lastGrowth = Date.now();
    // Generation latency under GPU contention ran 10s–150s in P3 probes;
    // needle-wait gets the longer cap.
    const lineCapMs = needles.length > 0 ? 240_000 : 150_000;
    while (Date.now() - lineStart < lineCapMs) {
      await sleep(500);
      const lower = output.toLowerCase();
      if (needles.some((n) => lower.includes(n))) break;
      if (output.length !== lastLen) {
        lastLen = output.length;
        lastGrowth = Date.now();
      } else if (
        needles.length === 0 &&
        output.length > startLen &&
        Date.now() - lastGrowth > 8_000
      ) {
        // No needles declared: reply started and finished (growth, then
        // quiet). With needles, only a needle-hit or the cap ends the wait —
        // log/warning growth must not masquerade as a finished reply.
        break;
      }
      if (child.exitCode !== null) break;
    }
  }
  const exitCode = await Promise.race([
    exited,
    sleep(timeoutMs).then(() => {
      child.kill('SIGKILL');
      return -1;
    }),
  ]);
  return {
    exitCode,
    output,
    walls: { durationMs: Date.now() - started, timeToFirstOutputMs: firstOutputMs },
  };
}

async function driveServe(
  program: SpawnedProgram,
  file: string,
  args: string[],
  opts: SpawnedRunOptions,
  timeoutMs: number
): Promise<DriveOutcome> {
  const started = Date.now();
  const child: ChildProcess = spawn(file, args, {
    cwd: opts.cwd ?? process.cwd(),
    env: childEnv(opts, program),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (d: Buffer) => (output += d.toString()));
  child.stderr?.on('data', (d: Buffer) => (output += d.toString()));
  let port = 0;
  while (Date.now() - started < timeoutMs && !port) {
    port = Number(output.match(/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})\b/)?.[1] ?? 0);
    // Boot announced without a usable port (ws/mcp print the requested
    // --port 0 literally, mcp stdio announces no port): stop waiting,
    // the boot line is the evidence. Signatures are exact so early
    // startup logs mentioning "started" cannot cut the http port wait.
    if (!port && /(?:listening on \S+:0\b|started on stdio|started on \w+ at \S+:0\/)/.test(output))
      break;
    if (!port) await sleep(200);
  }
  const walls: Record<string, number> = { serveBootMs: Date.now() - started };
  let httpStatus: number | undefined;
  if (port && program.httpPath) {
    const res = await fetch(`http://localhost:${port}${program.httpPath ?? '/health'}`).catch(
      () => undefined
    );
    httpStatus = res?.status;
  }
  child.kill('SIGTERM');
  const exitCode = await Promise.race([
    new Promise<number>((res) => child.on('exit', (c) => res(c ?? 1))),
    sleep(5000).then(() => {
      child.kill('SIGKILL');
      return -1;
    }),
  ]);
  return { exitCode, output, httpStatus, walls: { ...walls, durationMs: Date.now() - started } };
}

export async function runSpawnedProgram(
  program: SpawnedProgram,
  opts: SpawnedRunOptions = {}
): Promise<SpawnedRunResult> {
  const runId = generateId();
  const bundleDir = opts.bundleDir ?? join(Paths.cacheObservations, runId);
  await fs.mkdir(bundleDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const timeoutMs = program.observe.timeoutMs ?? 300_000;

  const bus = new EventBus();
  const recorder = await createRecorder({
    bundleDir,
    surfaces: program.observe.surfaces,
    keyframeMarks: program.observe.keyframeMarks,
    maxFrames: program.observe.maxFrames,
    lane: program.observe.lane === 'live' ? 'live' : 'hermetic',
    eventBus: bus,
  });
  bus.emit('session:start', { program: program.name, surface: program.surface });

  const { file, args } = resolveCommand(program, opts);
  const outcome =
    program.surface === 'serve-http'
      ? await driveServe(program, file, args, opts, timeoutMs)
      : program.surface === 'bot-repl'
        ? await driveBot(program, file, args, opts, timeoutMs)
        : await driveCli(program, file, args, opts, timeoutMs);

  bus.emit('session:output', { data: outcome.output.slice(0, 65_536) });
  bus.emit('session:exit', { exitCode: outcome.exitCode, httpStatus: outcome.httpStatus });

  const durationMs = outcome.walls.durationMs ?? 0;
  const result: ScenarioResult = {
    success: outcome.exitCode === 0 || outcome.httpStatus !== undefined,
    scenario_name: program.name,
    steps_executed: 0,
    duration_ms: durationMs,
    criteria_results: {},
    cognitive_events: 0,
    contradictions_detected: 0,
    derived_beliefs: [],
    output: outcome.output,
    exitCode: outcome.exitCode,
    httpStatus: outcome.httpStatus,
  };
  result.criteria_results = evaluateScenario(result, program);
  const passed = scenarioPassed(result.criteria_results);

  const { manifest, eventDigest } = await recorder.stop();
  updateManifest(
    manifest,
    runId,
    program as unknown as Parameters<typeof updateManifest>[2],
    recorder.getEventSeq(),
    result
  );
  await writeBundle({ bundleDir, manifest });
  const checks = await runChecks(
    bundleDir,
    program as unknown as Parameters<typeof runChecks>[1]
  );
  const verdict = await createVerdict(bundleDir, program as never, checks, runId, false);
  await writeBundle({ bundleDir, manifest, verdict });

  let receiptPath: string | undefined;
  if (opts.receiptDir) {
    await fs.mkdir(opts.receiptDir, { recursive: true });
    receiptPath = join(opts.receiptDir, 'receipt.json');
    await fs.writeFile(
      receiptPath,
      JSON.stringify(
        {
          program: program.name,
          surface: program.surface,
          runId,
          digest: eventDigest,
          outputDigest: createHash('sha256').update(outcome.output).digest('hex'),
          rev: manifest.gitSha,
          exitCode: outcome.exitCode,
          httpStatus: outcome.httpStatus,
          durationMs,
          walls: outcome.walls,
          criteria: result.criteria_results,
          passed,
          startedAt,
          endedAt: new Date().toISOString(),
          bundleDir,
        },
        null,
        2
      ) + '\n'
    );
  }

  return { runId, bundleDir, manifest, eventDigest, result, checks, verdict, walls: outcome.walls, passed, receiptPath };
}
