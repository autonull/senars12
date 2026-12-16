/**
 * TypeScript-only generative-training seam (TODO24 Q1 phase 1): canonical
 * episode export from the existing dialogue/judgment stores, SFT/DPO dataset
 * shapes, a versioned `TrainingBackend` contract with a real TensorFlow.js
 * reward/head backend (generative methods are TODO stubs), and a model
 * registry whose promotion gate reuses the frozen
 * eval-set non-regression rule. No Python, no network, no serving — the real
 * worker stays deferred behind the TODO24 exit-to-Python gate.
 *
 * At-rest stores are hash-only (I6): episodes carry digests, never raw text,
 * unless the caller supplies text at export time via {@link episodeFromTurn}.
 */
import type { DialogueTurn, ReactionKind } from '@senars/dialogue/types';
import { SenarsError } from '@senars/errors';
import { nonEmpty, positiveInt } from '@senars/config';
import { SHA256_PINNED, sha256Hex, sha256HexParts, sha256Prefixed } from '@senars/util/hash';
import * as tf from '@tensorflow/tfjs';
import { z } from 'zod';
import type { DistillationLabel } from './distill';
import { assertFrozenNonRegression, type EvalMetrics } from './eval-set';
import { DigestMismatchError } from './wasi-runtime';

export type Consent = 'explicit' | 'implicit' | 'unknown';

export interface EpisodeRecord {
  version: 'episode-v1';
  id: string;
  sessionId: string;
  source: 'dialogue' | 'judgment' | 'rlfp';
  utteranceDigest?: string;
  responseDigest?: string;
  reaction?: ReactionKind;
  correctionDigest?: string;
  chosenDigest?: string;
  rejectedDigest?: string;
  rubric?: string;
  score?: number;
  observed?: number;
  consent: Consent;
  createdAt: number;
  promptText?: string;
  completionText?: string;
  chosenText?: string;
  rejectedText?: string;
}

export const episodeFromTurn = (
  turn: DialogueTurn,
  consent: Consent,
  texts?: { promptText?: string; completionText?: string }
): EpisodeRecord => ({
  version: 'episode-v1',
  id: turn.turnId,
  sessionId: turn.sessionId,
  source: 'dialogue',
  utteranceDigest: turn.utteranceDigest,
  responseDigest: turn.responseDigest,
  reaction: turn.reaction?.kind,
  correctionDigest: turn.reaction?.correctionDigest,
  consent,
  createdAt: turn.reaction?.at ?? 0,
  ...texts,
});

export const episodeFromLabel = (
  label: DistillationLabel,
  consent: Consent,
  sessionId = 'judgment'
): EpisodeRecord => ({
  version: 'episode-v1',
  id: label.evidenceId,
  sessionId,
  source: 'judgment',
  rubric: label.rubric,
  score: label.score,
  observed: label.observed,
  consent,
  createdAt: 0,
});

/** Structural subset of RLFP `PreferenceData` — keeps this seam free of an rlfp package dependency. */
export interface PreferenceLike {
  trajectoryA: readonly unknown[];
  trajectoryB: readonly unknown[];
  preference: 'A' | 'B' | 'SKIP';
  timestamp: number;
}

export interface PreferenceTexts {
  promptText?: string;
  chosenText?: string;
  rejectedText?: string;
}

const asRecord = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

const contentText = (v: unknown): string | undefined => {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) {
    const parts = v
      .map((part) => {
        const rec = asRecord(part);
        return typeof rec?.text === 'string' ? rec.text : contentText(rec?.content);
      })
      .filter((t): t is string => t !== undefined);
    return parts.length ? parts.join('\n') : undefined;
  }
  const rec = asRecord(v);
  return rec ? contentText(rec.content) : undefined;
};

const responseText = (trajectory: readonly unknown[]): string | undefined => {
  const parts = trajectory
    .map((step) => {
      const rec = asRecord(step);
      return rec?.type === 'lm_response' ? contentText(asRecord(rec.data)?.content) : undefined;
    })
    .filter((t): t is string => t !== undefined);
  return parts.length ? parts.join('\n') : undefined;
};

const promptTextOf = (trajectory: readonly unknown[]): string | undefined => {
  let text: string | undefined;
  for (const step of trajectory) {
    const rec = asRecord(step);
    const messages = rec?.type === 'llm_prompt' ? asRecord(rec.data)?.messages : undefined;
    if (Array.isArray(messages)) {
      const t = messages.map((m) => contentText(asRecord(m)?.content)).filter((x): x is string => x !== undefined).join('\n');
      if (t) text = t;
    }
  }
  return text;
};

