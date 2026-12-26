# ADR 0021: P7 Optional Exceedance Surfaces

## Status
Accepted (P7)

## Context
P7 asks for learning/improvement, multi-agent delegation, an optional MeTTa tool, NAL evidence transformation, and governance/budget visibility without making Stage C mandatory or destabilizing the NAR-first baseline. Existing packages supplied RLFP preferences, proposal routers, shadow worktrees, budget/gate telemetry, and a native MeTTa evaluator, but no bounded, capability-gated UI surfaces in `ui/src/server`.

## Decision
1. **Pure substrate in `@senars/agent/capabilities`.** `exceedance.ts` provides `createLearningQueue`, `createDelegationPlanner`, `createCognitionOps`, `transformNalEvidence`, and `createGovernanceMeter`. All inputs and outputs are bounded, deterministic under injected clocks/ids, and reject invalid roles, depth/child limits, malformed Narsese and oversized inputs with `ExceedanceLimitError`.
2. **Independent opt-in.** Four `adaptive` config sections (`learning`, `delegation`, `cognition`, `governance`) default to `enabled: false` across all presets and map to `SENARS_ADAPTIVE_*` env vars and catalog fields. `cognition.mettaTool` and `cognition.nalTransformation` are separately switchable. Optional `supports` flags in `@senars/protocol` plus `FRAME_CAPABILITIES` guards make disabled features return typed `not_available` errors.
3. **Runtime composition.** `AdaptiveRuntime` exposes `exceedance()` ops, adds a `delegate` builtin that spawns bounded child runs (`parentId`, `role`, `budget`, max depth/children/steps), charges `AdaptiveUsage` tokens and steps to per-run budgets, and stops non-fatally on `budget.deny`. Learning proposals require `ApprovalService` consent before `apply`. Cognition falls back to `knowledge.metta` when no evaluator is injected.
4. **Surfaces.** Ten `toServer` frames and ten `toClient` frames flow through `PROTOCOL_SPECS`, `SERVER_HANDLERS`, store atoms and an **Exceed** tab in `s-runs-panel`; run rows show delegation role, parent/children links and budget usage.
5. **Golden F3.** The Playwright agent server registers a deterministic scripted Adaptive backend beside NAR; `/test/reset-all` reselects the NAR backend so existing golden flows stay isolated.

## Consequences
### Positive
- Stage C behavior is demonstrable offline with scripted provider turns and no LM credentials.
- Disabled features are unreachable at the frame guard, not merely hidden in the UI.
- Steering input persists in loop state until consumed, fixing a race that dropped `agent.pending` visibility during rapid background wakes.

### Negative
- Delegated child runs share the parent runtime's injected generator and a `send`/`nop`-only tool snapshot; there is no cross-process agent fleet.
- Applying a learning proposal records an audited decision, not a source-level self-modification; source changes remain on the shadow-worktree path.
