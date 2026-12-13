/**
 * Shared local-model fetch catalogue (TODO21 area H, Batch 8): the one
 * catalogue `pnpm fetch:model`, `senars setup --fetch`, and
 * `senars model pull --provider llamacpp-embedded` all resolve through.
 * Present files resolve in place — a clean-machine setup retry is idempotent
 * and never re-downloads.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCAL_MODEL,
  LOCAL_MODEL_CATALOGUE,
  fetchLocalModel,
  resolveLocalModelTargets,
} from '@senars/lm/providers/model-fetch';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('resolveLocalModelTargets', () => {
  it('defaults to the Gemma generation model', () => {
    expect(DEFAULT_LOCAL_MODEL).toBe('gemma');
    expect(resolveLocalModelTargets()).toEqual([LOCAL_MODEL_CATALOGUE.gemma]);
    expect(resolveLocalModelTargets(undefined)).toEqual([LOCAL_MODEL_CATALOGUE.gemma]);
  });

  it('resolves qwen and all', () => {
    expect(resolveLocalModelTargets('qwen')).toEqual([LOCAL_MODEL_CATALOGUE.qwen]);
    expect(resolveLocalModelTargets('all')).toEqual([
      LOCAL_MODEL_CATALOGUE.gemma,
      LOCAL_MODEL_CATALOGUE.qwen,
    ]);
  });

  it('passes an explicit uri through with its basename as the file name', () => {
    expect(resolveLocalModelTargets('hf:ggml-org/X-GGUF/x-Q4_0.gguf')).toEqual([
      { uri: 'hf:ggml-org/X-GGUF/x-Q4_0.gguf', fileName: 'x-Q4_0.gguf' },
    ]);
    expect(resolveLocalModelTargets('https://example.invalid/y.gguf')).toEqual([
      { uri: 'https://example.invalid/y.gguf', fileName: 'y.gguf' },
    ]);
  });
});

describe('fetchLocalModel', () => {
  it('a model already present under its file name resolves in place, offline-safe', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'senars-models-'));
    dirs.push(dir);
    mkdirSync(dir, { recursive: true });
    const target = LOCAL_MODEL_CATALOGUE.qwen;
    const path = join(dir, target.fileName);
    writeFileSync(path, 'fake-gguf');
    await expect(fetchLocalModel(target, { dir })).resolves.toBe(path);
  });
});
