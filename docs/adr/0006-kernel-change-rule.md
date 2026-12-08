# ADR 0006: Kernel Change Rule

## Status

Accepted

## Context

The kernel (`src/kernel/`) is the L0 foundation every other layer depends on
(TODO15 §1.1 DAG, D12 placement honesty): it names no cognitive concepts, owns
primitive types and machinery only, and is replayed deterministically by every
profile. A semantic change there silently invalidates law tests, replay
equivalence, and the mutation-class guarantees built on top of it — TODO15
§0.3 R2 already freezes working-engine semantics, but the kernel itself had no
recorded change process.

## Decision

A change to kernel semantics (types, stamp/truth/trust algebra, admission
stages, budget arithmetic) lands only with all three:

1. **An ADR** in `docs/adr/` (next number, template `0000-template.md`)
   recording context, decision, and consequences.
2. **The full law battery green** — `pnpm gate:obligations-battery` plus the
   kernel law tests under `tests/unit/kernel/` and `tests/kernel/`.
3. **Replay equivalence** — `pnpm test:determinism` (or the hermetic replay
   gate) green, proving the change does not alter replays of existing logs.

Loaded-data changes (genome tables, trust ceilings, class rows) are not kernel
semantic changes and do not require an ADR; they land as data with their
consumer tests.

## Consequences

### Positive

- Kernel changes are reviewable as spec changes, not incidental refactors
- Replay/law regressions surface in the same commit that causes them

### Negative

- Small kernel fixes carry ADR + battery overhead
- Replay-equivalence runs add latency to kernel-touching changes

## References

- TODO15.plan.md §1.1 (dependency DAG), §0.3 R2 (working-engine freeze)
- ADR 0002 (import boundary gates)
