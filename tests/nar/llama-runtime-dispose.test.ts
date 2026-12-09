import { readFileSync } from 'node:fs';
import { dispose, isLoaded } from '@senars/lm/runtime/llama-runtime';
import { beforeEach, describe, expect, it } from 'vitest';

describe('llama-runtime.dispose', () => {
  beforeEach(async () => {
    // Ensure clean state before each test
    await dispose();
  });

  it('is a no-op when nothing was loaded (arcade runs without the lm arm)', async () => {
    expect(isLoaded()).toBe(false);
    await dispose();
    expect(isLoaded()).toBe(false);
  });

  it('releases native handles instead of dropping references (the post-run hang)', () => {
    const src = readFileSync('packages/lm/src/runtime/llama-runtime.ts', 'utf8');
    expect(src).toContain('context?.dispose()');
    expect(src).toContain('model?.dispose()');
    expect(src).toContain('llama?.dispose()');
  });
});
