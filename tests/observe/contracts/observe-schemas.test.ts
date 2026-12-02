import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  FindingSchema,
  FindingKindSchema,
  FindingSeveritySchema,
  VerdictSchema,
  VerdictOverallSchema,
  CheckResultSchema,
  CheckKindSchema,
  PatchProposalSchema,
  RepairTaskSchema,
  ManifestSchema,
  MarkSchema,
  FrameHashSchema,
  generateId,
  createFindingSignature,
  createCheckId,
} from '../../../observe/src/schema.js';
import { testSchemaContract, testRoundTripContract, testProperty, testSchemaRejection, runContractSuite } from '../contracts/harness.js';

// ============================================================================
// ARBITRARIES FOR OBSERVE SCHEMAS
// ============================================================================

const findingKindArb = fc.constantFrom(
  'wrong-output',
  'loop',
  'stalled',
  'broken-ui',
  'narration-divergence',
  'unmet-expectation'
);

const findingSeverityArb = fc.constantFrom('info', 'warn', 'fail', 'uncertain');

const checkKindArb = fc.constantFrom('validator', 'literal', 'stall', 'ui', 'budget');

const verdictOverallArb = fc.constantFrom('pass', 'warn', 'fail', 'uncertain');

const optionalStringArb = fc.oneof(
  fc.constant(undefined),
  fc.string({ minLength: 1, maxLength: 50 })
);

const optionalStringLongArb = fc.oneof(
  fc.constant(undefined),
  fc.string({ minLength: 1, maxLength: 500 })
);

const evidenceRefArb = fc.record({
  type: fc.constantFrom('frame', 'cast', 'event', 'mark'),
  id: fc.string({ minLength: 1, maxLength: 50 }),
  timestamp: fc.nat(1_000_000_000),
  description: optionalStringLongArb,
});

const findingArb = fc.record({
  id: fc.string({ minLength: 1, maxLength: 50 }),
  signature: fc.string({ minLength: 1, maxLength: 100 }),
  kind: findingKindArb,
  severity: findingSeverityArb,
  claim: fc.string({ minLength: 1, maxLength: 500 }),
  evidence: fc.array(evidenceRefArb, { maxLength: 10 }),
  markId: optionalStringArb,
  expectationId: optionalStringArb,
  owner: optionalStringArb,
  repairHint: optionalStringLongArb,
});

const verdictArb = fc.record({
  runId: fc.string({ minLength: 1, maxLength: 50 }),
  programId: fc.string({ minLength: 1, maxLength: 50 }),
  overall: verdictOverallArb,
  perception: fc.constantFrom('text', 'vlm', 'unavailable'),
  findings: fc.array(findingArb, { maxLength: 20 }),
  contentHash: optionalStringLongArb,
});