/** Texts a caller may supply at export (episodes stay hash-only unless supplied); SKIP yields no pair. */
export const preferenceTexts = (pref: PreferenceLike): PreferenceTexts => {
  if (pref.preference === 'SKIP') return {};
  const chosen = pref.preference === 'A' ? pref.trajectoryA : pref.trajectoryB;
  const rejected = pref.preference === 'A' ? pref.trajectoryB : pref.trajectoryA;
  const promptText = promptTextOf(chosen) ?? promptTextOf(rejected);
  const chosenText = responseText(chosen);
  const rejectedText = responseText(rejected);
  return {
    ...(promptText ? { promptText } : {}),
    ...(chosenText ? { chosenText } : {}),
    ...(rejectedText ? { rejectedText } : {}),
  };
};

export const episodeFromPreference = (pref: PreferenceLike, consent: Consent, texts?: PreferenceTexts): EpisodeRecord => {
  const digestOf = (trajectory: readonly unknown[]) => sha256Prefixed(JSON.stringify(trajectory));
  const a = digestOf(pref.trajectoryA);
  const b = digestOf(pref.trajectoryB);
  return {
    version: 'episode-v1',
    id: `rlfp-${sha256HexParts([String(pref.timestamp), a, b, pref.preference])}`,
    sessionId: 'rlfp',
    source: 'rlfp',
    chosenDigest: pref.preference === 'A' ? a : pref.preference === 'B' ? b : undefined,
    rejectedDigest: pref.preference === 'A' ? b : pref.preference === 'B' ? a : undefined,
    consent,
    createdAt: pref.timestamp,
    ...(texts?.promptText ? { promptText: texts.promptText } : {}),
    ...(texts?.chosenText ? { chosenText: texts.chosenText } : {}),
    ...(texts?.rejectedText ? { rejectedText: texts.rejectedText } : {}),
  };
};

export interface ExportResult {
  episodes: EpisodeRecord[];
  rejected: number;
  duplicates: number;
}

/** Consent filter + last-wins dedupe by id + deterministic order. */
export const exportEpisodes = (episodes: readonly EpisodeRecord[]): ExportResult => {
  const byId = new Map<string, EpisodeRecord>();
  let rejected = 0;
  let duplicates = 0;
  for (const ep of episodes) {
    if (ep.consent === 'unknown') rejected++;
    else byId.set(ep.id, byId.has(ep.id) ? (duplicates++, ep) : ep);
  }
  return { episodes: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)), rejected, duplicates };
};

/** Session-level split (no session in both halves); reactions train-only, mirroring the frozen-eval exclusion. */
export const splitEpisodes = (
  episodes: readonly EpisodeRecord[],
  options: { evalPercent?: number } = {}
): { train: EpisodeRecord[]; eval: EpisodeRecord[] } => {
  const evalPercent = Math.min(100, Math.max(0, options.evalPercent ?? 20));
  const inEval = (sessionId: string) =>
    parseInt(sha256Hex(sessionId).slice(0, 2), 16) % 100 < evalPercent;
  const train: EpisodeRecord[] = [];
  const evalRows: EpisodeRecord[] = [];
  for (const ep of episodes) {
    (ep.reaction === undefined && inEval(ep.sessionId) ? evalRows : train).push(ep);
  }
  return { train, eval: evalRows };
};

export interface SftRow {
  id: string;
  messages: [{ role: 'user'; content: string }, { role: 'assistant'; content: string }];
  promptDigest?: string;
  completionDigest?: string;
}

export const buildSftRows = (
  episodes: readonly EpisodeRecord[]
): { rows: SftRow[]; skipped: number } => {
  const rows: SftRow[] = [];
  let skipped = 0;
  for (const ep of episodes) {
    if (ep.promptText && ep.completionText) {
      rows.push({
        id: ep.id,
        messages: [
          { role: 'user', content: ep.promptText },
          { role: 'assistant', content: ep.completionText },
        ],
        promptDigest: ep.utteranceDigest,
        completionDigest: ep.responseDigest,
      });
    } else skipped++;
  }
  return { rows, skipped };
};

export interface DpoRow {
  id: string;
  promptDigest?: string;
  chosen: string;
  rejected: string;
  promptText?: string;
  chosenText?: string;
  rejectedText?: string;
}

