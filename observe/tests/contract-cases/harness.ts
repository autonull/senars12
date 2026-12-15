import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';

/**
 * Contract Test Harness
 *
 * Unified property-based + contract testing for observe system.
 * Uses fast-check for PBT and Zod for contract validation.
 */

export interface ContractTestOptions<T> {
  /** Zod schema for the contract */
  schema: z.ZodSchema<T>;
  /** fast-check arbitrary for generating test values */
  arbitrary: fc.Arbitrary<T>;
  /** Number of test cases to generate */
  numRuns?: number;
  /** Custom validation function */
  validate?: (value: T) => boolean | Promise<boolean>;
}

/**
 * Run contract tests for a schema
 */
export function runContractTests<T>(name: string, options: ContractTestOptions<T>): void {
  const { schema, arbitrary, numRuns = 100, validate } = options;
  const isEnumSchema =
    name.includes('Kind') ||
    name.includes('Severity') ||
    name.includes('Overall') ||
    name.includes('Tier');

  describe(`Contract: ${name}`, () => {
    it('validates all generated values against schema', () => {
      fc.assert(
        fc.property(arbitrary, (value: T) => {
          const result = schema.safeParse(value);
          expect(result.success).toBe(true);
          if (!result.success) {
            console.error(`Schema validation failed for ${name}:`, result.error.flatten());
          }
          return result.success;
        }),
        { numRuns }
      );
    });

    // Skip "rejects invalid values" for enum schemas since they're tested in specific validations
    if (!isEnumSchema) {
      it('rejects clearly invalid values', () => {
        // Generate clearly invalid values that should never pass
        const invalidArbitrary = fc.oneof(
          fc.record({}, { withDeletedKeys: true }),
          fc.string({ minLength: 1 }).map((s) => s + 'invalid'),
          fc.boolean(),
          fc.constant(null),
          fc.array(fc.anything(), { minLength: 1 })
        );

        fc.assert(
          fc.property(invalidArbitrary, (value: unknown) => {
            const result = schema.safeParse(value);
            // Should fail for these clearly invalid values
            return !result.success;
          }),
          { numRuns: 20 }
        );
      });
    }

    if (validate) {
      it('passes custom validation', () => {
        fc.assert(
          fc.property(arbitrary, async (value: T) => {
            const valid = await validate(value);
            expect(valid).toBe(true);
            return valid;
          }),
          { numRuns }
        );
      });
    }
  });
}

/**
 * Test round-trip serialization (JSON parse/stringify)
 */
export function runRoundTripTests<T>(name: string, options: ContractTestOptions<T>): void {
  const { schema, arbitrary, numRuns = 100 } = options;

  describe(`Round-trip: ${name}`, () => {
    it('survives JSON round-trip', () => {
      fc.assert(
        fc.property(arbitrary, (value: T) => {
          const parsed = schema.parse(value);
          const json = JSON.stringify(parsed);
          // JSON.stringify converts NaN to null, so we need to handle that
          const reparsed = JSON.parse(json);
          const validated = schema.parse(reparsed);
          // Deep equality check for objects - use a custom comparison that handles NaN
          return (
            JSON.stringify(parsed, (key, val) =>
              typeof val === 'number' && isNaN(val) ? 'NaN' : val
            ) ===
            JSON.stringify(validated, (key, val) =>
              typeof val === 'number' && isNaN(val) ? 'NaN' : val
            )
          );
        }),
        { numRuns }
      );
    });
  });
}

/**
 * Test schema migration up/down
 */
export interface MigrationTestCase<T> {
  fromVersion: number;
  toVersion: number;
  up: (value: T) => T;
  down: (value: T) => T;
  arbitrary: fc.Arbitrary<T>;
}

export function runMigrationTests<T>(name: string, cases: MigrationTestCase<T>[]): void {
  describe(`Migration: ${name}`, () => {
    for (const { fromVersion, toVersion, up, down, arbitrary } of cases) {
      it(`migrates v${fromVersion} -> v${toVersion} -> v${fromVersion} (round-trip)`, () => {
        fc.assert(
          fc.property(arbitrary, (value: T) => {
            const migrated = up(value);
            const rolledBack = down(migrated);
            // Should be equivalent after round-trip
            return JSON.stringify(value) === JSON.stringify(rolledBack);
          }),
          { numRuns: 50 }
        );
      });
    }
  });
}

