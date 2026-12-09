# ADR 0012: Soak Criterion — Highest Completed Rung (1h)
## Status
Accepted
## Context
TODO16 P9 defines a soak ladder: 1h → 24h → 7d unattended seeded runs
(mock-LM lane + one real-LM lane), receipts under `docs/soak/<rung>/`,
with the pre-authorised fallback: "If 7d is impractical, ADR amends
the criterion to the highest completed rung." The harness
(`scripts/soak.ts`, hermetic + determinism lanes) records seed lane,
git rev, cycles, per-cycle exit codes, and wall-clock honestly; the
determinism lane's verdict is the replay evidence per cycle.

Completed rungs: smoke (session-3 re-run at rev `d592c42e`, 14 lane
runs, 0 failures; no new soak run in session 4 — owner directed no
soaks) and 1h at rev `2de7ad83` (509 lane runs, 0 failures,
receipt merged at `docs/soak/1h/receipt.json`; integrity re-checked
PASS post-run in session 4). The 24h/7d rungs need multi-day
unattended wall-clock beyond session capacity, and the real-LM lane
needs provider credentials that are not present in the environment
(no LM keys). Claiming the ladder without the receipts would fabricate
duration the harness exists to prove.
## Decision
The P9 exit criterion is amended to the highest completed rung: **1h**.
24h, 7d, and the real-LM lane are deferred, not claimed. Revisit
triggers, each observable:
- 24h: an owner-scheduled unattended day run
  (`pnpm soak --minutes 1440 --rung 24h`) with its receipt merged.
- 7d: after a green 24h rung, the same mechanism at `--minutes 10080`.
- Real-LM lane: provider credentials present in the environment, plus
  a named lane entry in `scripts/soak.ts` (the current lanes are
  seeded/mock by construction; real-LM is new lane work, not an env
  flag).
## Consequences
### Positive
- The ladder stays honest: every claimed rung has a merged receipt
  with rev, cycles, and per-cycle verdicts
- P9 closes procedurally with its deferrals named, matching the
  ADR 0009 (Docker) pattern
### Negative
- Day-scale unattended behaviour (leaks, drift, slow divergence) is
  unobserved beyond 1h; TODO15's week-unattended exit criterion
  remains evidenced only to the 1h rung
## References
- TODO16 P9, §1.10, §6 risks; `docs/soak/1h/receipt.json`,
  `docs/soak/smoke/receipt.json`; ADR 0009 (deferral pattern)
