# ADR 0017: Adaptive Provider Resilience Integration (P5)

## Status
Accepted (P5)

## Context
P0 proved `@senars/lm` watchdog/refusal/backup primitives in isolation (`tests/unit/lm/watchdog.test.ts`), but no agent runtime used them and `adaptive` config had no way to configure a backup pair, tool choice, or watchdog deadlines. §5.7 and §5.8 require these to be configurable and active on the Adaptive path without changing NAR's `LMService`.

## Decision
1. **Runtime integration.** `AdaptiveRuntime` wraps every model call (including retries) with `withWatchdog` (independent first-token, stall, total deadlines over one `AbortSignal`) and `runWithBackup` (one backup attempt on refusal/content-filter/empty/timeout/provider error; double failure throws `BackupError` preserving the primary error). `createAdaptiveBackend` accepts `resilience` (backup generator, timeouts, toolChoice, backup provider/model labels).
2. **Config.** `lmSettingsShape` in `@senars/config` gains optional `backupProvider`, `backupModel`, `toolChoice` (`required|auto`, default `required`) and `timeouts` (`firstTokenMs: 30000`, `stallMs: 10000`, `totalMs: 500000`); `lmResilienceSchema` provides defaults. `SENARS_ENV_MAP` and `.env.example` bind `SENARS_LM_BACKUP_*`, `SENARS_LM_TOOL_CHOICE`, `SENARS_LM_*_TIMEOUT_MS`. `config.set` validates `lm.*` through the same schema and publishes the updated values.
3. **UI.** `LM_RESILIENCE_CONFIG_FIELDS` join the single config catalog under the `llm` protocol category, appear in the Provider settings section, and `agent.status.resilience` drives the `Backup ready` / `Backup used: <reason>` indicator in Work status. Backup activity entries are recorded with reason metadata.

## Consequences
### Positive
- Response policy is deterministic and testable with injected clock, generator and backup doubles; no credentials required.
- NAR `LMService` behavior is unchanged; runtime resilience is scoped to Adaptive generation.

### Negative
- `toolChoice: 'auto'` still enforces the upstream no-tool invariant (one retry with the no-tool instruction) because assistant text without a tool call is never delivered.
- A configured backup provider/model label without an injected backup generator records `Backup unavailable: <reason>` instead of silently succeeding.
