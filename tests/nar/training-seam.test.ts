import type { DialogueTurn } from '@senars/dialogue/types';
import {
  buildDpoRows,
  buildSftRows,
  datasetDigestOf,
  episodeFromLabel,
  episodeFromPreference,
  episodeFromTurn,
  expectedArtifactDigest,
  exportEpisodes,
  ModelRegistry,
  preferenceTexts,
  StubTrainingBackend,
  TfRewardBackend,
  splitEpisodes,
  TrainingJobSpecSchema,
  type EpisodeRecord,
  type RewardArtifact,
  type RewardRow,
} from '@senars/lm/system-one/training-seam';
import { EvalRegressionError } from '@senars/lm/system-one/eval-set';
import { DigestMismatchError } from '@senars/lm/system-one/wasi-runtime';
import { describe, expect, it } from 'vitest';

const turn = (over: Partial<DialogueTurn> = {}): DialogueTurn => ({
  sessionId: 's1',
  turnId: 't1',
  seq: 0,
  utteranceDigest: 'sha256:u1',
  responseDigest: 'sha256:r1',
  ...over,
});

const goodMetrics = { brier: 0.1, ece: 0.05, count: 10 };
const badMetrics = { brier: 0.5, ece: 0.4, count: 10 };

describe('training seam: episode export (Q1.1)', () => {
  it('maps a turn + reaction to a canonical episode and rejects unknown consent', () => {
    const ep = episodeFromTurn(
      turn({ reaction: { kind: 'correct', correctionDigest: 'sha256:c1', at: 42, turnId: 't1' } }),
      'explicit'
    );
    expect(ep).toMatchObject({
      version: 'episode-v1',
      id: 't1',
      sessionId: 's1',
      reaction: 'correct',
      correctionDigest: 'sha256:c1',
      consent: 'explicit',
      createdAt: 42,
    });
    const exported = exportEpisodes([ep, { ...ep, id: 't2', consent: 'unknown' }]);
    expect(exported.episodes.map((e) => e.id)).toEqual(['t1']);
    expect(exported.rejected).toBe(1);
  });

  it('dedupes by id (last wins) and sorts deterministically', () => {
    const a = episodeFromTurn(turn({ turnId: 'b' }), 'explicit');
    const b = { ...episodeFromTurn(turn({ turnId: 'a' }), 'explicit'), responseDigest: 'sha256:new' };
    const dup = { ...episodeFromTurn(turn({ turnId: 'a' }), 'explicit'), responseDigest: 'sha256:old' };
    const exported = exportEpisodes([a, dup, b]);
    expect(exported.episodes.map((e) => e.id)).toEqual(['a', 'b']);
    expect(exported.episodes[0]?.responseDigest).toBe('sha256:new');
    expect(exported.duplicates).toBe(1);
  });

  it('maps a judgment label without inventing text', () => {
    const ep = episodeFromLabel(
      { evidenceId: 'e1', rubric: 'groundedness', axis: 'epistemic', label: 'x', score: 0.9, observed: 1, source: 'label' },
      'implicit'
    );
    expect(ep).toMatchObject({ id: 'e1', rubric: 'groundedness', source: 'judgment', observed: 1 });
    expect(ep.promptText).toBeUndefined();
  });

  it('splits by session (no leakage) and never puts reactions in eval', () => {
    const eps: EpisodeRecord[] = [
      ...Array.from({ length: 6 }, (_, i) =>
        episodeFromTurn(turn({ sessionId: `s${i}`, turnId: `t${i}` }), 'explicit')
      ),
      episodeFromTurn(
        turn({
          sessionId: 's0',
          turnId: 'tr',
          reaction: { kind: 'accept', at: 1, turnId: 'tr' },
        }),
        'explicit'
      ),
    ];
    const { train, eval: evalRows } = splitEpisodes(eps, { evalPercent: 50 });
    const trainSessions = new Set(train.filter((e) => e.reaction === undefined).map((e) => e.sessionId));
    expect(evalRows.some((e) => trainSessions.has(e.sessionId))).toBe(false);
    expect(evalRows.some((e) => e.reaction !== undefined)).toBe(false);
    expect(train.length + evalRows.length).toBe(eps.length);
  });
});