export const buildDpoRows = (
  episodes: readonly EpisodeRecord[]
): { rows: DpoRow[]; skipped: number } => {
  const rows: DpoRow[] = [];
  let skipped = 0;
  for (const ep of episodes) {
    if (ep.reaction === 'correct' && ep.correctionDigest && ep.responseDigest) {
      rows.push({
        id: ep.id,
        promptDigest: ep.utteranceDigest,
        chosen: ep.correctionDigest,
        rejected: ep.responseDigest,
        ...(ep.promptText ? { promptText: ep.promptText } : {}),
        ...(ep.completionText ? { rejectedText: ep.completionText } : {}),
      });
    } else if (ep.chosenDigest && ep.rejectedDigest) {
      rows.push({
        id: ep.id,
        promptDigest: ep.utteranceDigest,
        chosen: ep.chosenDigest,
        rejected: ep.rejectedDigest,
        ...(ep.promptText ? { promptText: ep.promptText } : {}),
        ...(ep.chosenText ? { chosenText: ep.chosenText } : {}),
        ...(ep.rejectedText ? { rejectedText: ep.rejectedText } : {}),
      });
    } else skipped++;
  }
  return { rows, skipped };
};

/** Order-insensitive content digest over dataset rows (same canonical shape as the frozen eval pin). */
export const datasetDigestOf = (rows: readonly unknown[]): string =>
  sha256Prefixed(rows.map((r) => JSON.stringify(r)).sort().join('\n'));

export const TrainingJobSpecSchema = z.object({
  jobId: nonEmpty,
  baseModel: nonEmpty,
  method: z.enum(['sft', 'dpo', 'reward']),
  datasetDigest: z.string().regex(SHA256_PINNED),
  epochs: positiveInt.optional(),
  learningRate: z.number().positive().optional(),
});

export type TrainingJobSpec = z.infer<typeof TrainingJobSpecSchema>;

export interface TrainingJobResult {
  jobId: string;
  status: 'completed' | 'cancelled' | 'failed';
  artifactDigest: string;
  metrics: { loss: number };
  artifact?: unknown;
}

export interface TrainingBackend {
  submit(spec: TrainingJobSpec, signal?: AbortSignal): Promise<TrainingJobResult>;
}

export const expectedArtifactDigest = (spec: TrainingJobSpec, artifact?: unknown): string =>
  sha256Prefixed(
    sha256HexParts([
      spec.jobId,
      spec.baseModel,
      spec.method,
      spec.datasetDigest,
      String(spec.epochs ?? ''),
      artifact === undefined ? '' : sha256Hex(JSON.stringify(artifact)),
    ])
  );

/** Placeholder backend: validates the spec, then TODO — no fake training. */
export class StubTrainingBackend implements TrainingBackend {
  async submit(spec: TrainingJobSpec): Promise<TrainingJobResult> {
    const parsed = TrainingJobSpecSchema.parse(spec);
    throw new SenarsError(`TODO: training backend not implemented for method '${parsed.method}'`, 'VALIDATION_ERROR');
  }
}

export interface RewardRow {
  id: string;
  features: readonly number[];
  label: 0 | 1;
}

export interface RewardArtifact {
  version: 'reward-v1';
  featureDim: number;
  weights: number[];
  bias: number;
  epochsRun: number;
  finalLoss: number;
}

const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/**
 * Real TensorFlow.js logistic-reward trainer: zero-init weights, full-batch
 * Adam, deterministic on the CPU backend. Bound to its dataset at
 * construction; submit fails closed when the spec digest does not pin it.
 */
export class TfRewardBackend implements TrainingBackend {
  readonly #rows: RewardRow[];
  readonly #featureDim: number;

  constructor(rows: readonly RewardRow[]) {
    if (rows.length === 0) throw new SenarsError('Reward dataset must not be empty', 'VALIDATION_ERROR');
    const featureDim = rows[0]?.features.length ?? 0;
    if (featureDim === 0) throw new SenarsError('Reward rows must carry features', 'VALIDATION_ERROR');
    for (const row of rows) {
      if (row.features.length !== featureDim)
        throw new SenarsError(`Reward row ${row.id} featureDim ${row.features.length} !== ${featureDim}`, 'VALIDATION_ERROR');
      if (row.features.some((x) => !Number.isFinite(x)))
        throw new SenarsError(`Reward row ${row.id} features must be finite numbers`, 'VALIDATION_ERROR');
      if (row.label !== 0 && row.label !== 1)
        throw new SenarsError(`Reward row ${row.id} label must be 0 or 1`, 'VALIDATION_ERROR');
    }
    this.#rows = rows.map((r) => ({ id: r.id, features: [...r.features], label: r.label }));
    this.#featureDim = featureDim;
  }

