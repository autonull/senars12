/**
 * Spawned-program executor (TODO17 §1.1–1.3) — the thin executor that, with
 * the in-process observe runner and the tarball journey, consumes programs
 * declared in `observe/programs.json`. It spawns the surface, records the
 * session through the one Recorder substrate, judges with the one tools
 * validator registry, and returns the verdict (consumers are tests).
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { join, resolve } from 'node:path';
import { EventBus } from '@senars/events';
import { evaluateScenario, type ScenarioResult, scenarioPassed } from '@senars/tools/adapters';
import { Paths, writeBundle } from '../bundle.js';
import { runChecks } from '../checks.js';
import type { SpawnedProgram } from '../programs.js';
import { createRecorder } from '../recorders.js';
import { type CheckResult, generateId, type Manifest, type Verdict } from '../schema.js';
import { updateManifest } from './manifest-update.js';
import { createVerdict } from './verdict.js';

export interface SpawnedRunOptions {
  bundleDir?: string;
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
}

const FULL_ARGV = new Set(['pnpm', 'node', 'npx']);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * A deadline that never outlives its race: the losing side cancels it, and
 * until then it is unref'd, so neither branch can hold the process open
 * after the winner settles (the battery hang-on-exit root cause, S31).
 */
const cancellableDelay = (ms: number) => {
  let id: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<void>((resolve) => {
    id = setTimeout(resolve, ms);
    (id as { unref?: () => void }).unref?.();
  });
  return { promise, cancel: () => clearTimeout(id) };
};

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

/**
 * Child environment with per-run bot-state isolation (TODO21 Batch 10):
 * bot-repl children get `SENARS_CACHE_DIR` + `EPISODIC_MEMORY_PATH`
 * inside their own bundle dir, so sequential battery items cannot steer
 * each other through the shared repo `.cache` persisted state (S102:
 * premise-deduction wug/zib beliefs hijacked the tool-use arm's turn 2).
 * Cwd stays the repo root — `.models` discovery is unaffected. Explicit
 * program/opts env always wins; non-bot surfaces (doctor, memory) keep
 * reading the real persisted state.
 */
