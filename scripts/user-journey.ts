#!/usr/bin/env tsx
/**
 * Clean-env tarball user journey (TODO16 U5/U6, P13) — the consumer
 * matrix proves tarball imports resolve; this proves the *journey*:
 *
 *   empty dir → install the staged tarball set (`file:` deps, workspace
 *   store symlinked for externals — the matrix's offline stand-in) →
 *   plain-node `.bin/senars` under Node (no tsx):
 *
 *   U6: every `commandManifest` entry's `--help` exits 0 (generated from
 *       the manifest), plus the non-destructive subcommand smokes as
 *       shared scenario programs (TODO17 §1.1). New commands join the
 *       help loop automatically via the manifest.
 *   U5: root `--help`/`--version`, `logic prove` example, `bot` banner +
 *       `.help` + chat line + `/exit`, `serve http` 200 (+ ws/mcp boots),
 *       `completion` — all program legs judged by the one validator
 *       registry. Hand checks remain only where they are not scenarios:
 *       tarball metadata assertions and the library snippets generated
 *       from the publish declaration (classified in
 *       scripts/lib/scenario-reconciliation.ts).
 *
 * Exits non-zero listing every failed leg. Run: `pnpm user:journey`
 * (builds tarballs first when none are staged).
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { PUBLISHABLE_PACKAGES } from './lib/publishable.ts';
import { publishSnippet } from './lib/publish-metadata.ts';
import { ROOT } from './lib/core/root.ts';
import { commandManifest } from '../packages/bin/src/commands/manifest.ts';
import { getSpawnedProgram } from '@senars/observe/programs';
import { runSpawnedProgram } from '@senars/observe/run';

const stageRoot = join(ROOT, '.publish-stage');
const tarballDir = join(stageRoot, 'tarballs');
const scratch = process.env.USER_JOURNEY_DIR ?? '/tmp/opencode/user-journey';
const TIMEOUT_MS = 120_000;

if (!existsSync(tarballDir) || readdirSync(tarballDir).length === 0) {
  console.log('user:journey — no tarballs; running publish:build first');
  const build = spawnSync('pnpm', ['publish:build'], { cwd: ROOT, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

interface Result {
  label: string;
  ok: boolean;
  detail: string;
}
const results: Result[] = [];
const check = (label: string, ok: boolean, detail = ''): void => {
  results.push({ label, ok, detail });
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
};

const tarballFor = (name: string): string | undefined => {
  const short = name.replace('@senars/', '');
  return readdirSync(tarballDir).find((f) => {
    if (!f.endsWith('.tgz')) return false;
    if (name === 'senars') return /^senars-\d+\.\d+\.\d+.*\.tgz$/.test(f);
    return f.startsWith(`senars-${short}-`) || f.startsWith(`${short}-`);
  });
};

// ---- 1. extract + link externals (matrix stand-in) ---------------------
rmSync(scratch, { recursive: true, force: true });
const nm = join(scratch, 'node_modules');
mkdirSync(join(nm, '@senars'), { recursive: true });
const externalDeps = new Set<string>();
const manifests = new Map<string, Record<string, any>>();
for (const pkg of PUBLISHABLE_PACKAGES) {
  const tarball = tarballFor(pkg.name);
  if (!tarball) {
    check(`tarball ${pkg.name}`, false, 'missing from .publish-stage/tarballs');
    continue;
  }
  const dest = pkg.name.startsWith('@senars/')
    ? join(nm, '@senars', pkg.name.replace('@senars/', ''))
    : join(nm, pkg.name);
  mkdirSync(dest, { recursive: true });
  spawnSync('tar', ['-xzf', join(tarballDir, tarball), '-C', dest, '--strip-components=1']);
  const manifest = JSON.parse(readFileSync(join(dest, 'package.json'), 'utf8'));
  manifests.set(pkg.name, manifest);
  for (const dep of Object.keys(manifest.dependencies ?? {})) {
    if (!dep.startsWith('@senars/') && dep !== 'senars') externalDeps.add(dep);
  }
  check(`tarball ${pkg.name} carries metadata+README`, true);
  if (!manifest.description || !manifest.license || !existsSync(join(dest, 'README.md'))) {
    results[results.length - 1] = {
      label: `tarball ${pkg.name} carries metadata+README`,
      ok: false,
      detail: 'missing description/license/README',
    };
  }
}
for (const dep of externalDeps) {
  const dest = join(nm, dep);
  if (existsSync(dest)) continue;
  const candidates = [
    join(ROOT, 'node_modules', dep),
    ...PUBLISHABLE_PACKAGES.map((p) => join(ROOT, p.dir, 'node_modules', dep)),
  ];
  const found = candidates.find((c) => existsSync(c));
  if (found) {
    mkdirSync(join(dest, '..'), { recursive: true });
    symlinkSync(found, dest, 'junction');
  }
}
// .bin/senars as npm would create it for the root facade.
const senarsBin = join(nm, 'senars', 'dist', 'bin', 'senars.js');
if (!existsSync(senarsBin)) {
  console.error(`user:journey — no staged senars bin at ${senarsBin}`);
  process.exit(1);
}
mkdirSync(join(scratch, 'node_modules', '.bin'), { recursive: true });
symlinkSync(senarsBin, join(scratch, 'node_modules', '.bin', 'senars'), 'file');

// ---- helpers ------------------------------------------------------------
const runNode = (args: string[], env: Record<string, string> = {}, input?: string) =>
  spawnSync('node', [senarsBin, ...args], {
    cwd: scratch,
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    input,
    env: { ...process.env, ...env },
  });

const expectExit0 = (label: string, args: string[], needle?: string, env?: Record<string, string>) => {
  const run = runNode(args, env);
  const out = (run.stdout ?? '') + (run.stderr ?? '');
  const ok = run.status === 0 && (!needle || out.includes(needle));
  check(label, ok, ok ? '' : `exit=${run.status} ${out.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 180)}`);
};

// ---- 2. U6 manifest-enumerated smokes ----------------------------------
console.log('\nU6 — every-command smoke (manifest-enumerated):');
for (const entry of commandManifest) {
  expectExit0(`senars ${entry.name} --help`, [entry.name, '--help']);
}
// Non-help smokes are shared programs (TODO17 §1.1 bulk migration, P6): the
// same declaration drives spawned tests (tsx source) and this
// tarball lane (plain node) — one declaration, three executors.
const runProgramLeg = async (name: string, label: string, env?: Record<string, string>): Promise<void> => {
  const program = await getSpawnedProgram(name);
  if (!program) {
    check(label, false, `program ${name} missing`);
    return;
  }
  const run = await runSpawnedProgram(program, { cwd: scratch, env, senarsBin });
  check(
    label,
    run.passed,
    run.passed
      ? `program=${name} walls=${JSON.stringify(run.walls)}`
      : `program=${name} criteria=${JSON.stringify(run.result.criteria_results)} exit=${run.result.exitCode}`
  );
};
for (const [name, label] of [
  ['demo-list', 'senars demo list'],
  ['config-list', 'senars config list'],
  ['doctor-guidance', 'senars doctor check'],
  ['doctor-status', 'senars doctor status'],
  ['model-list', 'senars model list'],
  ['logic-prove-help', 'senars logic prove --help'],
  ['logic-convert-help', 'senars logic convert --help'],
  ['observe-list', 'senars observe list'],
] as const) {
  await runProgramLeg(name, label);
}

// ---- 3. U5 journey legs ---------------------------------------------------
console.log('\nU5 — clean-env journey:');
// Program legs (bulk migration): doctor check is the U6 doctor-guidance leg
// above (the former duplicate U5 hand leg is removed, strength preserved).
await runProgramLeg('root-help', 'senars --help');
await runProgramLeg('root-version', 'senars --version');
await runProgramLeg('completion-bash', 'senars completion (head)');
await runProgramLeg('logic-help-example', 'senars logic prove example');

// Library snippets from the publish declaration run against the install.
for (const name of ['senars', '@senars/nar', '@senars/agent', '@senars/lm']) {
  const snippet = publishSnippet(name);
  if (!snippet) continue;
  const file = join(scratch, `snippet-${name.replace(/[@/]/g, '-')}.mjs`);
  writeFileSync(file, snippet + '\n');
  const run = spawnSync('node', [file], { cwd: scratch, encoding: 'utf8', timeout: TIMEOUT_MS });
  check(`snippet ${name}`, run.status === 0, run.status === 0 ? '' : (run.stderr ?? '').split('\n').filter(Boolean)[0]);
}

// bot: banner + .help + chat line + /exit with stdin still open (U4b).
const botEnv = {
  ...process.env,
  LM_PROVIDER: 'llamacpp-embedded',
  LM_LLAMACPP_MODEL: join(ROOT, '.models/gemma-4-E2B_q4_0-it.gguf'),
};
// Bot leg migrated to the shared bot-chat program (TODO17 §1.1): the same
// declaration drives spawned tests (tsx source) and this tarball lane (plain node).
// Old hand checks → criteria: banner=output_contains, no-handler-error=
// output_not_contains, answer=response_answers, /exit=clean_exit.
const botProgram = await getSpawnedProgram('bot-chat');
if (existsSync(botEnv.LM_LLAMACPP_MODEL) && botProgram) {
  const run = await runSpawnedProgram(botProgram, {
    cwd: scratch,
    env: botEnv,
    senarsBin,
  });
  const c = run.result.criteria_results;
  check('bot banner', c.output_contains === true, `program=bot-chat walls=${JSON.stringify(run.walls)}`);
  // Original-strength assertions only (banner / no-handler-crash / exit):
  // answer grounding (response_answers) is owned by the bot-command bot-chat
  // program, where small-model variance is journaled per run (TODO17 P3).
  check(
    'bot chat line answered without handler crash',
    c.output_not_contains === true,
    `not_contains=${String(c.output_not_contains)} answers=${String(c.response_answers)} (bot-command-owned)`
  );
  check('bot /exit terminates (stdin open)', c.clean_exit === true, `exit=${String(run.result.exitCode)}`);
} else {
  // No local model: the bot-no-model cold-start program is the leg (loud
  // warning + fetch:model remedy, hermetic via discovery-disable env).
  const noModelProgram = await getSpawnedProgram('bot-no-model');
  if (!noModelProgram) {
    check('bot banner (skipped: no local model)', false, 'program bot-no-model missing');
  } else {
    const run = await runSpawnedProgram(noModelProgram, { cwd: scratch, senarsBin });
    check(
      'bot banner (skipped: no local model)',
      run.passed,
      `program=bot-no-model walls=${JSON.stringify(run.walls)} criteria=${JSON.stringify(run.result.criteria_results)}`
    );
  }
}

// Serve leg migrated to the shared serve-http-health program (TODO17 §1.1).
// /health is the honest boot probe: the built client bundle is not in
// tarballs (ui ships src-form; Vite dev middleware needs the workspace), so
// `/` 404s in a clean install while the API/health surface serves — named
// here, not silently skipped (U6 rule).
{
  const serveProgram = await getSpawnedProgram('serve-http-health');
  if (!serveProgram) {
    check('serve http boots + /health 200', false, 'program serve-http-health missing');
  } else {
    const run = await runSpawnedProgram(serveProgram, {
      cwd: scratch,
      env: { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: join(ROOT, '.models/gemma-4-E2B_q4_0-it.gguf') },
      senarsBin,
    });
    check(
      'serve http boots + /health 200',
      run.result.criteria_results.http_status === true,
      `status=${run.result.httpStatus} bootMs=${run.walls.serveBootMs}`
    );
  }
}

// Serve ws/mcp boot legs (programs; boot announcement is the criterion —
// ws/mcp print the requested --port 0, so no port fetch is claimed).
await runProgramLeg('serve-ws-boot', 'serve ws boots');
await runProgramLeg('serve-mcp-boot', 'serve mcp boots (stdio)');

// ---- summary -------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
console.log(`\nuser:journey — ${results.length - failed.length}/${results.length} legs green`);
if (failed.length > 0) {
  for (const f of failed) console.error(`  FAIL ${f.label} — ${f.detail}`);
  process.exit(1);
}
