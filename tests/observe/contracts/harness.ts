import * as fc from 'fast-check';
import type { z } from 'zod';

/**
 * Contract Test Harness
 *
 * Unified fast-check + Zod harness for property-based testing and contract validation.
 * PBT generates contract counterexamples; Zod validates runtime invariants.
 */

export interface ContractTestResult<T> {
  passed: boolean;
  counterexample?: T;
  error?: string;
}

/**
 * Tests a Zod schema against fast-check arbitrary inputs
 * Returns a counterexample if the schema fails to validate valid data
 */
export function testSchemaContract<T>(
  schema: z.ZodType<T>,
  arbitrary: fc.Arbitrary<T>,
  numRuns = 1000
): ContractTestResult<T> {
  try {
    fc.assert(
      fc.property(arbitrary, (value: T) => {
        const parseResult = schema.safeParse(value);
        if (!parseResult.success) {
          console.log('Schema validation failed:', parseResult.error.format());
          console.log('Value:', JSON.stringify(value, null, 2));
        }
        return parseResult.success;
      }),
      { numRuns, verbose: true }
    );
    return { passed: true, counterexample: undefined };
  } catch (error) {
    return {
      passed: false,
      counterexample: undefined,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Tests round-trip serialization: schema.parse(JSON.stringify(schema.parse(value))) === value
 */
export function testRoundTripContract<T>(
  schema: z.ZodType<T>,
  arbitrary: fc.Arbitrary<T>,
  numRuns = 1000
): ContractTestResult<T> {
  try {
    fc.assert(
      fc.property(arbitrary, (value: T) => {
        const parsed = schema.parse(value);
        const serialized = JSON.stringify(parsed);
        const reparsed = schema.parse(JSON.parse(serialized));
        // Deep equality check
        const equal = JSON.stringify(reparsed) === JSON.stringify(parsed);
        if (!equal) {
          console.log('Round-trip mismatch:');
          console.log('Original parsed:', JSON.stringify(parsed, null, 2));
          console.log('Reparsed:', JSON.stringify(reparsed, null, 2));
        }
        return equal;
      }),
      { numRuns, verbose: true }
    );
    return { passed: true, counterexample: undefined };
  } catch (error) {
    return {
      passed: false,
      counterexample: undefined,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Tests that a schema rejects invalid data (negative testing)
 * The arbitrary should generate INVALID data that the schema should reject.
 */
export function testSchemaRejection<T>(
  schema: z.ZodType<T>,
  invalidArbitrary: fc.Arbitrary<unknown>,
  numRuns = 100
): ContractTestResult<unknown> {
  let foundRejection = false;

  try {
    fc.assert(
      fc.property(invalidArbitrary, (value: unknown) => {
        const parseResult = schema.safeParse(value);
        if (!parseResult.success) {
          foundRejection = true;
          return true; // Expected rejection
        }
        // If we get here, the schema accepted invalid data - this is a failure
        return false;
      }),
      { numRuns, verbose: true }
    );
    return { passed: foundRejection, counterexample: undefined };
  } catch (error) {
    return {
      passed: false,
      counterexample: undefined,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Runs property-based tests with a custom predicate
 */
export function testProperty<T>(
  arbitrary: fc.Arbitrary<T>,
  predicate: (value: T) => boolean,
  numRuns = 1000
): ContractTestResult<T> {
  try {
    fc.assert(
      fc.property(arbitrary, (value: T) => {
        const result = predicate(value);
        if (!result) {
          console.log('Property failed for value:', JSON.stringify(value, null, 2));
        }
        return result;
      }),
      { numRuns, verbose: true }
    );
    return { passed: true, counterexample: undefined };
  } catch (error) {
    return {
      passed: false,
      counterexample: undefined,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Contract test suite runner
 */
export interface ContractSuite {
  name: string;
  tests: Array<{
    name: string;
    fn: () => Promise<ContractTestResult<any>> | ContractTestResult<any>;
  }>;
}

export async function runContractSuite(
  suite: ContractSuite
): Promise<{ passed: number; failed: number; details: string[] }> {
  const details: string[] = [];
  let passed = 0;
  let failed = 0;

  console.log(`\n📋 Running contract suite: ${suite.name}`);

  for (const test of suite.tests) {
    try {
      const result = await test.fn();
      if (result.passed) {
        console.log(`  ✅ ${test.name}`);
        passed++;
        details.push(`✅ ${test.name}`);
      } else {
        console.log(`  ❌ ${test.name}`);
        if (result.counterexample) {
          console.log(`     Counterexample: ${JSON.stringify(result.counterexample)}`);
        }
        if (result.error) {
          console.log(`     Error: ${result.error}`);
        }
        failed++;
        details.push(`❌ ${test.name}: ${result.error || 'counterexample found'}`);
      }
    } catch (error) {
      console.log(`  💥 ${test.name}: ${error instanceof Error ? error.message : String(error)}`);
      failed++;
      details.push(`💥 ${test.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\n${suite.name}: ${passed} passed, ${failed} failed`);
  return { passed, failed, details };
}
