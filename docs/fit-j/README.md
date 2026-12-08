# Fit J — frozen eval set & pre-registered matrix

Fit J (TODO15 §2.5 verifier independence, S4.5): heads are graded surfaces,
so their checker is a frozen eval set the training path never sees. This
directory is the published record.

- `eval-set.jsonl` — the frozen set (152 rows, sha256 digest in
  `results.json`). Generated once by `pnpm fit_j` from
  `src/lm/system-one/fit-j.ts` (seed `FIT_J_SEED`); later runs verify the
  digest against the seeded generator and refuse on drift. To refreeze,
  delete the file and re-run (a deliberate, reviewable act).
- `results.json` — the latest published matrix.

## Pre-registered expectations (fixed before running)

Written in `FIT_J_EXPECTATIONS` (`src/lm/system-one/fit-j.ts`) before any
fit result was seen:

- Trained correlation `corr(score, observed)` on the frozen eval split
  ≥ **0.7** per rubric.
- Trained accuracy (band(score) == band(observed)) **beats the untrained
  incumbent** (constant train-mean) per rubric.

Baselines are gate-free (reported, never gating): a seeded random scorer
and the constant incumbent. Negative rows (corrupted embeddings, inverted
labels) are eval-only; their mean absolute deviation from the incumbent is
reported as a laundering canary (a fit scoring noise like signal is honest
about neither).

## Matrix design

- Rubrics: `reflex_value` (teleological), `groundedness` (epistemic).
- Rows: 4×4 grid cells × 4 actions, deterministic directional embeddings
  over state digests; observed values from a fixed ground-truth function
  plus seeded noise. Train/eval split by evidenceId hash parity; negatives
  are eval-only.
- Training: `trainHead` (ridge closed form) on the train split only;
  scoring via the digest-pinned artifact bundle (`exportArtifacts` →
  `TrainedLinearHead.fromBundle`), the production inference path.

## Reproduce

```sh
pnpm fit_j
```

Exit code is non-zero iff a pre-registered expectation misses. Results are
committed either way — misses are published, not hidden.
