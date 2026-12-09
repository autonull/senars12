# ADR 0013: Mock LM Removed From the Runtime — Real Providers Only
## Status
Accepted
## Context
Owner direction (2026-12-09): the mock LM "is a shortcut that shouldn't
even be an option", and actual LM usage must be tested, not assumed.
Audit found mock woven through the runtime, not just tests: a registered
provider (`LM_PROVIDER_NAMES`), the last rung of every cloud chain
(`builtin:mock`), the default when nothing was configured
(`defaultLocalProvider`), the fallback when health probes failed
(`resolveActiveProvider` → `'mock'`), remediation hints telling users to
`set LM_PROVIDER=mock`, a cortex config enum value, and silent fake
embedding defaults in production memory (`MockEmbeddingGenerator` as the
factory default). Every verify test ran under `LM_PROVIDER=mock`
(vitest env), so the real provider paths were effectively untested by
the gate — the one real-LM lane (`test:e2e:bin`, embedded GGUF) was
orphaned outside `pnpm verify`.
## Decision
- `'mock'` is removed from `LM_PROVIDER_NAMES`, every provider chain,
  the cortex provider enum, and all remediation text. No env var,
  config file, chain, probe fallback, or default resolves to it;
  `LM_PROVIDER=mock` is now an invalid-provider error.
- The local default posture is embedded llama.cpp. With no GGUF
  configured, generation fails loudly at use (missing-model error) —
  never silently fake. Settings resolution itself does not throw for
  "nothing configured" (incidental readers such as the embedding
  runtime must stay safe); explicit invalid values still throw.
- `createMockLMService` / `createMockModel` survive only as test
  doubles: direct construction and injection (`lmService:` seams,
  fake AI-SDK-model registries in tests). They are not reachable from
  any provider selection path. `MockEmbeddingGenerator` likewise:
  direct construction in tests only, never a factory default —
  production memory/oracle defaults now build the real embedder
  (transformers lazily, or embedded-llama via the LM runtime).
- Real LM is exercised by the gate: the e2e tier's bin-lifecycle lane
  boots six bins against the embedded GGUF in child processes
  (in-process generation segfaults vitest workers), and
  `bench:system-one` runs its real-provider leg by default.
- Deterministic suites that need stable LM/embedding behavior inject
  the doubles explicitly at the construction site (route/spend tests
  via a fake registry returning the mock AI-SDK model through the real
  `LMService` routing/spend code; scenario harness via
  `MockEmbeddingGenerator` in `e2eNARConfig`).
## Consequences
### Positive
- A green verify now means the real provider stack was exercised
  end-to-end in at least one lane, and no configuration can silently
  substitute a fake for a model
- Silent-fake embeddings in production memory are gone; retrieval
  quality claims rest on real vectors
- `decayRate` forwarding fixed along the way: AIKR shells dropped the
  knob on the floor (bag defaulted to no time decay), so decay-by-age
  was dead code in every shell until tests demanded it
### Negative
- Tests that relied on ambient env mock needed explicit injection
  (~15 files); suites asserting mock-resolution semantics were
  rewritten to the real semantics
- `pnpm bench:fundamentals:mock` lane keying moved to
  `SENARS_BENCH_MOCK=1` (bench-internal label, not a provider)
## References
- TODO16 P8/R14 lineage, §1.4; owner direction 2026-12-09
- `packages/lm/src/providers/{constants,chains,health}.ts`,
  `packages/lm/src/env-config.ts`, `packages/memory/src/embedding.ts`
- ADR 0011 (local verify is the only runner — the lane that now
  exercises real LM lives there)
