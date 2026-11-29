# TODO6.md — Observation System Fixes & System Hardening

## Context

The observation system **runs** but produces **meaningless results** because:
1. Scenario execution injects all at once (ignores `interval`)
2. Event type mapping is wrong (`conflict:detected`/`belief.revised` don't exist)
3. No NAL-level contradiction detection exists
4. "Crashed: unknown" false positive

The observation system itself discovered these issues — we must **keep using it** to find more.

---

## 🎯 Priority 1: Observation System Core Fixes (Blocking for Valid Results)

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **O1** | Implement interval-based belief/question injection in `runScenario` | `src/tools/adapters/scenario-execute.ts` | M | Beliefs injected at specified intervals during run |
| **O2** | Fix event type mapping: use actual NAR events (`derivation:record`, `nar:derivation`, `contradiction`, `cycle:state`) | `src/tools/adapters/scenario-execute.ts`, `observe/src/checks.ts` | M | Cognitive events & contradictions captured correctly |
| **O3** | Implement NAL contradiction detection (emit `conflict:detected` or similar when NAL detects contradiction) | `src/rules/impls/processor.ts`, `src/memory/concept.ts`, `src/types/events.ts` | L | Contradictions detected within NAL, not just cross-engine |
| **O4** | Fix "Crashed: unknown" — show actual error or "No crash" | `observe/src/checks.ts` line 22, `src/tools/adapters/scenario-execute.ts` validator | S | Clear crash/no-crash reporting |
| **O5** | Add `belief.revised` / `belief.added` events to NAR event bus | `src/memory/memory.ts`, `src/memory/concept.ts`, `src/types/events.ts` | M | Scenario validator can track derivations |

**Dependencies:** O1 → O2 → O3, O4 independent, O5 enables O2

---

## 🎯 Priority 2: Observation Program Improvements

| Task | Description | Files | Effort |
|------|-------------|-------|--------|
| **P1** | Add `auto` program that generates scenarios via `scenario-gen` tool | `observe/programs.json`, `observe/src/programs.ts` | S |
| **P2** | Add `multi_engine` program testing NAL + System One + MeTTa interaction | `observe/programs.json`, `observe/src/programs.ts` | M |
| **P3** | Add `long_run` program (1000+ steps) for stability/regression | `observe/programs.json` | S |
| **P4** | Make `keyframeMarks` emit actual marks during injection/check points | `observe/src/run/record.ts`, `observe/src/recorders.ts` | M |

---

## 🎯 Priority 3: Observation Infrastructure Hardening

| Task | Description | Files | Effort |
|------|-------------|-------|--------|
| **I1** | Fix ConsoleRecorder "Failed to start console recording" | `observe/src/console-recorder.ts` | S |
| **I2** | Add UI surface recording for `live` lane programs | `observe/src/ui-recorder.ts`, `src/bin/commands/demo/tour-controller.ts` | M |
| **I3** | Make `runScenario` return actual `ScenarioResult` with `criteria_results` populated | `src/tools/adapters/scenario-execute.ts` | M |
| **I4** | Add derivation count & contradiction count to `cycle:state` event for real-time checks | `src/types/events.ts`, `src/nar/core.ts` | S |
| **I5** | Implement `specific_belief_derived` validator check | `observe/src/checks.ts` | S |

---

## 🎯 Priority 4: System Hardening (Discovered During This Work)

| Task | Description | Files | Effort | Origin |
|------|-------------|-------|--------|--------|
| **H1** | Fix package.json exports (remove `@senars/*` from root) — done but verify | `package.json` | S | Vite config error |
| **H2** | Add `playwright-core` to deps — done but verify | `package.json` | S | Demo import error |
| **H3** | Fix `llama-runtime-dispose` test isolation — done but verify | `tests/nar/llama-runtime-dispose.test.ts` | S | Test pollution |
| **H4** | Fix `cognitiveClients` undefined in UI server — done but verify | `ui/src/server/index.ts` | S | Test crash |
| **H5** | Fix `observe` package.json exports with `.js` conditions — done | `observe/package.json` | S | Vite resolve error |
| **H6** | Extract `LM_PROVIDER_NAMES` to shared constants — done | `src/lm/providers/constants.ts` | S | Circular import |
| **H7** | Add LM_PROVIDER=mock default for hermetic tests — done | `vitest.config.ts`, `tests/setup/vitest-setup.ts` | S | Test config |

---

## 🎯 Priority 5: NAL Core Fixes (Required for Valid Observation)

| Task | Description | Files | Effort | Origin |
|------|-------------|-------|--------|--------|
| **N1** | Emit `belief.revised` event when concept revises belief | `src/memory/concept.ts`, `src/types/events.ts` | M | O2, O5 |
| **N2** | Emit `belief.added` event when new belief admitted | `src/memory/concept.ts`, `src/types/events.ts` | M | O2, O5 |
| **N3** | Emit `derivation:record` / `nar:derivation` for each derivation | `src/rules/impls/processor.ts`, `src/types/events.ts` | M | O2 |
| **N4** | Implement NAL contradiction detection (not just MeTTa) | `src/reflex/Negotiator.ts`, `src/types/events.ts` | L | O3 |
| **N5** | Add `conflict:detected` event for NAL contradictions | `src/types/events.ts`, emit in processor | M | O2, O3 |

---

## 🎯 Priority 6: Verification & Continuous Discovery

| Task | Description | Files | Effort |
|------|-------------|-------|--------|
| **V1** | Run all 7 observe programs after O1-O5, verify meaningful results | — | M |
| **V2** | Add `observe run --program all` command | `src/bin/commands/observe/index.ts` | S |
| **V3** | Create observation CI gate: all programs must pass `warn` or better | `.github/workflows/` | S |
| **V4** | Use observation system to test LM integration (NL→NAL, NAL→NL) | New programs | L |
| **V5** | Use observation system for MeTTa integration testing | New programs | L |

---

## 📋 Execution Order (Optimized for Discovery)

```
Week 1:  O1, O2, O4, O5    → Event capture works
Week 2:  O3, N1-N5         → Contradiction detection works
Week 3:  P1-P4, I1-I5      → Programs & infrastructure solid
Week 4:  V1-V3             → Verification gate
Week 5:  V4-V5             → LM/MeTTa integration testing
```

---

## 🔬 Scientific Validation Gates (Observation-Driven)

| Gate | Requirement | Verification |
|------|-------------|--------------|
| **Event Capture** | All 7 programs capture >0 cognitive events | `observe run --program all` |
| **Contradiction Detection** | `contradictory_sensors` detects contradiction within 10 steps | Check `contradiction_detected_within` passes |
| **Derivation Tracking** | `min_derivations` passes for all programs | Check `derived_beliefs` count |
| **No False Crashes** | `no_crash` passes for all programs | Check "Crashed: unknown" eliminated |
| **Interval Injection** | Beliefs injected at specified intervals | Verify event timestamps |

---

## 📜 Milestone Definition of Done

| Milestone | Demo Script | Status |
|-----------|-------------|--------|
| **Obs-1**: Event Capture | `pnpm senars observe run --program all` → all show events | ⏳ |
| **Obs-2**: Contradiction Detection | `contradictory_sensors` passes | ⏳ |
| **Obs-3**: Full Program Suite | All 7 programs pass/warn (no fail) | ⏳ |
| **Obs-4**: LM Integration | New program testing NL→NAL→NL | ⏳ |
| **Obs-5**: MeTTa Integration | `cross_engine_sync` passes | ⏳ |

---

## 📁 Key Files (Active Development)

```
observe/
  src/
    run/index.ts                 # Main orchestration
    run/record.ts                # Scenario execution
    checks.ts                    # Validators & findings
    programs.ts                  # Program definitions
    programs.json                # Program configs
    schema.ts                    # Types
    bundle.ts                    # Bundle I/O
  programs.json                  # Edit for new programs

src/tools/adapters/
  scenario-execute.ts            # Scenario runner (FIX: interval injection)
  scenario-profiles.ts           # Profile definitions

src/types/events.ts              # NAR event map (ADD: belief.added, belief.revised)
src/memory/concept.ts            # Belief revision (EMIT: events)
src/memory/memory.ts             # Revision callback (EMIT: events)
src/rules/impls/processor.ts     # Rule application (EMIT: derivation events)
src/reflex/Negotiator.ts         # Contradiction detection (EMIT: conflict events)

src/bin/commands/observe/index.ts # CLI entry
```

---

## 🎯 How We Discovered These Issues

**Using the observation system itself:**

```bash
# 1. Run a program
pnpm senars observe run --program contradictory_sensors

# 2. Inspect the bundle
cat .cache/observations/<runId>/checks.json
cat .cache/observations/<runId>/repair-task.json
cat .cache/observations/<runId>/manifest.json

# 3. Found issues:
#    - cognitive_events: 0 (no events captured)
#    - contradictions_detected: 0 (no contradiction events)
#    - derived_beliefs: [] (wrong event types)
#    - "Crashed: unknown" (false positive)

# 4. Trace to root cause:
#    - scenario-execute.ts injects all at once
#    - listens for non-existent events
#    - NAR doesn't emit belief.added/revised
```

**This is the loop:** Run → Inspect → Fix → Re-run → Discover next issue.

---

## 📝 Notes

- The observation system is our **primary debugging tool** — not a separate test suite
- Every fix should be verified by re-running the observe programs
- New programs should be added for every new capability (LM, MeTTa, autonomy, etc.)
- Repair tasks are the **actionable output** — they drive the self-improvement loop