/**
 * Verify-lane composition pins (TODO21 area D): the duplicate live legs
 * (realistic-battery live subset, model-benchmark frozen items) run in the
 * full lane only, under the `suites-live` tier — the fast lane sheds them,
 * `pnpm verify:full` keeps them. Pins the tier data the lane filter in
 * `scripts/verify.ts` consumes (`full` tiers are full-lane only).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TEST_TIERS, VITEST_TIERS } from '../../scripts/lib/core/gates.js';

const LIVE_FILES = ['model-benchmark-live.test.ts', 'realistic-battery-live.test.ts'] as const;
const HERMETIC_FILES = ['model-benchmark.test.ts', 'realistic-battery.test.ts'] as const;

describe('verify lanes (TODO21-D)', () => {
  it('suites-live is a full-only tier carrying exactly the live-leg files', () => {
    const vitestTier = VITEST_TIERS.find((t) => t.name === 'suites-live');
    expect(vitestTier?.include).toEqual(['tests/suites-live/**/*.test.ts']);

    const onDisk = readdirSync('tests/suites-live')
      .filter((f) => f.endsWith('.test.ts'))
      .sort();
    expect(onDisk).toEqual([...LIVE_FILES]);

    const tier = TEST_TIERS.find((t) => t.name === 'suites-live');
    expect(tier?.full).toBe(true);
    // The verify.ts predicates, replayed over the same registry data:
    // fast lane = non-bench, non-full tiers; full lane = every tier.
    const fastNames = TEST_TIERS.filter((t) => !t.bench && !t.full).map((t) => t.name);
    expect(fastNames).not.toContain('suites-live');
    expect(fastNames).toContain('suites');
    expect(TEST_TIERS.map((t) => t.name)).toContain('suites-live');
  });

  it('live describes moved out of the hermetic files, which stay in the fast lane', () => {
    for (const f of HERMETIC_FILES) {
      const text = readFileSync(`tests/cli/${f}`, 'utf8');
      expect(text).not.toContain('live subset, integrity only');
      expect(text).not.toContain('(live, frozen items)');
    }
    for (const f of LIVE_FILES) {
      expect(readFileSync(`tests/suites-live/${f}`, 'utf8')).toContain('verify:full');
    }
    // The generated tier config must collect the live files: its own
    // include glob never appears in its exclude list (the suites cli
    // glob would self-exclude files placed under tests/cli).
    const config = readFileSync('vitest.suites-live.config.ts', 'utf8');
    expect(config).toContain(`include: ['tests/suites-live/**/*.test.ts']`);
    expect(config).not.toContain(`'**/tests/suites-live/**/*.test.ts'`);
  });
});