  async submit(spec: TrainingJobSpec, signal?: AbortSignal): Promise<TrainingJobResult> {
    const parsed = TrainingJobSpecSchema.parse(spec);
    if (parsed.method !== 'reward')
      throw new SenarsError(`TODO: real TypeScript generative training (${parsed.method}) not implemented`, 'VALIDATION_ERROR');
    const digest = datasetDigestOf(this.#rows);
    if (digest !== parsed.datasetDigest) throw new DigestMismatchError(parsed.datasetDigest, digest);

    tf.enableProdMode();
    const epochs = parsed.epochs ?? 100;
    const X = tf.tensor2d(this.#rows.map((r) => [...r.features]));
    const y = tf.tensor1d(this.#rows.map((r) => r.label));
    const W = tf.variable(tf.zeros([this.#featureDim, 1]), true, 'rewardW');
    const b = tf.variable(tf.zeros([1]), true, 'rewardB');
    const optimizer = tf.train.adam(parsed.learningRate ?? 0.1);
    const lossOf = () => {
      const v = tf.tidy(() => tf.mean(tf.losses.sigmoidCrossEntropy(y, tf.add(tf.matMul(X, W), b).squeeze([1]))));
      const loss = v.dataSync()[0] ?? Number.NaN;
      v.dispose();
      return loss;
    };
    let epochsRun = 0;
    let loss = lossOf();
    try {
      for (let epoch = 0; epoch < epochs && !signal?.aborted; epoch++) {
        const { value, grads } = tf.variableGrads(() =>
          tf.mean(tf.losses.sigmoidCrossEntropy(y, tf.add(tf.matMul(X, W), b).squeeze([1])))
        );
        optimizer.applyGradients(Object.entries(grads).map(([name, tensor]) => ({ name, tensor })));
        loss = value.dataSync()[0] ?? loss;
        value.dispose();
        epochsRun++;
      }
      const artifact: RewardArtifact = {
        version: 'reward-v1',
        featureDim: this.#featureDim,
        weights: Array.from(W.dataSync(), round6),
        bias: round6(b.dataSync()[0] ?? 0),
        epochsRun,
        finalLoss: round6(loss),
      };
      return {
        jobId: parsed.jobId,
        status: epochsRun < epochs ? 'cancelled' : 'completed',
        artifactDigest: expectedArtifactDigest(parsed, artifact),
        metrics: { loss: artifact.finalLoss },
        artifact,
      };
    } finally {
      X.dispose();
      y.dispose();
      W.dispose();
      b.dispose();
    }
  }
}

export type ModelStatus = 'candidate' | 'approved' | 'superseded' | 'rolled-back';

export interface RegisteredModel {
  id: string;
  artifactDigest: string;
  baseModel: string;
  datasetDigest: string;
  jobId: string;
  metrics: EvalMetrics;
  status: ModelStatus;
}

export class ModelRegistry {
  readonly #models = new Map<string, RegisteredModel>();
  readonly #previousApproved = new Map<string, string>();

  register(spec: TrainingJobSpec, result: TrainingJobResult, metrics: EvalMetrics): RegisteredModel {
    const parsed = TrainingJobSpecSchema.parse(spec);
    const expected = expectedArtifactDigest(parsed, result.artifact);
    if (result.artifactDigest !== expected) {
      throw new DigestMismatchError(expected, result.artifactDigest);
    }
    if (result.jobId !== parsed.jobId || result.status !== 'completed') {
      throw new SenarsError(`Cannot register job ${result.jobId} with status ${result.status}`, 'VALIDATION_ERROR');
    }
    const model: RegisteredModel = {
      id: parsed.jobId,
      artifactDigest: result.artifactDigest,
      baseModel: parsed.baseModel,
      datasetDigest: parsed.datasetDigest,
      jobId: parsed.jobId,
      metrics,
      status: 'candidate',
    };
    this.#models.set(model.id, model);
    return model;
  }

  get(id: string): RegisteredModel | undefined {
    return this.#models.get(id);
  }

  /** Frozen-suite gate: candidate Brier must not regress beyond tolerance vs baseline. */
  promote(id: string, baseline: EvalMetrics, tolerance = 0.02): RegisteredModel {
    const model = this.#require(id);
    assertFrozenNonRegression(baseline, model.metrics, tolerance);
    for (const other of this.#models.values()) {
      if (other.status === 'approved' && other.id !== id) {
        other.status = 'superseded';
        this.#previousApproved.set(id, other.id);
      }
    }
    model.status = 'approved';
    return model;
  }

  rollback(id: string): RegisteredModel {
    const model = this.#require(id);
    if (model.status !== 'approved') {
      throw new SenarsError(`Model ${id} is not approved (status ${model.status})`, 'VALIDATION_ERROR');
    }
    model.status = 'rolled-back';
    const previousId = this.#previousApproved.get(id);
    const previous = previousId ? this.#models.get(previousId) : undefined;
    if (previous?.status === 'superseded') previous.status = 'approved';
    return model;
  }

  #require(id: string): RegisteredModel {
    const model = this.#models.get(id);
    if (!model) throw new SenarsError(`Unknown registered model ${id}`, 'VALIDATION_ERROR');
    return model;
  }
}