describe('training seam: dataset shapes (Q1.1/Q1.4)', () => {
  it('builds SFT rows only when caller supplied both texts', () => {
    const withText = episodeFromTurn(turn(), 'explicit', { promptText: 'q', completionText: 'a' });
    const hashOnly = episodeFromTurn(turn({ turnId: 't2' }), 'explicit');
    const { rows, skipped } = buildSftRows([withText, hashOnly]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.messages).toEqual([
      { role: 'user', content: 'q' },
      { role: 'assistant', content: 'a' },
    ]);
    expect(skipped).toBe(1);
  });

  it('builds DPO rows from correct reactions only', () => {
    const corrected = episodeFromTurn(
      turn({ reaction: { kind: 'correct', correctionDigest: 'sha256:c1', at: 1, turnId: 't1' } }),
      'explicit'
    );
    const accepted = episodeFromTurn(
      turn({ turnId: 't2', reaction: { kind: 'accept', at: 1, turnId: 't2' } }),
      'explicit'
    );
    const { rows, skipped } = buildDpoRows([corrected, accepted]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ chosen: 'sha256:c1', rejected: 'sha256:r1' });
    expect(skipped).toBe(1);
  });

  it('maps an RLFP preference to chosen/rejected digests; SKIP yields no pair', () => {
    const pref = {
      trajectoryA: [{ timestamp: 1, type: 'lm_response', data: { content: 'good' } }],
      trajectoryB: [{ timestamp: 2, type: 'lm_response', data: { content: 'bad' } }],
      preference: 'A' as const,
      timestamp: 99,
      files: { A: 'a.json', B: 'b.json' },
    };
    const ep = episodeFromPreference(pref, 'explicit');
    expect(ep.source).toBe('rlfp');
    expect(ep.chosenDigest).toBeTruthy();
    expect(ep.chosenDigest).not.toBe(ep.rejectedDigest);
    const { rows, skipped } = buildDpoRows([ep, episodeFromPreference({ ...pref, preference: 'SKIP' }, 'explicit')]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ chosen: ep.chosenDigest, rejected: ep.rejectedDigest });
    expect(skipped).toBe(1);
    expect(episodeFromPreference(pref, 'explicit').id).toBe(ep.id);
  });

  it('exports text-bearing preference episodes only when caller supplies texts (hash-only by default)', () => {
    const pref = {
      trajectoryA: [
        { timestamp: 1, type: 'llm_prompt', data: { messages: [{ role: 'user', content: 'Why?' }] } },
        { timestamp: 2, type: 'lm_response', data: { content: 'good' } },
        { timestamp: 3, type: 'lm_response', data: { content: 'answer' } },
      ],
      trajectoryB: [
        { timestamp: 1, type: 'llm_prompt', data: { messages: [{ role: 'user', content: 'Why?' }] } },
        { timestamp: 2, type: 'lm_response', data: { content: 'bad' } },
      ],
      preference: 'A' as const,
      timestamp: 99,
    };
    expect(preferenceTexts(pref)).toEqual({ promptText: 'Why?', chosenText: 'good\nanswer', rejectedText: 'bad' });
    expect(preferenceTexts({ ...pref, preference: 'B' as const })).toEqual({
      promptText: 'Why?',
      chosenText: 'bad',
      rejectedText: 'good\nanswer',
    });
    expect(preferenceTexts({ ...pref, preference: 'SKIP' as const })).toEqual({});

    const hashOnly = episodeFromPreference(pref, 'explicit');
    expect(hashOnly.chosenText).toBeUndefined();
    expect(hashOnly.rejectedText).toBeUndefined();
    const withText = episodeFromPreference(pref, 'explicit', preferenceTexts(pref));
    expect(withText).toMatchObject({ promptText: 'Why?', chosenText: 'good\nanswer', rejectedText: 'bad' });

    const { rows, skipped } = buildDpoRows([withText, hashOnly]);
    expect(rows).toHaveLength(2);
    expect(skipped).toBe(0);
    expect(rows[0]).toMatchObject({ promptText: 'Why?', chosenText: 'good\nanswer', rejectedText: 'bad' });
    expect(rows[1]).toMatchObject({ chosen: hashOnly.chosenDigest, rejected: hashOnly.rejectedDigest });
    expect(rows[1]?.chosenText).toBeUndefined();
  });

  it('dataset digest is order-insensitive and changes with content', () => {
    const a = { id: 'a' };
    const b = { id: 'b' };
    expect(datasetDigestOf([a, b])).toBe(datasetDigestOf([b, a]));
    expect(datasetDigestOf([a])).not.toBe(datasetDigestOf([{ id: 'c' }]));
  });
});

