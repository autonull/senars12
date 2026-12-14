import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ROOT } from './root.ts';

/**
 * Shared prologue for the live benchmark scripts (realistic-battery,
 * integration-demo, model-benchmark, standard-benchmark): flag parsing,
 * model/server resolution, provider env, report path, report writing.
 * One resolution rule, measured identically by every live lane — a
 * script-local copy would drift (default model, label shape, exit-2
 * contract) and silently fork the evidence.
 *
 *   --server <url>   shared llama-server (server-or-default mode only)
 *   --model <gguf>   embedded model file (default: bundled Gemma)
 *   --out <path>     report path (default: benchmarks/<reportName>)
 */

export const flagArg = (argv: readonly string[], flag: string): string | undefined => {
  const at = argv.indexOf(flag);
  return at >= 0 ? argv[at + 1] : undefined;
};

export const hasFlag = (argv: readonly string[], flag: string): boolean => argv.includes(flag);

/** Bundled default model resolved by every live script unless --model/--server says otherwise. */
export const DEFAULT_MODEL = join(ROOT, '.models/gemma-4-E2B_q4_0-it.gguf');

/** Provider env for one live run: shared llama-server (--server) or embedded GGUF. */
export const modelEnv = (server: string | undefined, model: string): Record<string, string> =>
  server
    ? { LM_PROVIDER: 'llamacpp', LM_LLAMACPP_HOST: server }
    : { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: model };

export type LiveModelMode = 'server-or-default' | 'embedded-default' | 'required';

export interface LiveRun {
  readonly server: string | undefined;
  readonly model: string;
  readonly label: string;
  readonly out: string;
  readonly env: Record<string, string>;
}

export interface LiveRunOptions {
  readonly tool: string;
  readonly mode: LiveModelMode;
  /** Report filename (under `benchmarks/`) for a resolved model label. */
  readonly reportName: (label: string) => string;
}

const fail = (tool: string, message: string): never => {
  console.error(`${tool}: ${message}`);
  process.exit(2);
};

/**
 * Resolve one live run from argv. Exit-2 contract preserved per mode:
 * server-or-default accepts `--server <url>` or a model file (bundled
 * default); embedded-default takes a model file (bundled default);
 * required takes an explicit `--model` resolved from the repo root.
 */
export function liveRun(
  argv: readonly string[],
  { tool, mode, reportName }: LiveRunOptions
): LiveRun {
  const server = mode === 'server-or-default' ? flagArg(argv, '--server') : undefined;
  const modelArg = flagArg(argv, '--model');
  let model: string;
  if (mode === 'required') {
    model = resolve(ROOT, modelArg ?? fail(tool, 'pass --model <gguf>'));
    if (!existsSync(model)) fail(tool, `model not found: ${model}`);
  } else {
    model = modelArg ?? DEFAULT_MODEL;
    if (!server && !existsSync(model)) {
      fail(
        tool,
        `model not found: ${model} (${mode === 'server-or-default' ? 'pass --model <gguf> or --server <url>' : 'pass --model <gguf>'})`
      );
    }
  }
  const label = server
    ? 'server'
    : (model
        .split('/')
        .pop()
        ?.replace(/\.gguf$/, '') ?? 'model');
  const out = flagArg(argv, '--out') ?? join(ROOT, 'benchmarks', reportName(label));
  return { server, model, label, out, env: modelEnv(server, model) };
}

/** Write a JSON report (parent mkdir -p, trailing newline — the benchmark house format). */
export function writeJsonReport(out: string, value: unknown): void {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(value, null, 2)}\n`);
}
