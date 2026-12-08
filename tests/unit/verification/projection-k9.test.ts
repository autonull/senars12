import { describe, expect, it } from 'vitest';
import {
  verifyProjectionNoLaundering,
  type ProjectionRecord,
} from '../../../src/verification/laws/projection-no-laundering';
import { PROJECTION_SPECS, ProjectionSpecSchema } from '../../../src/generated/schemas';
import { VERIFIER_TRUTH_TABLE } from '../../../src/rules/verifier-truth-table';

/**
 * K9 projection-no-laundering law (TODO15 §1.4/S2e): confidence ceiling, kind
 * provenance, and self-evidence independence — plus the genome spec census
 * (6 cross-logic + 16 term specs, every fnName resolvable in the verifier
 * table at its declared arity).
 */
const record = (overrides: Partial<ProjectionRecord> = {}): ProjectionRecord => ({
  specId: 'nal_inheritance_to_implication',
  ceiling: 0.95,
  premises: [{ truth: { f: 1, c: 0.8 } }],
  outputTruth: { f: 1, c: 0.7 },
  inputKinds: ['PRIMARY'],
  outputKinds: ['PRIMARY', 'projection-derived:nal_inheritance_to_implication'],
  claimStampId: 'claim-1',
  supportingStampIds: ['support-1'],
  descendantStampIds: ['descendant-1'],
  ...overrides,
});

describe('K9 projection-no-laundering', () => {
  it('holds for a ceiling-respecting, kind-clean, independent application', () => {
    const result = verifyProjectionNoLaundering([record()]);
    expect(result.holds).toBe(true);
    expect(result.law).toBe('projection_no_laundering');
  });

  it('catches confidence laundering (premise truth returned verbatim under a ceiling)', () => {
    const result = verifyProjectionNoLaundering([record({ outputTruth: { f: 1, c: 0.8 } })]);
    expect(result.holds).toBe(false);
    expect(result.counterexample).toMatchObject({ clause: 'confidence' });
  });

  it('catches invented evidence kinds', () => {
    const result = verifyProjectionNoLaundering([record({ outputKinds: ['shadow'] })]);
    expect(result.holds).toBe(false);
    expect(result.counterexample).toMatchObject({ clause: 'kinds' });
  });

  it('catches self-evidence (supporting stamp descending from the claim)', () => {
    const result = verifyProjectionNoLaundering([
      record({ supportingStampIds: ['descendant-1'], descendantStampIds: ['descendant-1'] }),
    ]);
    expect(result.holds).toBe(false);
    expect(result.counterexample).toMatchObject({ clause: 'independence' });
  });
});

describe('genome projection spec census', () => {
  it('declares 22 specs (6 cross-logic + 16 term), all schema-valid', () => {
    const ids = Object.keys(PROJECTION_SPECS);
    expect(ids).toHaveLength(22);
    for (const [id, spec] of Object.entries(PROJECTION_SPECS)) {
      const parsed = ProjectionSpecSchema.parse(spec);
      expect(parsed.version).toBe(1);
      if (spec.conditionAST.kind === 'arity') {
        const table =
          spec.conditionAST.count === 2
            ? VERIFIER_TRUTH_TABLE.BINARY_TRUTH
            : VERIFIER_TRUTH_TABLE.UNARY_TRUTH;
        expect(table[spec.truthParams.fnName!]).toBeTypeOf('function');
      }
      void id;
    }
    expect(PROJECTION_SPECS.nal_inheritance_to_implication?.truthParams.ceiling).toBe(0.95);
    expect(PROJECTION_SPECS['proj-deduction']?.truthParams.fnName).toBe('deduction');
  });
});
