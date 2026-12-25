# ADR 0016: Adaptive Loop State, Waits and Runs (P4)

## Status
Accepted (P4)

## Context
`TODO.iter.1.md` §5.4 and §9 require Iter-style loop semantics in the Adaptive backend: one canonical bounded experience, user-task vs observation distinction, `nop`/fast-step durable slow waits, restart restoration, background runs with steer/pause/abort/resume, and human approvals. NAR backend behavior stays unchanged.

## Decision
1. **Pure state machine.** `packages/agent/src/capabilities/loop.ts` owns `LoopState` (`post_task_mode`, `autonomous_steps`, `new_burst`, `pending_event_append`, optional persisted `wait`/`pendingInput`), upstream control/retry constants (§5.9), `parseChannelEvent`, `appendChannelEvent`, `prepareRequest`, `applyToolBatch`, and `nextWait`. Unit tests pin the upstream semantics.
2. **Runtime.** `AdaptiveRuntime` (`ui/src/server/backends/adaptive-runtime.ts`) persists `loop_state.json`, `experience.json`, `activity.json` and `runs/<runId>.json` atomically (tmp+rename) under `adaptive.workspaceRoot`. `createAdaptiveBackend` stays synchronous and delegates to it. Repo tools/channels/transformations are discovered before each step; running generation keeps its immutable tool snapshot.
3. **Pacing and wake.** `nop` or `MAX_FAST_STEPS` enters a durable slow wait with a persisted deadline; enabled channels are polled in deterministic name order, channel errors become temporary context, and waits resume from state after restart. Interrupted `running` runs become `waiting` with `uncertain: true` and are never silently replayed.
4. **Protocol and UI.** `agent.run.control`, `approvals.list`/`approvals.resolve` and their response frames are added to the single `PROTOCOL_SPECS` table, `SERVER_HANDLERS`, capability guards, and client atoms. `AgentBackend` adds `runControl`, `approvals`, `onUpdate`, `onEmit`. `s-runs-panel` in Work status shows runs, pending input, approvals and activity, with steer/pause/abort/resume and allow/deny controls.
5. **Tool policy.** Tool calls are truncated to `MAX_TOOL_CALLS` before execution; args are validated against the strict object schema; unknown tools, invalid args and execution errors become tool results. Assistant text without a tool call is never delivered: the undelivered suffix is appended to experience and one retry with the upstream no-tool instruction runs.

## Consequences
### Positive
- Deterministic loop semantics with injectable clock/sleep/generate/channel doubles; no credentials required.
- Background deliveries stream to connected clients via `onEmit`; restart restores mode, pending input, memory projection and enabled components.

### Negative
- Approval requests are in-memory; pending approvals from before a restart are not restored (associated runs stay `needs_approval` in persisted state until resolved or aborted).
- Channel polling uses `slowStepDelayMs`, not OS-level event notification.