/**
 * Arbitrary generators for common observe types
 * Base arbitraries defined first to avoid circular references
 */
const findingKindArbitrary = fc.oneof(
  fc.constant('wrong-output'),
  fc.constant('loop'),
  fc.constant('stalled'),
  fc.constant('broken-ui'),
  fc.constant('narration-divergence'),
  fc.constant('unmet-expectation')
);

const findingSeverityArbitrary = fc.oneof(
  fc.constant('info'),
  fc.constant('warn'),
  fc.constant('fail'),
  fc.constant('uncertain')
);

const checkKindArbitrary = fc.oneof(
  fc.constant('validator'),
  fc.constant('literal'),
  fc.constant('stall'),
  fc.constant('ui'),
  fc.constant('budget')
);

const verdictOverallArbitrary = fc.oneof(
  fc.constant('pass'),
  fc.constant('warn'),
  fc.constant('fail'),
  fc.constant('uncertain')
);

const riskTierArbitrary = fc.oneof(fc.constant('low'), fc.constant('medium'), fc.constant('high'));

const ulidArbitrary = fc
  .string({ minLength: 26, maxLength: 26 })
  .map((s) => s.replace(/[^0-9A-Z]/g, 'A'));

const timestampArbitrary = fc.integer({ min: 0, max: Date.now() + 86400000 });

const evidenceRefArbitrary = fc.record({
  type: fc.oneof(
    fc.constant('frame'),
    fc.constant('cast'),
    fc.constant('event'),
    fc.constant('mark')
  ),
  id: fc.string({ minLength: 1, maxLength: 50 }),
  timestamp: fc.integer({ min: 0, max: Date.now() }),
  description: fc.option(fc.string({ minLength: 0, maxLength: 200 }), { nil: undefined }),
});

const findingArbitrary = fc.record({
  id: fc.string({ minLength: 1, maxLength: 50 }),
  signature: fc.string({ minLength: 1, maxLength: 100 }),
  kind: findingKindArbitrary,
  severity: findingSeverityArbitrary,
  claim: fc.string({ minLength: 1, maxLength: 500 }),
  evidence: fc.array(evidenceRefArbitrary, { minLength: 0, maxLength: 5 }),
  markId: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
  expectationId: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
  owner: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
  repairHint: fc.option(fc.string({ minLength: 1, maxLength: 200 }), { nil: undefined }),
});

const checkResultArbitrary = fc.record({
  checkId: fc.string({ minLength: 1, maxLength: 100 }),
  kind: checkKindArbitrary,
  passed: fc.boolean(),
  score: fc.float({ min: 0, max: 1, noDefaultInfinity: true, noNaN: true }),
  details: fc.string({ minLength: 1, maxLength: 500 }),
  expectationId: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
});

const verdictArbitrary = fc.record({
  runId: ulidArbitrary,
  programId: fc.string({ minLength: 1, maxLength: 50 }),
  overall: verdictOverallArbitrary,
  perception: fc.oneof(fc.constant('text'), fc.constant('vlm'), fc.constant('unavailable')),
  findings: fc.array(findingArbitrary, { minLength: 0, maxLength: 10 }),
});

