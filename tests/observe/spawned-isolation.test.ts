/**
 * Spawned bot-run state isolation (TODO21 Batch 10): sequential battery
 * items spawned `senars bot` in the repo cwd against one shared
 * `.cache/nar-state` + episodes tree, so an earlier item's premises
 * (wug/zib deduction) steered a later item's narration (S102 live
 * evidence). The executor now points bot-repl children at per-run cache
 * and episodes dirs inside the run's bundle; cwd stays the repo root
 * (`.models` discovery unaffected) and explicit program/opts env wins.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { childEnv } from '@senars/observe/run';

const program = (surface: string, env: Record<string, string> = {}) =>
  ({ surface, env }) as never;

describe('spawned childEnv isolation', () => {
  it('bot-repl with a bundleDir gets per-run cache + episodes paths', () => {
    const env = childEnv({ bundleDir: '/tmp/bundle-1' }, program('bot-repl'));
    expect(env.SENARS_CACHE_DIR).toBe(join('/tmp/bundle-1', 'cache'));
    expect(env.EPISODIC_MEMORY_PATH).toBe(join('/tmp/bundle-1', 'episodes'));
  });

  it('explicit program env wins over isolation defaults', () => {
    const env = childEnv(
      { bundleDir: '/tmp/bundle-1' },
      program('bot-repl', { EPISODIC_MEMORY_PATH: '/elsewhere/episodes' })
    );
    expect(env.EPISODIC_MEMORY_PATH).toBe('/elsewhere/episodes');
    expect(env.SENARS_CACHE_DIR).toBe(join('/tmp/bundle-1', 'cache'));
  });

  it('explicit opts env wins over isolation defaults', () => {
    const env = childEnv(
      { bundleDir: '/tmp/bundle-1', env: { SENARS_CACHE_DIR: '/opt/cache' } },
      program('bot-repl')
    );
    expect(env.SENARS_CACHE_DIR).toBe('/opt/cache');
  });

  it('non-bot surfaces are untouched (doctor/memory read the real persisted state)', () => {
    for (const surface of ['cli-oneshot', 'serve-http']) {
      const env = childEnv({ bundleDir: '/tmp/bundle-1' }, program(surface));
      expect(env.SENARS_CACHE_DIR).toBeUndefined();
      expect(env.EPISODIC_MEMORY_PATH).toBe(process.env.EPISODIC_MEMORY_PATH);
    }
  });

  it('bot-repl without bundleDir keeps the ambient environment', () => {
    const env = childEnv({}, program('bot-repl'));
    expect(env.SENARS_CACHE_DIR).toBe(process.env.SENARS_CACHE_DIR);
  });
});
