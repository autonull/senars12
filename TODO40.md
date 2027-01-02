# TODO40.md — Remaining work collected after TODO39

**Purpose:** Consolidate and reprioritize work left after TODO39 refinement
iterations. TODO39 remains the historical plan; this file is the active tracker.

Read with `AGENTS.md`, `AGENTS.ui.md`, and `TODO39.md` for completed context.

## Priorities

### P1 — Known correctness / workflow debt

- **Root D17 test debt:** `tests/nar/todo17b-bounded.test.ts` fails because
  `Memory.recordRevision` is missing. Fix if low-risk; otherwise add an explicit
  skip with a follow-up marker so full root suites report honestly.
- **Visual milestone review:** perform the deferred explicit screenshot refresh
  for dark, light, narrow/phone, and Systems density when requested. Use it to
  decide whether 13 Systems panels stay in one grid or move to grouped/tabbed
  sub-sections (`TODO39.md` §7).
- **Stale TODO39 follow-ups:** remove or correct the detached-transport
  follow-up wording from Iteration 9/10 now that Iteration 11 added the bridge.

### P2 — Consolidation and boundary cleanup

- **Adaptive runtime consolidation:** `adaptive-runtime.ts` still holds the main
  execute loop, run lifecycle, wake scheduling, checkpoint orchestration, and
  prompt/tool snapshots (~1k lines). Extract only cohesive, independently
  testable seams; avoid fragmenting private orchestration state.
- **Core/UI availability boundary:** add additive typed inspection/availability
  getters (or readonly snapshots) so UI modules stop encoding fallback reasons
  against `*Like` casts. Broaden backend snapshot getters incrementally in small
  batches; keep fallback wording honest and test-locked.
- **Contract package coherence:** make `ui-contract` source/dist expectations
  explicit and consistent with UI `src` aliases whenever contract tests/build
  paths are touched.

### P3 — Optional / deferred

- **Bundle-size follow-ups:** only measured wins after explicit need. Bundle
  caps/gates stay frozen; do not reinstate them preemptively.
- **Broad cross-package Core refactors:** defer to a dedicated plan beyond the
  recorded availability/snapshot suggestions.
- **Detached transport probing:** live probing works through the shared
  connection bridge; a real service bridge contract is only needed if detached
  transports become configurable from the UI process.
- **Visual matrix expansion:** add cells only for genuinely new layout/state
  classes.

## Rules

- One shippable, revertible change set per iteration.
- Keep UI/root typecheck and focused tests green at each commit.
- Preserve honest capability statuses, explicit unavailable reasons, URL
  presets, reasoner-only paths, accessibility, and inspector fields/actions.
- Visual pixel capture stays milestone-driven, not a routine gate.