describe('training seam: backend contract + registry (Q1.2/Q1.3)', () => {
  const rewardRows: RewardRow[] = [
    { id: 'r0', features: [0, 0], label: 0 },
    { id: 'r1', features: [0, 1], label: 0 },
    { id: 'r2', features: [1, 0], label: 0 },
    { id: 'r3', features: [1, 1], label: 1 },
    { id: 'r4', features: [2, 1], label: 1 },
    { id: 'r5', features: [1, 2], label: 1 },
  ];
  const rewardSpec = (jobId = 'job-1') => ({
    jobId,
    baseModel: 'small-local',
    method: 'reward' as const,
    datasetDigest: datasetDigestOf(rewardRows),
    epochs: 50,
    learningRate: 0.1,
  });
  it('real TF reward backend trains deterministically (zero-init, full-batch) and learns the separable rows', async () => {
    const backend = new TfRewardBackend(rewardRows);
    const r1 = await backend.submit(rewardSpec());
    const r2 = await backend.submit(rewardSpec());
    expect(r1).toEqual(r2);
    expect(r1.status).toBe('completed');
    expect(r1.metrics.loss).toBeLessThan(0.35);
    expect(r1.artifactDigest).toBe(expectedArtifactDigest(rewardSpec(), r1.artifact));
    const artifact = r1.artifact as RewardArtifact;
    expect(artifact).toMatchObject({ version: 'reward-v1', featureDim: 2, epochsRun: 50 });
    expect(artifact.weights).toHaveLength(2);
    for (const row of rewardRows) {
      const logit = row.features.reduce((acc, x, i) => acc + x * (artifact.weights[i] ?? 0), artifact.bias);
      expect(1 / (1 + Math.exp(-logit)) > 0.5).toBe(row.label === 1);
    }
    const controller = new AbortController();
    controller.abort();
    const cancelled = await backend.submit(rewardSpec(), controller.signal);
    expect(cancelled.status).toBe('cancelled');
    expect((cancelled.artifact as RewardArtifact).epochsRun).toBe(0);
  });

  it('reward backend fails closed on dataset-digest mismatch and malformed rows; generative methods are TODO stubs', async () => {
    const backend = new TfRewardBackend(rewardRows);
    await expect(
      backend.submit({ ...rewardSpec(), datasetDigest: datasetDigestOf([{ id: 'other' }]) })
    ).rejects.toThrow(DigestMismatchError);
    expect(() => new TfRewardBackend([{ id: 'x', features: [1, Number.NaN], label: 1 }])).toThrow();
    expect(() => new TfRewardBackend([{ id: 'x', features: [1], label: 1 }, { id: 'y', features: [1, 2], label: 0 }])).toThrow();
    await expect(new StubTrainingBackend().submit(rewardSpec())).rejects.toThrow(/TODO/);
    await expect(new TfRewardBackend(rewardRows).submit({ ...rewardSpec(), method: 'dpo' })).rejects.toThrow(/TODO/);
  });

  it('rejects malformed job specs', () => {
    expect(TrainingJobSpecSchema.safeParse({ jobId: '', baseModel: 'm', method: 'sft', datasetDigest: 'nope' }).success).toBe(false);
  });

  it('registry promotes on frozen non-regression, rejects regressors, rolls back', async () => {
    const backend = new TfRewardBackend(rewardRows);
    const registry = new ModelRegistry();
    const s1 = rewardSpec('job-1');
    const m1 = registry.register(s1, await backend.submit(s1), goodMetrics);
    registry.promote(m1.id, badMetrics, 0.02);
    expect(registry.get(m1.id)?.status).toBe('approved');

    const s2 = rewardSpec('job-2');
    const m2 = registry.register(s2, await backend.submit(s2), badMetrics);
    expect(() => registry.promote(m2.id, goodMetrics, 0.02)).toThrow(EvalRegressionError);

    const s3 = rewardSpec('job-3');
    const m3 = registry.register(s3, await backend.submit(s3), { brier: 0.05, ece: 0.02, count: 10 });
    registry.promote(m3.id, goodMetrics, 0.02);
    expect(registry.get(m1.id)?.status).toBe('superseded');
    registry.rollback(m3.id);
    expect(registry.get(m3.id)?.status).toBe('rolled-back');
    expect(registry.get(m1.id)?.status).toBe('approved');
  });

  it('registry fails closed on artifact digest mismatch', async () => {
    const backend = new TfRewardBackend(rewardRows);
    const s = rewardSpec();
    const result = await backend.submit(s);
    const registry = new ModelRegistry();
    expect(() =>
      registry.register(s, { ...result, artifactDigest: `sha256:${'0'.repeat(64)}` }, goodMetrics)
    ).toThrow(DigestMismatchError);
    const tampered = { ...(result.artifact as RewardArtifact), bias: 999 };
    expect(() => registry.register(s, { ...result, artifact: tampered }, goodMetrics)).toThrow(DigestMismatchError);
  });

  it('end-to-end: label export -> reward dataset -> real TF backend -> promote', async () => {
    const label = (evidenceId: string, score: number, observed: number) => ({
      evidenceId,
      rubric: 'quality',
      axis: 'axis',
      label: 'judged',
      score,
      observed,
      source: 'test',
    });
    const episodes = exportEpisodes([
      episodeFromLabel(label('e1', 0.1, 0), 'explicit'),
      episodeFromLabel(label('e2', 0.9, 1), 'explicit'),
      episodeFromLabel(label('e3', 0.2, 0), 'explicit'),
      episodeFromLabel(label('e4', 0.8, 1), 'explicit'),
    ]).episodes;
    const { train } = splitEpisodes(episodes, { evalPercent: 0 });
    const rows: RewardRow[] = train.map((ep) => ({
      id: ep.id,
      features: [ep.score ?? 0],
      label: ep.observed === 1 ? 1 : 0,
    }));
    expect(rows).toHaveLength(4);
    const s = { ...rewardSpec('e2e-1'), datasetDigest: datasetDigestOf(rows) };
    const registry = new ModelRegistry();
    const model = registry.register(s, await new TfRewardBackend(rows).submit(s), goodMetrics);
    registry.promote(model.id, badMetrics, 0.02);
    expect(registry.get(model.id)?.status).toBe('approved');
  });
});
