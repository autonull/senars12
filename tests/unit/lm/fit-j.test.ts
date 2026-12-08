import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  evalSetDigest,
  fitRubric,
  generateEvalRows,
} from '../../../src/lm/system-one/fit-j';

/**
 * Fit J frozen eval set (TODO15 §2.5/S4.5): generation is deterministic
 * (same seed ⇒ identical rows/digest), splits are nonempty per rubric, and
 * negatives live only in the eval split. The fit itself is scored by
 * `pnpm fit_j` with results published to docs/fit-j/results.json.
 */
describe('fit-j eval set', () => {
  it('is deterministic across generations', () => {
    const a = generateEvalRows();
    const b = generateEvalRows();
    expect(a).toEqual(b);
    expect(evalSetDigest(a)).toBe(evalSetDigest(b));
  });

  it('has nonempty train/eval splits per rubric and eval-only negatives', () => {
    const rows = generateEvalRows();
    for (const rubric of ['reflex_value', 'groundedness']) {
      const train = rows.filter((r) => r.rubric === rubric && r.split === 'train');
      const evalRows = rows.filter((r) => r.rubric === rubric && r.split === 'eval' && !r.negative);
      expect(train.length, rubric).toBeGreaterThan(3);
      expect(evalRows.length, rubric).toBeGreaterThan(3);
    }
    expect(rows.some((r) => r.negative && r.split === 'train')).toBe(false);
    expect(rows.filter((r) => r.negative).length).toBeGreaterThan(0);
  });

  it('fitRubric trains and scores a cell end-to-end (tmp train file)', async () => {
    const rows = generateEvalRows();
    const dir = mkdtempSync(join(tmpdir(), 'fitj-'));
    const cell = await fitRubric(rows, 'reflex_value', join(dir, 'train.jsonl'), async (path, trainRows) => {
      writeFileSync(path, trainRows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    });
    expect(cell.evalRows).toBeGreaterThan(0);
    expect(Number.isFinite(cell.trainedCorr)).toBe(true);
    expect(cell.trainedAccuracy).toBeGreaterThanOrEqual(0);
    expect(cell.trainedAccuracy).toBeLessThanOrEqual(1);
  });
});
