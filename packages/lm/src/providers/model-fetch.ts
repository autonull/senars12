/**
 * Shared local-model fetch catalogue (TODO21 area H) — the one catalogue
 * `pnpm fetch:model` (dev script), `senars setup --fetch` (guided first
 * run), and `senars model pull --provider llamacpp-embedded` resolve
 * through. Files land in `<cwd>/.models/` (gitignored), which the embedded
 * runtime auto-discovers (`discoverLocalGguf`); a model already present
 * under its file name resolves in place, so a setup retry is idempotent
 * and never re-downloads.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { resolveModelFile } from 'node-llama-cpp';

/** One downloadable local GGUF: source uri + the file name it lands under. */
export interface LocalModelTarget {
  readonly uri: string;
  readonly fileName: string;
}

/** The bundled catalogue: Gemma is the generation default, Qwen the small reflex/embedding model. */
export const LOCAL_MODEL_CATALOGUE = {
  gemma: {
    uri: 'hf:ggml-org/gemma-4-E2B-it-GGUF/gemma-4-E2B-it-Q4_0.gguf',
    fileName: 'gemma-4-E2B_q4_0-it.gguf',
  },
  qwen: {
    uri: 'hf:ggml-org/Qwen3.5-0.8B-GGUF/Qwen3.5-0.8B-Q4_0.gguf',
    fileName: 'Qwen3.5-0.8B-Q4_0.gguf',
  },
} as const satisfies Record<string, LocalModelTarget>;

export type LocalModelKey = keyof typeof LOCAL_MODEL_CATALOGUE;

/** The generation default a bare model request — none named — resolves to. */
export const DEFAULT_LOCAL_MODEL: LocalModelKey = 'gemma';

/**
 * Resolve a fetch request to catalogue targets: `undefined` → the default,
 * a catalogue key → that model, `'all'` → the whole catalogue, anything
 * else is an explicit uri (`hf:…` / `https://…`) fetched under its basename.
 */
export function resolveLocalModelTargets(request?: string): LocalModelTarget[] {
  if (request === undefined) return [LOCAL_MODEL_CATALOGUE[DEFAULT_LOCAL_MODEL]];
  if (request === 'all') return Object.values(LOCAL_MODEL_CATALOGUE);
  if (request in LOCAL_MODEL_CATALOGUE)
    return [LOCAL_MODEL_CATALOGUE[request as LocalModelKey]];
  return [{ uri: request, fileName: basename(request) }];
}

/** Fetch one target into the local-models directory, resolving in place when present. */
export async function fetchLocalModel(
  target: LocalModelTarget,
  options: {
    readonly dir?: string;
    readonly onProgress?: (info: { downloadedSize: number; totalSize: number }) => void;
  } = {}
): Promise<string> {
  const dir = resolve(options.dir ?? join(process.cwd(), '.models'));
  mkdirSync(dir, { recursive: true });
  const present = join(dir, target.fileName);
  if (existsSync(present)) return present;
  return resolveModelFile(target.uri, {
    directory: dir,
    fileName: target.fileName,
    download: 'auto',
    verify: true,
    ...(options.onProgress ? { onProgress: options.onProgress } : {}),
  });
}

/** Fetch targets sequentially (one GGUF at a time — bandwidth and disk stay bounded). */
export async function fetchLocalModels(
  targets: readonly LocalModelTarget[],
  options?: Parameters<typeof fetchLocalModel>[1]
): Promise<string[]> {
  const resolved: string[] = [];
  for (const target of targets) resolved.push(await fetchLocalModel(target, options));
  return resolved;
}
