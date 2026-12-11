#!/usr/bin/env tsx
/**
 * Fetch local GGUF models into `.models/` (gitignored) for the embedded
 * llama.cpp provider. Idempotent: a model already present under its local
 * filename is resolved in place, not re-downloaded.
 *
 * Usage:
 *   pnpm fetch:model                      # Gemma-4-E2B q4_0 (generation default; TODO20 item 1)
 *   pnpm fetch:model --model=qwen         # Qwen3.5-0.8B (embedding/reflex)
 *   pnpm fetch:model --all                # both
 *   pnpm fetch:model --model=<hf:...|https://...> [--name=<file.gguf>]
 *   pnpm fetch:model --validate           # load each fetched model (real check)
 *
 * Resolved paths land in `.models/`, which the runtime auto-discovers
 * (`discoverLocalGguf`, largest file wins); `LM_LLAMACPP_MODEL` overrides.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { resolveModelFile } from 'node-llama-cpp';

const MODELS = {
  qwen: {
    uri: 'hf:ggml-org/Qwen3.5-0.8B-GGUF/Qwen3.5-0.8B-Q4_0.gguf',
    fileName: 'Qwen3.5-0.8B-Q4_0.gguf',
  },
  gemma: {
    uri: 'hf:ggml-org/gemma-4-E2B-it-GGUF/gemma-4-E2B-it-Q4_0.gguf',
    fileName: 'gemma-4-E2B_q4_0-it.gguf',
  },
} as const;

type ModelKey = keyof typeof MODELS;

const args = process.argv.slice(2);
const flag = (name: string): string | undefined =>
  args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const has = (name: string): boolean => args.includes(`--${name}`);

const modelArg = flag('model');
const targets: Array<{ uri: string; fileName: string }> = has('all')
  ? Object.values(MODELS)
  : modelArg && modelArg in MODELS
    ? [MODELS[modelArg as ModelKey]]
    : modelArg
      ? [{ uri: modelArg, fileName: flag('name') ?? basename(modelArg) }]
      : [MODELS.gemma];

const dir = resolve(join(process.cwd(), '.models'));
mkdirSync(dir, { recursive: true });

const resolved: string[] = [];
let failed = false;
for (const { uri, fileName } of targets) {
  const present = existsSync(join(dir, fileName));
  console.log(`${present ? 'present' : 'fetching'} ${fileName} <- ${uri}`);
  try {
    const path = await resolveModelFile(uri, {
      directory: dir,
      fileName,
      download: 'auto',
      verify: true,
      onProgress: ({ downloadedSize, totalSize }) => {
        if (totalSize > 0)
          process.stdout.write(
            `\r  ${((100 * downloadedSize) / totalSize) | 0}% (${downloadedSize}/${totalSize} bytes)  `
          );
      },
    });
    process.stdout.write('\n');
    console.log(`resolved: ${path}`);
    resolved.push(path);
  } catch (error) {
    failed = true;
    console.error(
      `fetch failed for ${uri}: ${error instanceof Error ? error.message : String(error)}`
    );
    console.error(
      'Remedy: check network access to huggingface.co and retry `pnpm fetch:model` — a partial download is re-verified (`verify: true`) and resumed by filename, so re-running is safe. Offline alternative: download the .gguf manually into `.models/` (auto-discovered) or set LM_LLAMACPP_MODEL=<path>.'
    );
  }
}

if (has('validate') && !failed) {
  const { getLlama } = await import('node-llama-cpp');
  for (const modelPath of resolved) {
    console.log(`validate: loading ${modelPath}`);
    const llama = await getLlama({ gpu: 'auto' });
    const model = await llama.loadModel({ modelPath });
    console.log(`validate: ok (${model.trainContextSize} train ctx)`);
    await model.dispose();
    await llama.dispose();
  }
}

console.log(
  `\nLocal models in ${dir} are auto-discovered at runtime; override with LM_LLAMACPP_MODEL=<path>.`
);
process.exit(failed ? 1 : 0);
