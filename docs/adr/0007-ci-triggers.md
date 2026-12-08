# ADR 0007: CI Triggers Stay Manual-Dispatch (Protected Environment)

## Status

Accepted

## Context

TODO15 decision D4 left CI trigger policy open until S5. The workflow
(`.github/workflows/ci.yml`) currently runs on manual dispatch only —
automatic push/PR runs are paused, with every job and gate unchanged.
S5.2 needs a protected environment whose green run mints
`external-runner` evidence for kernel-tier proposals
(`src/governance/kernel-runner.ts`): a runner anyone can trigger by
pushing is not protected, and a runner nobody can trigger cannot mint
evidence on demand.

## Decision

CI triggers remain **manual-dispatch only** until the first governed
self-merge (S5.3) is proven end-to-end. The manual-dispatch runner is
the S5.2 protected environment: a human explicitly runs CI, its green
result is the external-runner evidence kernel-tier proposals present
at the trust floor. Automatic push/PR triggers are revisited only after
S5.3, as their own decision.

## Consequences

### Positive

- The evidence-minting runner is human-gated by construction
- No change to existing gates or their results

### Negative

- Pushes get no automatic CI signal until S5.3
- Kernel-tier evidence requires an explicit dispatch round-trip

## References

- TODO15.plan.md D4 (S5.5), §1.3 kernel row, S5.1–S5.3
- ADR 0006 (kernel change rule: ADR + law battery + replay equivalence)