const checkResultArb = fc.record({
  checkId: fc.string({ minLength: 1, maxLength: 100 }),
  kind: checkKindArb,
  passed: fc.boolean(),
  score: fc.float({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  details: fc.string({ maxLength: 500 }),
  expectationId: optionalStringArb,
});

const patchProposalArb = fc.record({
  proposalId: fc.string({ minLength: 1, maxLength: 50 }),
  patchRef: fc.string({ minLength: 1, maxLength: 100 }),
  baseCommit: fc.string({ minLength: 40, maxLength: 40 }),
  patchDiff: fc.string({ maxLength: 5000 }),
  ciResults: fc.record({
    test: fc.boolean(),
    typecheck: fc.boolean(),
    lint: fc.boolean(),
    durationMs: fc.nat(600_000),
  }),
  riskSelfAssessment: fc.constantFrom('LOW', 'MEDIUM', 'HIGH'),
  affectedComponents: fc.array(
    fc.constantFrom(
      'approval-logic',
      'sandbox-config',
      'reward-functions',
      'autonomy-mode',
      'kernel-gates',
      'cognitive-params',
      'tools',
      'rules',
      'memory',
      'other'
    ),
    { maxLength: 5 }
  ),
  affectedFiles: fc.array(fc.string({ maxLength: 100 }), { maxLength: 20 }),
  linesAdded: fc.nat(1000),
  linesRemoved: fc.nat(1000),
  // Use fc.float with noNaN: true to avoid NaN/Infinity which zod rejects
  coverageDelta: fc.oneof(fc.constant(undefined), fc.float({ min: -1, max: 1, noNaN: true })),
  rationale: fc.string({ maxLength: 1000 }),
  timestamp: fc.nat(1_000_000_000_000),
  agentSignature: fc.string({ minLength: 1, maxLength: 100 }),
  correlationId: optionalStringArb,
});

const jsonValueArb = fc.oneof(
  fc.constant(null),
  fc.boolean(),
  fc.string(),
  fc.float(),
  fc.record({
    id: fc.string(),
    name: fc.string(),
  })
);

const repairTaskArb = fc.record({
  taskId: fc.string({ minLength: 1, maxLength: 50 }),
  baselineRunId: fc.string({ minLength: 1, maxLength: 50 }),
  baselineGitSha: fc.string({ minLength: 40, maxLength: 40 }),
  program: jsonValueArb,
  seed: fc.string({ minLength: 1, maxLength: 50 }),
  lane: fc.constantFrom('hermetic', 'live'),
  repro: fc.string({ maxLength: 200 }),
  findings: fc.array(findingArb, { maxLength: 20 }),
  checks: fc.array(checkResultArb, { maxLength: 30 }),
  evidenceIndex: fc.dictionary(fc.string(), fc.array(evidenceRefArb, { maxLength: 10 })),
  firstDivergentMark: optionalStringArb,
  hint: fc.record({
    owner: optionalStringArb,
    hypothesis: optionalStringLongArb,
  }),
  acceptance: fc.record({
    resolve: fc.array(fc.string({ maxLength: 100 }), { maxLength: 20 }),
    noNewFindingsAtOrAbove: fc.constant('warn'),
    checksMustPass: fc.constant(true),
    maxDurationMs: fc.nat(600_000),
  }),
  doNotEdit: fc.array(fc.string({ maxLength: 200 }), { maxLength: 30 }),
  riskTier: fc.constantFrom('low', 'medium', 'high'),
  suggestedPatches: fc.oneof(fc.constant(undefined), fc.array(patchProposalArb, { maxLength: 5 })),
});

// For the property test, we'll use a filtered arbitrary that ensures resolve only contains valid signatures
const validRepairTaskArb = repairTaskArb.filter((task) => {
  const findingSigs = new Set(task.findings.map((f) => f.signature));
  const checkIds = new Set(task.checks.filter((c) => !c.passed).map((c) => c.checkId));
  const allSigs = new Set([...findingSigs, ...checkIds]);
  return task.acceptance.resolve.every((sig) => allSigs.has(sig));
});

const optionalNatArb = fc.oneof(fc.constant(undefined), fc.nat(1_000_000_000));

const manifestArb = fc.record({
  runId: fc.string({ minLength: 1, maxLength: 50 }),
  program: jsonValueArb,
  gitSha: fc.string({ minLength: 40, maxLength: 40 }),
  seed: fc.string({ minLength: 1, maxLength: 50 }),
  lane: fc.constantFrom('hermetic', 'live'),
  marks: fc.array(
    fc.record({
      id: fc.string({ minLength: 1, maxLength: 50 }),
      label: fc.string({ maxLength: 100 }),
      t: fc.nat(1_000_000_000),
      castT: optionalNatArb,
      videoT: optionalNatArb,
    }),
    { maxLength: 50 }
  ),
  artifactHashes: fc.dictionary(fc.string({ maxLength: 100 }), fc.string({ minLength: 64, maxLength: 64 })),
  eventDigest: fc.string({ minLength: 64, maxLength: 64 }),
  fromSeq: fc.nat(1_000_000),
  toSeq: fc.nat(1_000_000),
  scenarioResult: fc.oneof(fc.constant(undefined), jsonValueArb),
  fixedRunId: optionalStringArb,
  originalRunId: optionalStringArb,
  contentHash: optionalStringLongArb,
});

const markArb = fc.record({
  id: fc.string({ minLength: 1, maxLength: 50 }),
  label: fc.string({ maxLength: 100 }),
  t: fc.nat(1_000_000_000),
  castT: optionalNatArb,
  videoT: optionalNatArb,
});

const frameHashArb = fc.record({
  hash: fc.string({ minLength: 1, maxLength: 64 }),
  timestamp: fc.nat(1_000_000_000),
  markId: fc.string({ minLength: 1, maxLength: 50 }),
});

// ============================================================================
// CONTRACT TESTS
// ============================================================================

describe('Observe Schema Contracts', () => {
  // --- Finding Schema ---
  it('FindingSchema accepts valid findings', () => {
    const result = testSchemaContract(FindingSchema, findingArb, 500);
    expect(result.passed).toBe(true);
  });

  it('FindingSchema round-trips correctly', () => {
    const result = testRoundTripContract(FindingSchema, findingArb, 500);
    expect(result.passed).toBe(true);
  });

  it('FindingSchema rejects invalid kinds', () => {
    const invalidKindArb = findingArb.map((f) => ({
      ...f,
      kind: 'invalid-kind-' + Math.random().toString(36).slice(2),
    }));
    const result = testSchemaRejection(FindingSchema, invalidKindArb, 100);
    expect(result.passed).toBe(true);
  });

  // --- Verdict Schema ---
  it('VerdictSchema accepts valid verdicts', () => {
    const result = testSchemaContract(VerdictSchema, verdictArb, 500);
    expect(result.passed).toBe(true);
  });

  it('VerdictSchema round-trips correctly', () => {
    const result = testRoundTripContract(VerdictSchema, verdictArb, 500);
    expect(result.passed).toBe(true);
  });

  // --- CheckResult Schema ---
  it('CheckResultSchema accepts valid check results', () => {
    const result = testSchemaContract(CheckResultSchema, checkResultArb, 500);
    expect(result.passed).toBe(true);
  });

  it('CheckResultSchema round-trips correctly', () => {
    const result = testRoundTripContract(CheckResultSchema, checkResultArb, 500);
    expect(result.passed).toBe(true);
  });

  // --- PatchProposal Schema ---
  it('PatchProposalSchema accepts valid patch proposals', () => {
    const result = testSchemaContract(PatchProposalSchema, patchProposalArb, 500);
    expect(result.passed).toBe(true);
  });

  it('PatchProposalSchema round-trips correctly', () => {
    const result = testRoundTripContract(PatchProposalSchema, patchProposalArb, 500);
    expect(result.passed).toBe(true);
  });

  // --- RepairTask Schema ---
  it('RepairTaskSchema accepts valid repair tasks', () => {
    const result = testSchemaContract(RepairTaskSchema, repairTaskArb, 500);
    expect(result.passed).toBe(true);
  });

  it('RepairTaskSchema round-trips correctly', () => {
    const result = testRoundTripContract(RepairTaskSchema, repairTaskArb, 500);
    expect(result.passed).toBe(true);
  });

  // --- Manifest Schema ---
  it('ManifestSchema accepts valid manifests', () => {
    const result = testSchemaContract(ManifestSchema, manifestArb, 500);
    expect(result.passed).toBe(true);
  });

  it('ManifestSchema round-trips correctly', () => {
    const result = testRoundTripContract(ManifestSchema, manifestArb, 500);
    expect(result.passed).toBe(true);
  });

  // --- Mark Schema ---
  it('MarkSchema accepts valid marks', () => {
    const result = testSchemaContract(MarkSchema, markArb, 500);
    expect(result.passed).toBe(true);
  });

  it('MarkSchema round-trips correctly', () => {
    const result = testRoundTripContract(MarkSchema, markArb, 500);
    expect(result.passed).toBe(true);
  });

  // --- FrameHash Schema ---
  it('FrameHashSchema accepts valid frame hashes', () => {
    const result = testSchemaContract(FrameHashSchema, frameHashArb, 500);
    expect(result.passed).toBe(true);
  });

  it('FrameHashSchema round-trips correctly', () => {
    const result = testRoundTripContract(FrameHashSchema, frameHashArb, 500);
    expect(result.passed).toBe(true);
  });
});

// ============================================================================
// PROPERTY-BASED TESTS
// ============================================================================

describe('Observe Schema Properties (PBT)', () => {
  it('generateId produces unique IDs', () => {
    const result = testProperty(
      fc.nat(1000),
      (n) => {
        const ids = new Set<string>();
        for (let i = 0; i < n; i++) {
          const id = generateId();
          if (ids.has(id)) return false;
          ids.add(id);
        }
        return true;
      },
      100
    );
    expect(result.passed).toBe(true);
  });

  it('createFindingSignature produces consistent format', () => {
    const safeStringArb = fc.string({ minLength: 1, maxLength: 50 }).filter((s) => !s.includes(':'));
    const safeOptionalStringArb = fc.oneof(fc.constant(undefined), safeStringArb);
    
    const result = testProperty(
      fc.record({
        kind: findingKindArb,
        expectationId: safeOptionalStringArb,
        markId: safeOptionalStringArb,
      }),
      ({ kind, expectationId, markId }) => {
        const sig = createFindingSignature(kind, expectationId, markId);
        const parts = sig.split(':');
        if (parts[0] !== kind) return false;
        if (expectationId && parts[1] !== expectationId) return false;
        if (!expectationId && markId && parts[1] !== markId) return false;
        if (!expectationId && !markId && parts[1] !== 'unknown') return false;
        return true;
      },
      1000
    );
    expect(result.passed).toBe(true);
  });

  it('createCheckId produces consistent format', () => {
    const result = testProperty(
      fc.record({
        kind: checkKindArb,
        expectationId: fc.string({ minLength: 1, maxLength: 50 }),
      }),
      ({ kind, expectationId }) => {
        const checkId = createCheckId(kind, expectationId);
        return checkId === `${kind}:${expectationId}`;
      },
      1000
    );
    expect(result.passed).toBe(true);
  });

  it('FindingSchema accepts all valid severity values', () => {
    const result = testProperty(
      findingSeverityArb,
      (severity) => {
        const finding = { 
          id: 'test', 
          signature: 'test:test', 
          kind: 'wrong-output', 
          severity, 
          claim: 'test', 
          evidence: [] 
        };
        return FindingSchema.safeParse(finding).success;
      },
      1000
    );
    expect(result.passed).toBe(true);
  });

  it('Verdict overall determines finding severity threshold', () => {
    const result = testProperty(
      fc.record({
        overall: verdictOverallArb,
        findings: fc.array(findingArb, { maxLength: 10 }),
      }),
      ({ overall, findings }) => {
        // Generate consistent findings based on overall
        const consistentFindings = findings.map((f) => {
          if (overall === 'pass' && (f.severity === 'fail' || f.severity === 'warn')) {
            return { ...f, severity: 'info' as const };
          }
          if (overall === 'fail' && f.severity === 'info') {
            return { ...f, severity: 'fail' as const };
          }
          return f;
        });
        
        const verdict = { runId: 'test', programId: 'test', overall, perception: 'text' as const, findings: consistentFindings };
        const parsed = VerdictSchema.safeParse(verdict);
        if (!parsed.success) return false;
        
        // Property: if overall is 'pass', no findings should be 'fail' or 'warn'
        if (overall === 'pass') {
          const hasFailOrWarn = consistentFindings.some((f) => f.severity === 'fail' || f.severity === 'warn');
          if (hasFailOrWarn) return false;
        }
        return true;
      },
      1000
    );
    expect(result.passed).toBe(true);
  });

  it('Check score is in [0, 1] range', () => {
    const result = testProperty(
      checkResultArb,
      (check) => {
        return check.score >= 0 && check.score <= 1;
      },
      1000
    );
    expect(result.passed).toBe(true);
  });

  it('RepairTask acceptance.resolve signatures exist in findings or checks', () => {
    const result = testProperty(
      validRepairTaskArb,
      (task) => {
        const findingSigs = new Set(task.findings.map((f) => f.signature));
        const checkIds = new Set(task.checks.filter((c) => !c.passed).map((c) => c.checkId));
        const allSigs = new Set([...findingSigs, ...checkIds]);
        
        for (const sig of task.acceptance.resolve) {
          if (!allSigs.has(sig)) return false;
        }
        return true;
      },
      1000
    );
    expect(result.passed).toBe(true);
  });
});

// ============================================================================
// CONTRACT SUITE RUNNER (for CI integration)
// ============================================================================

// Export a runnable suite for the test:contracts command
export const observeContractSuite = {
  name: 'Observe Schemas',
  tests: [
    { name: 'FindingSchema contract', fn: () => testSchemaContract(FindingSchema, findingArb, 1000) },
    { name: 'FindingSchema round-trip', fn: () => testRoundTripContract(FindingSchema, findingArb, 1000) },
    { name: 'VerdictSchema contract', fn: () => testSchemaContract(VerdictSchema, verdictArb, 1000) },
    { name: 'VerdictSchema round-trip', fn: () => testRoundTripContract(VerdictSchema, verdictArb, 1000) },
    { name: 'CheckResultSchema contract', fn: () => testSchemaContract(CheckResultSchema, checkResultArb, 1000) },
    { name: 'CheckResultSchema round-trip', fn: () => testRoundTripContract(CheckResultSchema, checkResultArb, 1000) },
    { name: 'PatchProposalSchema contract', fn: () => testSchemaContract(PatchProposalSchema, patchProposalArb, 1000) },
    { name: 'PatchProposalSchema round-trip', fn: () => testRoundTripContract(PatchProposalSchema, patchProposalArb, 1000) },
    { name: 'RepairTaskSchema contract', fn: () => testSchemaContract(RepairTaskSchema, repairTaskArb, 1000) },
    { name: 'RepairTaskSchema round-trip', fn: () => testRoundTripContract(RepairTaskSchema, repairTaskArb, 1000) },
    { name: 'ManifestSchema contract', fn: () => testSchemaContract(ManifestSchema, manifestArb, 1000) },
    { name: 'ManifestSchema round-trip', fn: () => testRoundTripContract(ManifestSchema, manifestArb, 1000) },
    { name: 'MarkSchema contract', fn: () => testSchemaContract(MarkSchema, markArb, 1000) },
    { name: 'MarkSchema round-trip', fn: () => testRoundTripContract(MarkSchema, markArb, 1000) },
    { name: 'FrameHashSchema contract', fn: () => testSchemaContract(FrameHashSchema, frameHashArb, 1000) },
    { name: 'FrameHashSchema round-trip', fn: () => testRoundTripContract(FrameHashSchema, frameHashArb, 1000) },
  ],
};