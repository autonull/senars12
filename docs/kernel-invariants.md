# Kernel Invariants — K1–K9 map (TODO15 S0.3)

**Generated:** by hand from code at S2 exit; the checker-manifest audit below
is machine-checked by `pnpm integrity` (trust row). Regenerate the audit
with `pnpm gate:audit`; this map is the semantic companion.

| # | Invariant | Enforcement (law / gate / test) | Checker manifest (§1.9) |
|---|---|---|---|
| K1 | Zero kernel imports from any cognitive segment (faculties/lm/logics/nar/metta) | `pnpm core:no-cognitive` (hard-fail, CI + architecture gate group); `scripts/core-no-cognitive.ts` | `external-runner` (kernel surface) |
| K2 | Gates are the only log writers | `docs/GATE_AUDIT.md` (`pnpm gate:audit`: gate implementations + log-writer enumeration); `senars integrity` ungated-writes metric (`attention:write-surface`); proposal judge is the only proposal write path (§1.2) | `external-runner` |
| K3 | Total admission: charge or explicit refusal | Laws `gate-fail-closed`, `budget-conservation` (`src/verification/laws/`); `tests/gates/totality-liveness.test.ts` | `external-runner` (law battery) |
| K4 | Classes disjoint; cross-class writes table-governed | Mutation-class table (`MUTATION_CLASSES`, genome) + stage-1 effect check (`packages/kernel/src/admission.ts` `checkEffects`); epistemic-firewall bench `tests/unit/governance/mutation-classes.test.ts` (reward barred from belief/goal) | `external-runner` |
| K5 | Every artifact revertable; revert is an event | `RevisionHistory` contract (kernel) — rule table + knobs migrated; repertoire rollback/remove as fold events; contract tests `tests/nar/todo29a-a2.test.ts`, `tests/unit/config/parameter-table.test.ts`, `tests/unit/kernel/revision-history.test.ts` | `external-runner` |
| K6 | Nothing grades itself (graded↔grader import-graph disjoint) | Checker manifests below, audited by `senars integrity` trust row (import disjointness scan) | all four |
| K7 | Truth/dispatch tables are loaded data, independently verified | Laws `truth-algebra`, `verify-derivation` + drift test against `src/rules/verifier-truth-table.ts` (transcribed copies; drift declared) | `verifier-truth-table` |
| K8 | The empty profile runs (accepts, spends, records, derives nothing) | Pure-kernel bench `tests/kernel/pure-kernel.test.ts`; empty profile legal (`instantiateProfile`, §1.5) | `external-runner` |
| K9 | Evidence never launders across kinds/projections | Laws `stamp-causality`, `projection-no-laundering` (confidence/kinds/independence clauses); stamp-DAG traversal bench `tests/unit/kernel/stamp-traversal.test.ts` | `verifier-truth-table`, `standing-law-tests` |

## Checker manifests (§1.9)

One construction rule: for every graded surface there is a checker whose
imports exclude the graded code, with a drift/vector pin. Manifests are
genome data (`CHECKER_MANIFESTS` in `src/formats/genome/defs.ts` →
generated); `senars integrity` scans checker imports against
`allowedImports`/`gradedPaths` and fails on overlap.

| Surface | Checker | Checker paths | Graded paths | Vector pin |
|---|---|---|---|---|
| kernel | `external-runner` | `.github/workflows/ci.yml` | `packages/kernel/` | battery digest per run (S5.1) |
| logic-verifier | `verifier-truth-table` | `src/rules/verifier-truth-table.ts` | `src/logics/` | transcribed table (drift test) |
| heads | `fit-j` | `docs/fit-j/eval-set.jsonl` | head-training/train modules | eval-set sha256 (frozen) |
| standing | `standing-law-tests` | `tests/unit/admit/standing.test.ts` | — (unit surface: `src/admit/standing.ts` allowed) | law expectations in test |

## Audit procedure

1. `pnpm integrity` — trust row scans every manifest: checker imports
   resolving into `gradedPaths`, or outside `allowedImports` under `src/`,
   are violations (blocking).
2. `pnpm gate:audit` — regenerates the gate/log-writer enumeration (K2).
3. `pnpm gate:obligations-battery` — law battery incl. K3/K7/K9 modules.
4. `pnpm cells:gate` — profile cells incl. K8-adjacent pure-kernel bench.

New graded surfaces join by adding a manifest row (genome) + pointing the
checker at data/tests whose imports stay inside the declared surface.
