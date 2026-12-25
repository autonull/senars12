# ADR 0014: Adaptive Agent P0 Architecture and Gate Results

## Status
Accepted (P0)

## Context
`TODO.iter.1.md` requires a second peer agent backend, bounded execution for
agent-authored components, and provider resilience, without a second host,
runtime, scheduler, or UI framework. Four timeboxed gates (G1–G4) decide whether
the full Stage A/B plan proceeds as designed.

## Decision
1. **Backend port (G1).** `AgentBackend` lives in `@senars/protocol/index`
   (`packages/protocol/src/backend.ts`): identity, `AgentCapabilities`,
   `status()`, `activity()`, `pendingInput()`, optional `chat()` and `runs()`.
   `AgentCapabilities` keeps the existing eight required flags and adds optional
   capability flags (`projection`, `control`, `runs`, `approvals`,
   `adaptiveStatus`, `sessions`, `components`, `memory`, `context`, `knowledge`,
   `channels`). `BackendRegistry` in `ui/src/server/backends/registry.ts`
   resolves/selects backends, validates capabilities, and returns typed
   `server.error` (`not_available`) for unsupported frames. `NAR` remains the
   default backend; `Adaptive` is injected via `StartUIOptions.backends` and is
   off by default. When a backend is active, WebSocket frames go through the
   protocol catalog instead of the no-agent echo branch; NAR behavior is
   unchanged. New capability-gated frames: `agent.select`, `agent.status`,
   `agent.activity`, `agent.runs`, `agent.pending`.
2. **Bounded executor (G2).** `runBoundedCode` in
   `packages/capability/src/executor.ts` runs compiled JS in a fresh
   `node:worker_threads` worker with a `node:vm` context created with
   `codeGeneration: { strings: false, wasm: false }`, `resourceLimits` memory
   caps, wall-clock timeout via worker termination, and output truncation by
   Unicode code points. No `process`, `require`, `fetch`, or host globals are
   exposed; host access is an explicit allowlisted capability bridge
   (`callTool`, `now`, `readFile`, `writeFile`, `send`, `exec`). Typed errors:
   `ExecutionTimeoutError`, `ExecutionMemoryError`,
   `ExecutionCapabilityError`, `ExecutionError`. This is capability-scoped
   isolation, not an OS security boundary.
3. **Transpiler and module home.** Agent capabilities live under
   `packages/agent/src/capabilities/` with substrate additions in existing
   workspaces. TS→JS compilation uses the existing `typescript` API at runtime
   (already a dev dependency, no new runtime package); `esbuild` is only a
   fallback if the compiler API proves unavailable in the packaged runtime.
4. **Provider policy (G3).** `packages/lm/src/service/watchdog.ts` provides
   independent first-token, stall, and total watchdogs over one `AbortSignal`,
   refusal/filter/empty classification, and one backup attempt with primary
   error preservation on double failure. `createMockModel` is extended with
   scripted `toolCalls`, `refusal`, `delayMs`, and `fail` for deterministic
   tests/demos; it remains an injected test double only (ADR 0013).
5. **Config skeleton.** Top-level `adaptive` section in `@senars/config`
   (`packages/config/src/adaptive.ts`), defaults off, aligned with §5.8–§5.9
   bounds; generated config artifacts refreshed by `pnpm config:generate`.

## Gate Results (P0)
| Gate | Result | Evidence |
| --- | --- | --- |
| G1 | Pass | `ui/tests/server/backend-registry.test.ts`: Adaptive chat/status/activity/runs over WS with `projection === undefined`; capability guard rejects `cycle.step`; NAR adapter capabilities unchanged. |
| G2 | Pass | `tests/unit/capability/executor.test.ts`: injected tool succeeds; `process`/`require`/`fetch`/dynamic codegen blocked; ungranted capability denied; hanging worker terminated; output truncated. |
| G3 | Pass | `tests/unit/lm/watchdog.test.ts`: streamed unexecuted tool calls; independent watchdog phases; stalled stream cancellation; refusal classification; one backup attempt and double-failure primary preservation. |
| G4 | Deferred | Value review is gated on the Stage A labeled offline demo (§7.2). |

## Consequences
### Positive
- NAR default path and existing UI/server behavior are untouched.
- Capability-unsupported requests return typed errors instead of crashes.
- Tests prove isolation and provider resilience without live credentials.

### Negative
- Adaptive chat is a labeled skeleton in P0; real loop, tools, and channels land in P2/P4.
- `runBoundedCode` does not yet expose scoped filesystem/exec bridge handlers; those are wired in P2 with approval checks.
