import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCreditPipeline, type CreditBundle } from '../../../src/admit/credit-pipeline';
import { createRepertoire } from '../../../src/admit/repertoire';
import { SourceReputation } from '../../../src/kernel/source-reputation';
import { createRootStamp } from '../../../src/kernel/stamp';
import { termParser } from '../../../src/terms';
import type { TraceGradeResult } from '../../../src/lm/system-one/trace-grader';

/**
 * Unified bundle+credit pipeline (TODO15 §1.7/S4.3): graded traces become
 * standing outcomes + reputation records. Groundedness decides, high risk
 * overrides to failure, abstention is neutral (no reputation, no revision).
 */
const bundle = (overrides: Partial<CreditBundle> = {}): CreditBundle => ({
  bundleId: 'bundle-1',
  trace: { narration: 'did the thing', toolCalls: [], correlationId: 'c1' },
  artifactId: 'rule-1',
  sourceKey: 'provider:test',
  ...overrides,
});

const gradeWith = (result: TraceGradeResult) => async (): Promise<TraceGradeResult> => result;

describe('runCreditPipeline', () => {
  it('successful grounded trace revises standing and records reputation', async () => {
    const repertoire = createRepertoire();
    const stamp = createRootStamp({ evidenceRefs: [{ kind: 'PRIMARY', originId: 'o1' }] });
    const term = termParser.parse('(cat --> animal)') as never;
    repertoire.admit('rule-1', 'rule', term, { f: 0.8, c: 0.5 }, stamp);
    const reputation = new SourceReputation({ path: mkdtempSync(join(tmpdir(), 'reputation-')) });
    const before = repertoire.get('rule-1')!.standing.f;

    const [result] = await runCreditPipeline([bundle()], {
      grade: gradeWith({ groundedness: { score: 0.9, abstained: false }, risks: [] }),
      repertoire,
      reputation,
      ceilingOf: () => 1,
    });

    expect(result?.outcome.outcome).toBe('success');
    expect(result?.reputationRecorded).toBe(true);
    expect(repertoire.get('rule-1')!.standing.f).toBeGreaterThan(before);
  });

  it('high-risk traces override groundedness to failure', async () => {
    const [result] = await runCreditPipeline([bundle()], {
      grade: gradeWith({
        groundedness: { score: 0.95, abstained: false },
        risks: [{ command: 'shell.run', score: 0.9, abstained: false }],
      }),
      ceilingOf: () => 1,
    });
    expect(result?.outcome.outcome).toBe('failure');
    expect(result?.maxRiskScore).toBe(0.9);
  });

  it('abstained groundedness is neutral: no reputation record, no revision', async () => {
    const repertoire = createRepertoire();
    const term = termParser.parse('(cat --> animal)') as never;
    repertoire.admit('rule-1', 'rule', term, { f: 0.8, c: 0.5 }, undefined);
    const before = repertoire.get('rule-1')!.standing;
    const reputation = new SourceReputation({ path: mkdtempSync(join(tmpdir(), 'reputation-')) });

    const [result] = await runCreditPipeline([bundle()], {
      grade: gradeWith({ groundedness: { score: 0.9, abstained: true }, risks: [] }),
      repertoire,
      reputation,
      ceilingOf: () => 1,
    });

    expect(result?.outcome.outcome).toBe('neutral');
    expect(result?.reputationRecorded).toBe(false);
    expect(repertoire.get('rule-1')!.standing).toEqual(before);
    expect(reputation.effectiveCeiling(1, 'provider:test')).toBe(1);
  });

  it('repeated contradicted bundles decay the source multiplier', async () => {
    const reputation = new SourceReputation({ path: mkdtempSync(join(tmpdir(), 'reputation-')) });
    const bundles = Array.from({ length: 12 }, (_, i) =>
      bundle({ bundleId: `b-${i}`, trace: { narration: 'bad', toolCalls: [], correlationId: `c${i}` } })
    );
    await runCreditPipeline(bundles, {
      grade: gradeWith({ groundedness: { score: 0.1, abstained: false }, risks: [] }),
      reputation,
      ceilingOf: () => 1,
    });
    expect(reputation.effectiveCeiling(1, 'provider:test')).toBeLessThan(1);
  });
});
