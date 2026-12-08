import { describe, expect, it } from 'vitest';
import { computeTrustProfile, reviseEvidenceVector } from '../../../src/kernel/trust';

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

/**
 * EvidenceVector (TODO15 §1.4/S2b): revision is within-kind only — one kind's
 * evidence never moves another kind's slot; kinds combine only at collapse.
 */
describe('EvidenceVector', () => {
  it('seeds an absent kind and revises within the kind', () => {
    const seeded = reviseEvidenceVector({}, 'shadow', { f: 1, c: 0.5 });
    expect(seeded).toEqual({ shadow: { f: 1, c: 0.5 } });
    const revised = reviseEvidenceVector(seeded, 'shadow', { f: 1, c: 0.5 });
    expect(revised.shadow!.c).toBeGreaterThan(0.5);
    expect(seeded.shadow!.c).toBe(0.5); // immutable: input untouched
  });

  it('never moves another kind when revising', () => {
    const vector = { shadow: { f: 1, c: 0.5 }, field: { f: 0.2, c: 0.4 } };
    const next = reviseEvidenceVector(vector, 'shadow', { f: 0, c: 0.9 });
    expect(next.field).toEqual({ f: 0.2, c: 0.4 });
    expect(next.shadow).not.toEqual(vector.shadow);
  });

  it('collapses through computeTrustProfile revision at kind ceilings', () => {
    const vector = reviseEvidenceVector({}, 'shadow', { f: 1, c: 1 });
    const profile = computeTrustProfile([{ kind: 'shadow', originId: 'run-1' }], { shadow: 0.5 }, {
      collapse: 'revision',
      values: vector,
    });
    expect(profile.ceiling).toBeGreaterThan(0);
    expect(profile.ceiling).toBeLessThanOrEqual(0.5);
  });
});
