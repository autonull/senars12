# ADR 0008: CI Triggers — Push/PR Signal + Manual-Dispatch Protected Evidence Run
## Status
Accepted (supersedes ADR 0007's manual-only posture)
## Context
ADR 0007 kept CI manual-dispatch-only until the S5.3 governed self-merge
was proven. S5.3 is proven (TODO15 complete; self-merge receipts in the
log lineage, integrity evolvability PASS). Manual-only CI since then
cost push/PR signal for no remaining evidence benefit: the protected
environment ADR 0007 wanted is a property of *which run mints
`external-runner` evidence*, not of suppressing all automatic runs.
## Decision
CI (`.github/workflows/ci.yml`) runs on `push` and `pull_request` as
signal, and retains `workflow_dispatch` as the protected evidence run:
only a manual dispatch from a protected ref mints `external-runner`
stamps for kernel-tier proposals. Automatic runs never mint evidence.
The evidence semantics are unchanged (TODO16 §1.10); only the trigger
set grows. Reverting is deleting the two trigger lines.
## Consequences
### Positive
- Pushes/PRs get gate signal immediately; the R10/R11-class reds that
  sat unnoticed under manual-only are caught at push time
- Evidence minting stays human-gated by construction
### Negative
- CI minutes on every push/PR until trigger scope is narrowed
## References
- ADR 0007 (manual-only, superseded); TODO16 P3, §1.10
- `scripts/lib/core/gates.ts` (registry; `scripts/gates.ts` still checks
  every registered gate name appears in `ci.yml`)
