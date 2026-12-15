# @senars/nar — public API

## `.`

_Re-export barrel._

## `./config`

- `RLFPConfig`

- `SystemOneFileConfig` — File-validated System One config (zod-inferred, single source of truth — G6).

- `SystemOneRuntimeConfig` — Runtime config extending the file config with injected runtime objects.

- `SystemOneConfig` — Back-compat alias for the runtime config.

- `NARConfig`

- `validateNarConfig`

- `resolveRng` — Normalize an injected RNG to its draw function, remembering any stateful handle.

- `rngBoundaryPort` — The boundary ports for the owned RNG: position round-trip, or an honest no-op.

## `./core`

- `NAR`

- `NarEventBus`

## `./kernel`

_Re-export barrel._

## `./nar-execution`

- `CognitiveStateSummary` — Cognitive state summary for observability

- `NARExecutionOptions`

- `NARExecution`

## `./nar-io`

- `SerializedNARState`

- `NARIO`

## `./nar-lm`

- `LMEnrichmentStats`

- `FeedbackStats`

- `NARLMSystemOneDeps` — F5: System One accessors wiring the adapter-driven consumers (shadow conflict head, novelty gate).

- `NARLM`

## `./nar-presets`

- `SeNARSOptions`

- `createNAR` — Default kernel: LM rules on, isolated provider registry/event bus.

- `createBotNAR` — Bot kernel: no LM wired, default limits.

- `createMinimalNAR` — Minimal kernel: tiny budgets, no throttle.

- `createTestNAR` — Deterministic test kernel: decay off, small depth, optional LM.

## `./system-one-wiring`

- `SystemOneWiringDeps`

- `SystemOneWiring`

- `wireSystemOne`

## `./trace`

- `formatFlameChart`

- `summarizeRegions`

## `./trace/phase-timer`

- `PhaseEntry`

- `PhaseTimerSummary`

- `summarizeRegions` — Pair each region's `end` with the innermost open region of the same name, the

- `formatFlameChart`
