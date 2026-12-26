# ADR 0022: Provider Spend Telemetry and Bounded Shadow-CI Self-Modification

## Status
Accepted (P7 closeout)

## Context
Flow 7 asks for provider pick/health/fallback/timeout/spend in one settings surface, while flow 11 asks for a self-modification proposal backed by a diff and shadow CI results before approval. P7 delivered provider watchdogs/backup, per-run governance budgets and approval-gated learning proposals, but had no cumulative model spend readout and no path from a learning proposal to the repository's existing `ShadowWorktreeManager` + `shadowChange` boundary.

## Decision
1. **Runtime spend accumulator.** `AdaptiveRuntime` records every primary and backup model call in `AgentStatus.spend` (`calls`, `tokens`, `inputTokens`, `outputTokens`, `latencyMs`, `lastLatencyMs`, `backupCalls`, `failures`, `provider`, `model`, `lastAt`) independently of governance budgets. A single `s-provider-spend` component renders it in both the provider overlay and the Provider section of `config-hud`.
2. **Optional shadow-CI port.** `ShadowCiRunner` (`validate`/`land`) is injected into `AdaptiveRuntime`; `createShadowCiRunner` in `ui/src/server/backends/shadow-self-mod.ts` uses `withShadowWorktree`, `shadowChange`, `ShadowWorktreeManager.runTestsInWorktree` and `getDiff`. Paths are constrained to configured source roots (default `packages/agent/src/capabilities/`, `packages/tools/src/adapters/`), `.ts` only, relative, no `..`, max 4000 chars. Landing requires a `high`-risk `ApprovalService` verdict and passing shadow tests/typecheck/lint; a failing run leaves the proposal `proposed` with its `ShadowCiResult` attached.
3. **Capability guard.** `supports.selfMod` is true only when `adaptive.learning.enabled` and a `ShadowCiRunner` is injected. `selfmod.status` and `selfmod.propose` frames use the standard `not_available` guard; the Exceed tab shows the patch path, shadow CI verdict and a validation form only when enabled.

## Consequences
### Positive
- Spend and latency are visible next to provider/timeouts settings without credentials or a provider stack.
- Source-level self-modification reuses the same shadow worktree, CI and approval boundary as the NAR self tools; no parallel validation path.

### Negative
- Spend is per-process runtime telemetry, not a persistent billing ledger; it resets on restart.
- Shadow CI is not wired into the default UI server; deployments must inject a runner and approval service to enable source patches. The Playwright agent server injects a scripted `ShadowWorktreeManager` (real `createShadowCiRunner` + approval gate, stubbed worktree/CI) so F3 demonstrates the flow offline.
