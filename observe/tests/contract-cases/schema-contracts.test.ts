import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  CheckKindSchema,
  CheckResultSchema,
  createCheckId,
  createFindingSignature,
  EvidenceRefSchema,
  FindingKindSchema,
  FindingSchema,
  FindingSeveritySchema,
  generateId,
  ManifestSchema,
  PatchProposalSchema,
  RepairTaskSchema,
  VerdictOverallSchema,
  VerdictSchema,
} from '../../src/schema.js';
import { assertSchema, createContractTest, observeArbitraries } from './harness.js';

describe('Observe Schema Contracts', () => {
  // Test FindingKind enum
  createContractTest('FindingKind', FindingKindSchema, observeArbitraries.findingKind);

  // Test FindingSeverity enum
  createContractTest('FindingSeverity', FindingSeveritySchema, observeArbitraries.findingSeverity);

  // Test CheckKind enum
  createContractTest('CheckKind', CheckKindSchema, observeArbitraries.checkKind);

  // Test VerdictOverall enum
  createContractTest('VerdictOverall', VerdictOverallSchema, observeArbitraries.verdictOverall);

  // Test EvidenceRef
  createContractTest('EvidenceRef', EvidenceRefSchema, observeArbitraries.evidenceRef);

  // Test Finding
  createContractTest('Finding', FindingSchema, observeArbitraries.finding);

  // Test CheckResult
  createContractTest('CheckResult', CheckResultSchema, observeArbitraries.checkResult);

  // Test Verdict
  createContractTest('Verdict', VerdictSchema, observeArbitraries.verdict);

  // Test RepairTask
  createContractTest('RepairTask', RepairTaskSchema, observeArbitraries.repairTask);
});

describe('Observe Schema Contracts - Specific Validations', () => {
  it('FindingKind only accepts valid values', () => {
    const validKinds = [
      'wrong-output',
      'loop',
      'stalled',
      'broken-ui',
      'narration-divergence',
      'unmet-expectation',
    ];
    for (const kind of validKinds) {
      expect(FindingKindSchema.safeParse(kind).success).toBe(true);
    }
    expect(FindingKindSchema.safeParse('invalid-kind').success).toBe(false);
  });

  it('FindingSeverity only accepts valid values', () => {
    const validSeverities = ['info', 'warn', 'fail', 'uncertain'];
    for (const severity of validSeverities) {
      expect(FindingSeveritySchema.safeParse(severity).success).toBe(true);
    }
    expect(FindingSeveritySchema.safeParse('critical').success).toBe(false);
  });

  it('CheckKind only accepts valid values', () => {
    const validKinds = ['validator', 'literal', 'stall', 'ui', 'budget'];
    for (const kind of validKinds) {
      expect(CheckKindSchema.safeParse(kind).success).toBe(true);
    }
    expect(CheckKindSchema.safeParse('performance').success).toBe(false);
  });

  it('VerdictOverall only accepts valid values', () => {
    const validVerdicts = ['pass', 'warn', 'fail', 'uncertain'];
    for (const verdict of validVerdicts) {
      expect(VerdictOverallSchema.safeParse(verdict).success).toBe(true);
    }
    expect(VerdictOverallSchema.safeParse('error').success).toBe(false);
  });

  it('CheckResult score accepts any number (no min/max constraint in schema)', () => {
    const base = {
      checkId: 'test',
      kind: 'validator' as const,
      passed: true,
      details: 'test',
    };
    expect(CheckResultSchema.safeParse({ ...base, score: 0 }).success).toBe(true);
    expect(CheckResultSchema.safeParse({ ...base, score: 1 }).success).toBe(true);
    expect(CheckResultSchema.safeParse({ ...base, score: 0.5 }).success).toBe(true);
    expect(CheckResultSchema.safeParse({ ...base, score: -0.1 }).success).toBe(true);
    expect(CheckResultSchema.safeParse({ ...base, score: 1.1 }).success).toBe(true);
    expect(CheckResultSchema.safeParse({ ...base, score: 100 }).success).toBe(true);
  });

  it('RepairTask riskTier only accepts low/medium/high', () => {
    const baseTask = {
      taskId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      baselineRunId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      baselineGitSha: 'a'.repeat(40),
      program: { name: 'test' },
      seed: 'test-seed',
      lane: 'hermetic' as const,
      repro: 'test',
      findings: [],
      checks: [],
      evidenceIndex: {},
      hint: { owner: undefined, hypothesis: undefined },
      acceptance: {
        resolve: [],
        noNewFindingsAtOrAbove: 'warn' as const,
        checksMustPass: true,
        maxDurationMs: 60000,
      },
      doNotEdit: [],
      riskTier: 'low' as const,
    };
    expect(RepairTaskSchema.safeParse({ ...baseTask, riskTier: 'low' }).success).toBe(true);
    expect(RepairTaskSchema.safeParse({ ...baseTask, riskTier: 'medium' }).success).toBe(true);
    expect(RepairTaskSchema.safeParse({ ...baseTask, riskTier: 'high' }).success).toBe(true);
    expect(RepairTaskSchema.safeParse({ ...baseTask, riskTier: 'critical' }).success).toBe(false);
  });

  it('PatchProposal riskSelfAssessment only accepts LOW/MEDIUM/HIGH', () => {
    const basePatch = {
      proposalId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      patchRef: 'test',
      baseCommit: 'a'.repeat(40),
      patchDiff: 'diff',
      ciResults: { test: true, typecheck: true, lint: true, durationMs: 1000 },
      riskSelfAssessment: 'LOW' as const,
      affectedComponents: ['cognitive-params'] as const,
      affectedFiles: ['test.json'],
      linesAdded: 1,
      linesRemoved: 1,
      rationale: 'test',
      timestamp: Date.now(),
      agentSignature: 'test',
      correlationId: 'test',
    };
    expect(PatchProposalSchema.safeParse({ ...basePatch, riskSelfAssessment: 'LOW' }).success).toBe(
      true
    );
    expect(
      PatchProposalSchema.safeParse({ ...basePatch, riskSelfAssessment: 'MEDIUM' }).success
    ).toBe(true);
    expect(
      PatchProposalSchema.safeParse({ ...basePatch, riskSelfAssessment: 'HIGH' }).success
    ).toBe(true);
    expect(
      PatchProposalSchema.safeParse({ ...basePatch, riskSelfAssessment: 'LOW ' }).success
    ).toBe(false);
  });
});

