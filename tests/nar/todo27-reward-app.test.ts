import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evalMetrics, loadEvalSet } from '@senars/lm/system-one/eval-set';
import { loadHeadArtifacts, trainHead, writeHeadArtifacts } from '@senars/lm/system-one/train';
import { DigestMismatchError } from '@senars/lm/system-one/wasi-runtime';
import { describe, expect, it } from 'vitest';
import { RewardHeadArm } from '../../scripts/reward-head-arm.ts';

const DIM = 8;
const tinyHead = () =>
  trainHead(
    Array.from({ length: 16 }, (_, i) => ({
      embedding: Float32Array.from({ length: DIM }, (_, j) => Math.sin(i * 3 + j)),
      action: ['up', 'down', 'left', 'right'][i % 4]!,
      target: i % 2 === 0 ? 0.9 : 0.1,
      game: 'arena',
    })),
    { headId: 'reflex_value', rubric: 'reflex_value', axis: 'teleological' },
    { epochs: 5, actionFeatureDim: DIM, seed: 3 }
  );

describe('TODO27 Tier 1: reward head artifact', () => {
  it('loader fails closed when weights.bin is tampered (digest)', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'reward-app-'));
    await writeHeadArtifacts(tinyHead(), outDir);
    const weightsPath = join(outDir, 'weights.bin');
    const bytes = readFileSync(weightsPath);
    bytes[0] = bytes[0]! ^ 0xff;
    writeFileSync(weightsPath, bytes);
    await expect(loadHeadArtifacts(outDir)).rejects.toThrow(DigestMismatchError);
  });

  it('RewardHeadArm honors a custom artifactDir and produces live scores', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'reward-app-arm-'));
    const bundle = await writeHeadArtifacts(tinyHead(), outDir);
    const arm = new RewardHeadArm({ artifactDir: outDir, epsilon: 0 });
    await arm.load();
    const state = {
      stateId: 's',
      qValues: [
        Array.from({ length: DIM }, () => 0.1),
        Array.from({ length: DIM }, () => 0.5),
        Array.from({ length: DIM }, () => 0.9),
      ],
    };
    const proposals = arm.propose(state as never, ['up', 'down', 'left']);
    expect(proposals).toHaveLength(1);
    expect(Number.isFinite(proposals[0]!.value)).toBe(true);
    expect(proposals[0]!.value).toBeGreaterThanOrEqual(0);
    expect(proposals[0]!.value).toBeLessThanOrEqual(1);
    void bundle;
  });
});

const ARTIFACT_DIR = join(process.cwd(), '.reports/arcade-heads/reward-app-v1');
const FROZEN_EVAL = join(process.cwd(), '.reports/training/frozen-eval-application.json');
const hasArtifact = existsSync(join(ARTIFACT_DIR, 'config.json')) && existsSync(FROZEN_EVAL);

describe.skipIf(!hasArtifact)('TODO27 Tier 1: persisted Stage B head scores frozen rows', () => {
  it('produces live scores beating the prior baseline on Brier and ECE', async () => {
    const head = await loadHeadArtifacts(
      ARTIFACT_DIR,
      readFileSync(join(ARTIFACT_DIR, 'MODEL_DIGEST'), 'utf-8').trim()
    );
    const evalSet = await loadEvalSet(FROZEN_EVAL);
    const features = (
      JSON.parse(
        readFileSync(FROZEN_EVAL.replace('.json', '-features.json'), 'utf-8')
      ) as { features: number[][] }
    ).features;
    expect(features).toHaveLength(evalSet.rows.length);

    const prior = evalSet.rows.reduce((a, r) => a + r.observed, 0) / evalSet.rows.length;
    const candidateRows = evalSet.rows.map((row, i) => ({
      ...row,
      predicted: head.score(new Float32Array(features[i]!), 'pull_arm_0'),
    }));
    for (const row of candidateRows) {
      expect(Number.isFinite(row.predicted)).toBe(true);
      expect(row.predicted).toBeGreaterThanOrEqual(0);
      expect(row.predicted).toBeLessThanOrEqual(1);
    }
    const candidate = evalMetrics(candidateRows);
    const baseline = evalMetrics(evalSet.rows.map((r) => ({ ...r, predicted: prior })));
    expect(candidate.brier).toBeLessThan(baseline.brier - 0.1);
    expect(candidate.ece).toBeLessThan(baseline.ece);
  });
});
