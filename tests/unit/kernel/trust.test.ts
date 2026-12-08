import { describe, expect, it } from 'vitest';
import { computeTrustProfile } from '../../../src/kernel/trust';

/**
 * Kernel trust composition (TODO15 §1.4/S2b): ceilings come from the table,
 * chains only lower them, unknown kinds earn nothing.
 */
describe('computeTrustProfile', () => {
  const table = { PRIMARY: 0.9, GENERAL: 0.55, LLM_PRIOR: 0.5 };

  it('min collapse takes the weakest kind', () => {
    const profile = computeTrustProfile(
      [
        { kind: 'PRIMARY', originId: 'a' },
        { kind: 'GENERAL', originId: 'b' },
      ],
      table
    );
    expect(profile.perKind).toEqual({ PRIMARY: 0.9, GENERAL: 0.55 });
    expect(profile.ceiling).toBe(0.55);
  });

  it('projection chain ceilings multiply through', () => {
    const profile = computeTrustProfile([{ kind: 'PRIMARY', originId: 'a' }], table, {
      chainCeilings: [0.5, 0.8],
    });
    expect(profile.ceiling).toBeCloseTo(0.36, 10);
  });

  it('unknown kinds and empty refs earn no trust (fail-closed)', () => {
    expect(computeTrustProfile([{ kind: 'MYSTERY', originId: 'a' }], table).ceiling).toBe(0);
    expect(computeTrustProfile([], table).ceiling).toBe(0);
  });

  it('revision collapse folds per-kind values at their ceilings', () => {
    const profile = computeTrustProfile([{ kind: 'PRIMARY', originId: 'a' }], table, {
      collapse: 'revision',
      values: { PRIMARY: { f: 1, c: 1 } },
    });
    expect(profile.ceiling).toBeGreaterThan(0.8);
    expect(profile.ceiling).toBeLessThanOrEqual(0.9);
  });
});