describe('Observe Schema - Property-Based Tests', () => {
  it('Finding signature format is consistent', () => {
    fc.assert(
      fc.property(
        observeArbitraries.findingKind,
        fc.option(fc.string({ minLength: 1, maxLength: 50 })),
        fc.option(fc.string({ minLength: 1, maxLength: 50 })),
        (kind, expectationId, markId) => {
          const sig = createFindingSignature(kind, expectationId, markId);
          expect(sig).toMatch(
            /^(wrong-output|loop|stalled|broken-ui|narration-divergence|unmet-expectation):/
          );
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Check ID format is consistent', () => {
    fc.assert(
      fc.property(
        observeArbitraries.checkKind,
        fc.string({ minLength: 1, maxLength: 50 }),
        (kind, expectationId) => {
          const id = createCheckId(kind, expectationId);
          expect(id).toMatch(/^(validator|literal|stall|ui|budget):/);
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Generated IDs are unique', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100 }), (n) => {
        const ids = new Set<string>();
        for (let i = 0; i < n; i++) {
          const id = generateId();
          expect(ids.has(id)).toBe(false);
          ids.add(id);
        }
        expect(ids.size).toBe(n);
        return true;
      }),
      { numRuns: 10 }
    );
  });

  it('Finding evidence references are valid', () => {
    fc.assert(
      fc.property(observeArbitraries.finding, (finding) => {
        for (const evidence of finding.evidence) {
          expect(evidence.type).toMatch(/^(frame|cast|event|mark)$/);
          expect(evidence.id).toBeTruthy();
          expect(typeof evidence.timestamp).toBe('number');
          expect(evidence.timestamp).toBeGreaterThanOrEqual(0);
        }
        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('Verdict findings match severity enum', () => {
    fc.assert(
      fc.property(observeArbitraries.verdict, (verdict) => {
        for (const finding of verdict.findings) {
          expect(['info', 'warn', 'fail', 'uncertain']).toContain(finding.severity);
        }
        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('RepairTask acceptance criteria are valid', () => {
    fc.assert(
      fc.property(observeArbitraries.repairTask, (task) => {
        expect(task.acceptance.noNewFindingsAtOrAbove).toBe('warn');
        expect(task.acceptance.checksMustPass).toBe(true);
        expect(task.acceptance.maxDurationMs).toBeGreaterThan(0);
        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('Verdict overall matches enum', () => {
    fc.assert(
      fc.property(observeArbitraries.verdict, (verdict) => {
        expect(['pass', 'warn', 'fail', 'uncertain']).toContain(verdict.overall);
        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('Finding kind matches enum', () => {
    fc.assert(
      fc.property(observeArbitraries.finding, (finding) => {
        expect([
          'wrong-output',
          'loop',
          'stalled',
          'broken-ui',
          'narration-divergence',
          'unmet-expectation',
        ]).toContain(finding.kind);
        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('CheckResult kind matches enum', () => {
    fc.assert(
      fc.property(observeArbitraries.checkResult, (check) => {
        expect(['validator', 'literal', 'stall', 'ui', 'budget']).toContain(check.kind);
        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('RepairTask riskTier matches enum', () => {
    fc.assert(
      fc.property(observeArbitraries.repairTask, (task) => {
        expect(['low', 'medium', 'high']).toContain(task.riskTier);
        return true;
      }),
      { numRuns: 100 }
    );
  });
});
