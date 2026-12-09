# ADR 0011: GitHub CI Retired — Local Verify Is the Only Gate Runner
## Status
Accepted (supersedes ADR 0008; closes the ADR 0007/manual-dispatch lineage)
## Context
Owner decision (2026-12-09): nothing runs on GitHub — no workflows, no
hosted minutes, no push/PR signal. Four workflows existed (`ci`,
`demo-regression`, `derivation-verify`, `observe`). Verification had
already consolidated locally under TODO16 P1: the gate registry
(`scripts/lib/core/gates.ts`) is the single declaration and `pnpm verify`
runs every gate + tier (baseline re-confirmed green at the pre-change
HEAD). CI was no longer adding evidence local verify lacked:
`external-runner` stamps for kernel-tier proposals were already minted
by local battery scripts (`scripts/first-self-merge.ts`), with CI
dispatch only ever a nominal minter. Several CI-only lanes were, on
inspection, local orphans rather than CI strengths — top-level
`tests/nar/*.test.ts` suites (incl. the todo16c/todo17 bench files the
workflows named) and `tests/observe/**` ran under no local tier.
## Decision
- Delete `.github/workflows/*` entirely. No GitHub-hosted execution.
- `pnpm verify` is the sole gate runner. The `scripts/gates.ts`
  coverage check is inverted: any workflow file reappearing under
  `.github/workflows/` is itself the failure.
- The `external-runner` evidence kind is retained (persisted
  self-merge receipts and replay vocabulary depend on it); its checker
  home moves from `.github/workflows/ci.yml` to `scripts/verify.ts`,
  and minting is defined as a local verify/battery run outside the
  kernel process. Only a battery pass mints stamps (unchanged).
- Workflow-only lanes are dispositioned locally, not lost:
  determinism/hermetic/load-sensitive were already verify `gate:tests`;
  todo16c/todo17 benches + derivation-verifier/kernel-gates join a new
  `nar` verify tier (joined at full `tests/nar/**` breadth the same day:
  the 34 stale-layout files discovery found red were ported — TODO16
  R20 closed); observe tests join an `observe` tier (the
  node-version matrix and nightly cron were GitHub mechanisms and are
  retired — the local node version is the gate); `bench:system-one`
  (after a parser-input fix) and the arcade runner join verify as
  tiers (`pnpm arcade` now invokes `scripts/arcade.ts` directly;
  `senars demo arcade` remains a stub module — recorded remainder,
  capability home is the runner + todo17-arcade tests);
  demo-regression's
  record/compare machinery stays the local demo tier +
  `demo:record` scripts, not a gate.
- Revisit trigger: owner decision only. If external evidence is ever
  required again, a superseding ADR names the runner and its minting
  rule before any workflow returns.
## Consequences
### Positive
- One runner, one declaration: the registry that generated CI now
  simply is the verification surface; no drift between them possible
- The orphan-suite class closes: suites absent from the registry run
  nowhere by declaration in TODO16 §1.5 — with CI gone that rule has
  exactly one consumer to satisfy, locally checkable
- Zero GitHub-hosted cost or surprise execution from this tree
### Negative
- No off-machine signal: a red local tree is discovered locally
- Evidence honesty rests on the local runner's discipline (the same
  trust first-self-merge already relied on; stamps mint only on pass)
- Observe loses its multi-node-version matrix
- Dependabot is a GitHub-side repo setting, not repo-tree state; this
  ADR disables everything this tree controls and no more
## References
- ADR 0007 (manual-only), ADR 0008 (signal+evidence) — superseded
- TODO16 P3, §1.10; `scripts/gates.ts`, `scripts/lib/core/gates.ts`,
  `scripts/verify.ts`
