# ADR 0020: P6 Closeout — Stream Reconstruction and Config Precedence

## Status
Accepted (P6 closeout)

## Context
P6 left three non-P7 gaps: no visual-lane baseline for the new `adaptive-knowledge-curation` Journey cell, no reconstruction of fragmented streaming tool calls, and no tested precedence between file and CLI config layers. `AdaptiveRuntime` consumed a whole-turn `Promise<AdaptiveModelTurn>` seam, so streamed `tool-input-start`/`delta`/`end` chunks, reasoning and token usage had no home.

## Decision
1. **Stream reconstruction.** `ui/src/server/backends/adaptive-stream.ts` defines `createStreamAccumulator`/`accumulateStreamChunks` over a structural chunk union compatible with both AI SDK provider V3 `LanguageModelV3StreamPart` and `fullStream` parts (`text-delta`, `reasoning-delta`, `tool-input-*`, `tool-call`, `finish`, `error`). It deduplicates explicit `tool-call` chunks against accumulated deltas, drops incomplete or malformed calls with warnings, and preserves reasoning and normalized usage. `callModelWithWatchdog` wraps either a promise turn or an async chunk stream with `createStreamWatchdog`, calling `observe()` on every chunk so first-token/stall/total timeouts stay independent. `AdaptiveRuntime` accepts both shapes and stores `reasoning`/`usage` on assistant experience entries (honoring `experience.keepReasoning` via `appendExperience`). `createMockModel` gains `fragmentToolCalls` and `reasoning` streaming options for scripted tests.
2. **Config precedence.** `--config <path>` is parsed by `parseCommonFlags` and threaded through `createAgentFromEnv` → `loadConfig`, overriding `SENARS_CONFIG` and the default file. `resolveNarOverrides` fixes the order schema defaults → file → env → CLI `narConfig`, including `systemOne`, before any runtime UI `config.set` override. A layering test in `tests/unit/config/adaptive-precedence.test.ts` exercises all layers.
3. **Visual baseline.** `ui/tests/visual/baselines/chromium/adaptive-knowledge-curation-linux.png` is committed after a full package `dist` build (`pnpm publish:build` plus `.mjs` subpath emission for source-tree `exports`) and passes the visual Playwright lane without `--update-snapshots`.

## Consequences
### Positive
- Fragmented provider streams execute only complete, valid tool calls; reasoning and usage are available to the context inspector and experience without extra provider coupling.
- Chunk-level stall watchdogs do not cut long streams that keep producing deltas.
- Startup config precedence is explicit and deterministic across file, env, CLI and UI layers.

### Negative
- Partial tool calls interrupted mid-stream are dropped rather than retried, avoiding malformed side effects.
- Reproducing the visual baseline requires a full package `dist` build; `pnpm ui:verify` continues to use source aliases only.
