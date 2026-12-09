import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverLocalGguf, embeddedLlamaConfigured } from '@senars/lm/env-config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const cleanup: string[] = [];
const previousEnv = process.env.LM_LLAMACPP_MODEL;
const previousDiscovery = process.env.SENARS_DISABLE_MODEL_DISCOVERY;

beforeEach(() => {
  // Vitest base config disables ambient discovery for hermetic tiers;
  // these tests exercise discovery itself, so clear it per-test.
  delete process.env.SENARS_DISABLE_MODEL_DISCOVERY;
});

afterEach(() => {
  if (previousEnv === undefined) delete process.env.LM_LLAMACPP_MODEL;
  else process.env.LM_LLAMACPP_MODEL = previousEnv;
  if (previousDiscovery === undefined) delete process.env.SENARS_DISABLE_MODEL_DISCOVERY;
  else process.env.SENARS_DISABLE_MODEL_DISCOVERY = previousDiscovery;
  for (const dir of cleanup.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const tempModels = (files: Record<string, number>): string => {
  const dir = mkdtempSync(join(tmpdir(), 'senars-models-'));
  cleanup.push(dir);
  for (const [name, bytes] of Object.entries(files))
    writeFileSync(join(dir, name), Buffer.alloc(bytes));
  return dir;
};

describe('discoverLocalGguf', () => {
  it('picks the largest .gguf, ignoring other files', () => {
    const dir = tempModels({ 'small.gguf': 2, 'big.gguf': 9, 'notes.txt': 99 });
    expect(discoverLocalGguf(dir)).toBe(join(dir, 'big.gguf'));
  });

  it('breaks size ties by name', () => {
    const dir = tempModels({ 'b.gguf': 4, 'a.gguf': 4 });
    expect(discoverLocalGguf(dir)).toBe(join(dir, 'a.gguf'));
  });

  it('returns undefined for a missing or gguf-less directory', () => {
    expect(discoverLocalGguf(join(tmpdir(), 'senars-no-such-dir-xyz'))).toBeUndefined();
    expect(discoverLocalGguf(tempModels({ 'readme.md': 3 }))).toBeUndefined();
  });

  it('returns undefined when discovery is disabled via env (hermetic tiers)', () => {
    const dir = tempModels({ 'big.gguf': 9 });
    process.env.SENARS_DISABLE_MODEL_DISCOVERY = '1';
    expect(discoverLocalGguf(dir)).toBeUndefined();
  });

  it('embeddedLlamaConfigured honors an explicit LM_LLAMACPP_MODEL path', () => {
    const dir = tempModels({ 'local.gguf': 8 });
    process.env.LM_LLAMACPP_MODEL = join(dir, 'local.gguf');
    expect(embeddedLlamaConfigured()).toBe(true);
  });
});