const repairTaskArbitrary = fc.record({
  taskId: ulidArbitrary,
  baselineRunId: ulidArbitrary,
  baselineGitSha: fc.string({ minLength: 40, maxLength: 40 }).map((s) => 'a'.repeat(40)),
  program: fc.record({ name: fc.string({ minLength: 1, maxLength: 50 }) }),
  seed: fc.string({ minLength: 1, maxLength: 50 }),
  lane: fc.oneof(fc.constant('hermetic'), fc.constant('live')),
  repro: fc.string({ minLength: 1, maxLength: 500 }),
  findings: fc.array(findingArbitrary, { minLength: 0, maxLength: 10 }),
  checks: fc.array(checkResultArbitrary, { minLength: 0, maxLength: 10 }),
  evidenceIndex: fc.dictionary(fc.string(), fc.array(evidenceRefArbitrary)),
  firstDivergentMark: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
  hint: fc.record({
    owner: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
    hypothesis: fc.option(fc.string({ minLength: 1, maxLength: 500 }), { nil: undefined }),
  }),
  acceptance: fc.record({
    resolve: fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 0, maxLength: 5 }),
    noNewFindingsAtOrAbove: fc.constant('warn'),
    checksMustPass: fc.constant(true),
    maxDurationMs: fc.integer({ min: 1000, max: 300000 }),
  }),
  doNotEdit: fc.array(fc.string({ minLength: 1, maxLength: 100 }), { minLength: 0, maxLength: 5 }),
  riskTier: riskTierArbitrary,
  suggestedPatches: fc.option(
    fc.array(
      fc.record({
        proposalId: ulidArbitrary,
        patchRef: fc.string({ minLength: 1, maxLength: 50 }),
        baseCommit: fc.string({ minLength: 40, maxLength: 40 }).map((s) => 'a'.repeat(40)),
        patchDiff: fc.string({ minLength: 1, maxLength: 200 }),
        ciResults: fc.record({
          test: fc.boolean(),
          typecheck: fc.boolean(),
          lint: fc.boolean(),
          durationMs: fc.integer({ min: 0, max: 10000 }),
        }),
        riskSelfAssessment: fc.oneof(
          fc.constant('LOW'),
          fc.constant('MEDIUM'),
          fc.constant('HIGH')
        ),
        affectedComponents: fc.array(
          fc.oneof(
            fc.constant('approval-logic'),
            fc.constant('sandbox-config'),
            fc.constant('reward-functions'),
            fc.constant('autonomy-mode'),
            fc.constant('kernel-gates'),
            fc.constant('cognitive-params'),
            fc.constant('tools'),
            fc.constant('rules'),
            fc.constant('memory'),
            fc.constant('other')
          ),
          { minLength: 1, maxLength: 3 }
        ),
        affectedFiles: fc.array(fc.string({ minLength: 1, maxLength: 100 }), {
          minLength: 1,
          maxLength: 5,
        }),
        linesAdded: fc.integer({ min: 0, max: 100 }),
        linesRemoved: fc.integer({ min: 0, max: 100 }),
        coverageDelta: fc.option(fc.float({ min: -1, max: 1, noNaN: true }), { nil: undefined }),
        rationale: fc.string({ minLength: 1, maxLength: 500 }),
        timestamp: fc.integer({ min: 0, max: Date.now() }),
        agentSignature: fc.string({ minLength: 1, maxLength: 50 }),
        correlationId: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
      }),
      { minLength: 0, maxLength: 3 }
    ),
    { nil: undefined }
  ),
});

export const observeArbitraries = {
  findingKind: findingKindArbitrary,
  findingSeverity: findingSeverityArbitrary,
  checkKind: checkKindArbitrary,
  verdictOverall: verdictOverallArbitrary,
  riskTier: riskTierArbitrary,
  ulid: ulidArbitrary,
  timestamp: timestampArbitrary,
  evidenceRef: evidenceRefArbitrary,
  finding: findingArbitrary,
  checkResult: checkResultArbitrary,
  verdict: verdictArbitrary,
  repairTask: repairTaskArbitrary,
};

/**
 * Helper to create a test that validates a Zod schema with fast-check
 */
export function createContractTest<T>(
  name: string,
  schema: z.ZodSchema<T>,
  arbitrary: fc.Arbitrary<T>,
  numRuns = 100
): void {
  runContractTests(name, { schema, arbitrary, numRuns });
  runRoundTripTests(name, { schema, arbitrary, numRuns });
}

/**
 * Assert that a value matches a schema (for use in tests)
 */
export function assertSchema<T>(schema: z.ZodSchema<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Schema validation failed: ${result.error.message}`);
  }
  return result.data;
}
