import { describe, expect, it } from 'vitest';
import { type DerivationRecordData, verifyDerivationRecord } from '../../src/client/core/derivation';

const taskId = '11111111-1111-4111-8111-111111111111';

const record = (truth = { frequency: 0.72, confidence: 0.72 }): DerivationRecordData => ({
  derivationId: '33333333-3333-4333-8333-333333333333',
  taskId,
  goalTerm: '(a-->c)',
  steps: [
    {
      stepId: '22222222-2222-4222-8222-222222222222',
      ruleId: 'deduction',
      ruleCategory: 'logic',
      premises: ['(a-->b)', '(b-->c)'],
      conclusion: '(a-->c)',
      truth,
      premiseTruths: [
        { frequency: 0.8, confidence: 0.9 },
        { frequency: 0.9, confidence: 0.8 },
      ],
      evidenceLineage: [taskId],
      independence: 'independent',
    },
  ],
  finalTruth: truth,
  totalCycles: 1,
  maxDepthReached: 1,
  timestamp: 1,
  engine: 'nar',
  raw: null,
});

describe('in-browser derivation verification (TODO34 P3)', () => {
  it('earns ✅ only when the standalone verifier re-derives the step', async () => {
    const result = await verifyDerivationRecord(record());
    expect(result.ok).toBe(true);
    expect(result.summary).toContain('Verified');
    expect(result.errors).toEqual([]);
  });

  it('reports tampered truth as ❌ with findings, never a pass', async () => {
    const result = await verifyDerivationRecord(record({ frequency: 0.99, confidence: 0.99 }));
    expect(result.ok).toBe(false);
    expect(result.summary).toBe('Verification failed');
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