export const childEnv = (opts: SpawnedRunOptions, program: SpawnedProgram): NodeJS.ProcessEnv => {
  const isolation: NodeJS.ProcessEnv =
    program.surface === 'bot-repl' && opts.bundleDir
      ? {
          SENARS_CACHE_DIR: join(opts.bundleDir, 'cache'),
          EPISODIC_MEMORY_PATH: join(opts.bundleDir, 'episodes'),
        }
      : {};
  const env: NodeJS.ProcessEnv = { ...process.env, ...isolation, ...program.env };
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
  // A child that exits before consuming the payload leaves the stdin flush
  // to fail EPIPE — unhandled, that stream 'error' crashes the executor
  // instead of settling on the child's exit (S72 audit); the exit settles
  // the run, stdin errors carry no outcome.
  child.stdin?.on('error', () => undefined);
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
  // As in driveCli (S72 audit): a bot dying mid-drive leaves pending line
  // writes to fail EPIPE on the stdin stream — unhandled, that crashes the
  // executor; the child's exit settles the run.
  child.stdin?.on('error', () => undefined);
  // Settle on spawn 'error' too (as driveServe does, S67): a binary that
  // cannot be resolved emits 'error', not 'exit' — unhandled it crashes
  // the executor process instead of yielding a failed run (S71 audit).
  let settledExit: number | null = null;
  const exited = new Promise<number>((res) => {
    const settle = (code: number) => {
      settledExit ??= code;
      res(settledExit);
    };
    child.on('exit', (c) => settle(c ?? 1));
    child.on('error', () => settle(-1));
  });
  // timeoutMs bounds the whole drive from spawn (as in driveCli/driveServe),
  // not just the post-loop exit wait: per-line caps are pace backstops inside
  // that budget, and a silent bot is killed at the deadline instead of
  // burning every line cap first (S64 audit).
  const deadline = started + timeoutMs;
  const killTimer = cancellableDelay(timeoutMs);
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
    // needle-wait gets the longer cap — always inside the drive deadline.
    const lineCapMs = Math.min(
      needles.length > 0 ? 240_000 : 150_000,
      Math.max(0, deadline - lineStart)
    );
    while (Date.now() - lineStart < lineCapMs) {
      await sleep(500);
      const lower = output.toLowerCase();
      if (needles.some((n) => lower.includes(n))) break;
      if (output.length !== lastLen) {
        lastLen = output.length;
        lastGrowth = Date.now();
      } else if (output.length > startLen && Date.now() - lastGrowth > 8_000) {
        // Reply started and went quiet: finished, needle or not. A needle
        // miss (e.g. markdown `**42**` breaking the `equals 42` substring)
        // must not burn the full cap after generation already landed — the
        // S58 profile measured 240s of a 347s live test as exactly this
        // idle wait. Proceeding early is safe: the bot serializes stdin
        // lines (blind-pipe regression), so the next line queues behind
        // the reply and judging still reads the complete output at exit.
        break;
      }
      if (child.exitCode !== null || settledExit !== null) break;
    }
  }
  const exitCode = await Promise.race([
    exited,
    killTimer.promise.then(() => {
      child.kill('SIGKILL');
      return -1;
    }),
  ]);
  killTimer.cancel();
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
  // Track exit from spawn (as driveBot does): attaching the listener only
  // at the end misses an early crash entirely — the port wait then burned
  // the whole budget and the kill-timer masked the real exit code (S67).
  let settledExit: number | null = null;
  const exited = new Promise<number>((res) => {
    const settle = (code: number) => {
      settledExit ??= code;
      res(settledExit);
    };
    child.on('exit', (c) => settle(c ?? 1));
    child.on('error', () => settle(-1));
  });
  let port = 0;
  while (Date.now() - started < timeoutMs && !port) {
    port = Number(output.match(/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})\b/)?.[1] ?? 0);
    // Boot announced without a usable port (ws/mcp print the requested
    // --port 0 literally, mcp stdio announces no port): stop waiting,
    // the boot line is the evidence. Signatures are exact so early
    // startup logs mentioning "started" cannot cut the http port wait.
    if (!port && /(?:listening on \S+:0\b|started on stdio|started on \w+ at \S+:0\/)/.test(output))
      break;
    if (settledExit !== null) break;
    if (!port) await sleep(200);
  }
  const walls: Record<string, number> = { serveBootMs: Date.now() - started };
  let httpStatus: number | undefined;
  if (port && program.httpPath) {
    // The health fetch lives inside the same declared budget: an accepting
    // but never-responding server must not hang the drive past timeoutMs.
    const res = await fetch(`http://localhost:${port}${program.httpPath ?? '/health'}`, {
      signal: AbortSignal.timeout(Math.max(1, timeoutMs - (Date.now() - started))),
    }).catch(() => undefined);
    httpStatus = res?.status;
  }
  child.kill('SIGTERM');
  const killTimer = cancellableDelay(5000);
  const exitCode = await Promise.race([
    exited,
    killTimer.promise.then(() => {
      child.kill('SIGKILL');
      return -1;
    }),
  ]);
  killTimer.cancel();
  return { exitCode, output, httpStatus, walls: { ...walls, durationMs: Date.now() - started } };
}

export async function runSpawnedProgram(
  program: SpawnedProgram,
  opts: SpawnedRunOptions = {}
): Promise<SpawnedRunResult> {
  const runId = generateId();
  const bundleDir = opts.bundleDir ?? join(Paths.cacheObservations, runId);
  await fs.mkdir(bundleDir, { recursive: true });
  // Pre-create the isolated bot-state dirs (childEnv points the child at
  // them): a bot that finds its cache/episodes dirs present needs no
  // mkdir race against its own first persist.
  if (program.surface === 'bot-repl') {
    await fs.mkdir(join(bundleDir, 'cache'), { recursive: true });
    await fs.mkdir(join(bundleDir, 'episodes'), { recursive: true });
  }
  const runOpts: SpawnedRunOptions = { ...opts, bundleDir };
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

  const { file, args } = resolveCommand(program, runOpts);
  const outcome =
    program.surface === 'serve-http'
      ? await driveServe(program, file, args, runOpts, timeoutMs)
      : program.surface === 'bot-repl'
        ? await driveBot(program, file, args, runOpts, timeoutMs)
        : await driveCli(program, file, args, runOpts, timeoutMs);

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
  const checks = await runChecks(bundleDir, program as unknown as Parameters<typeof runChecks>[1]);
  const verdict = await createVerdict(bundleDir, program as never, checks, runId, false);
  await writeBundle({ bundleDir, manifest, verdict });

  return {
    runId,
    bundleDir,
    manifest,
    eventDigest,
    result,
    checks,
    verdict,
    walls: outcome.walls,
    passed,
  };
}
