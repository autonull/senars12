/**
 * Cache-root override (TODO21 Batch 10): `cachePath` honours
 * `SENARS_CACHE_DIR` so a spawned bot run can be pointed at a private
 * cache tree (per-run state isolation in the observe executor) instead of
 * the shared repo `.cache` every sequential battery item contaminates.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { CACHE_DIR, cachePath } from '@senars/config/paths';

const saved = process.env.SENARS_CACHE_DIR;
afterEach(() => {
  if (saved === undefined) delete process.env.SENARS_CACHE_DIR;
  else process.env.SENARS_CACHE_DIR = saved;
});

describe('cachePath', () => {
  it('defaults under the repo .cache tree', () => {
    delete process.env.SENARS_CACHE_DIR;
    expect(CACHE_DIR).toBe('.cache');
    expect(cachePath('nar-state')).toBe('.cache/nar-state');
    expect(cachePath('episodes')).toBe('.cache/episodes');
  });

  it('honours SENARS_CACHE_DIR when set', () => {
    process.env.SENARS_CACHE_DIR = '/tmp/opencode/isolated-cache';
    expect(cachePath('nar-state')).toBe('/tmp/opencode/isolated-cache/nar-state');
  });
});
