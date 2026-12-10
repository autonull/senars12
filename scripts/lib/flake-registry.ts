/**
 * Flake registry as data (TODO17 §1.4/§6) — every reproduced in-lane flake
 * and its disposition. `refs:scan` verifies each named test still exists;
 * a stale entry fails the gate instead of rotting silently.
 */
export interface FlakeEntry {
  readonly file: string;
  /** Substring that must appear in the file (test/gate name). */
  readonly name: string;
  readonly mechanism: string;
  readonly disposition: 'fixed' | 'monitor-only';
  readonly note: string;
}

export const FLAKE_REGISTRY: readonly FlakeEntry[] = [
  {
    file: 'tests/nar/rl/parity/cognitive-advantage.test.ts',
    name: 'old beliefs decay while new evidence accumulates',
    mechanism:
      'Unseeded Math.random() arm selection over 30 steps could starve one bandit arm, leaving its Q-value null (baseline verify 2026-12-10: tier:nar in-lane FAIL, standalone green).',
    disposition: 'fixed',
    note: 'TODO17 Batch B: deterministic first-pull coverage per arm before stochastic selection; verified standalone ×3.',
  },
  {
    file: 'tests/nar/todo27-resolution.test.ts',
    name: 'a singleton keeps the state it accumulated across resolutions',
    mechanism:
      'Absolute edge-count assertion over the process-wide RuleGraph singleton (s15 root cause).',
    disposition: 'fixed',
    note: 'TODO16 s15: unique-probe delta assertion.',
  },
  {
    file: 'tests/nar/todo29a-model-matrix.test.ts',
    name: 'model-matrix',
    mechanism:
      's14 in-lane empty-output failure under verify:full load; standalone green ×3 since (s14, TODO17 P0 ×2). Hypothesis: gates-consolidated spawnSync had no maxBuffer and discarded signal/error, so a load-killed child surfaced as empty output.',
    disposition: 'monitor-only',
    note: 'TODO17: spawnSync hardened (16MB maxBuffer + exit/signal/error on failure lines). 3-strike graduation to a fix task in P6; registry name asserted loosely (file-level) because the failure is harness-level. TODO17 S6: remaining captured-stdout spawnSync gate sites generalized to 16MB maxBuffer (integrity runPnpm, typecheck-packages, schema-drift genome); inherit/ignore sites audited clean. Still monitor-only: no reproduction since hardening. TODO17 S10 (2026-12-10): dated keep-monitor decision — 7 fast-lane verify runs since S6 hardening (S6 final + S10 baseline/U1/R1×2/U2×2), zero model-matrix failures in-lane; 3-strike clock not advanced. No load-lane runs to chase it (owner direction).',
  },
  {
    file: 'tests/nar/rl/parity/cognitive-advantage.test.ts',
    name: 'SeNARS adapts when optimal arm changes (non-stationary)',
    mechanism:
      'Same unseeded Math.random() arm-starvation class as the Batch-B entry above, in the sibling non-stationary test: reproduced in-lane at TODO17 S3 baseline (tier:nar run 2: arm 1 Q-value null at the value-belief assertion).',
    disposition: 'fixed',
    note: 'TODO17 S3: deterministic first-pull coverage per arm before stochastic selection (same mechanism as Batch B); verified standalone + tier:nar rerun.',
  },
  {
    file: 'tests/nar/property/narsese-roundtrip.test.ts',
    name: 'reads back as itself',
    mechanism:
      'TODO17 S3 baseline verify: 1 in-lane tier:nar failure inside the unseeded fast-check round-trip property (line 95); standalone green ×26 and green in the tier:nar rerun — load/timeout vs rare counterexample undetermined (counterexample text not captured in run 1).',
    disposition: 'fixed',
    note: 'TODO17 S5: reproduced by seed sweep (conjunction/disjunction/parallel, seed 201: reparsed kind setInt). Mechanism: duplicate args dedupe under canonicalisation and the one-member variadic folds to its member, so the property demanded the pre-canonical kind. Fixed at the test: expectation is now the canonical term kind, a pinned duplicate-arg regression case added, and the nested generator’s arity map (which kept only the last kind per arity) now derives eligible kinds per arity from OPERATORS. Sweep evidence: 300 seeds × 50 runs per kind + 500 seeds × 200 general runs green.',
  },
  {
    file: 'tests/nar/unit/term-identity.test.ts',
    name: 'an intersection of n-ary terms keeps arguments that print alike',
    mechanism:
      'TODO17 verify:full run 1 in-lane FAIL; standalone green immediately after (×2). Hypothesis: term-interner singleton state shared across files in-lane (todo27 class) interacts with n-ary intersection interning; unreproduced standalone.',
    disposition: 'monitor-only',
    note: 'Monitor: reproduce in-lane before fixing; 3-strike graduation to a fix task (P6). TODO17 S5: interner-epoch mechanism confirmed in the sibling canonical-form case (next entry) — identity is termKey-structural, and this file’s own toBe sites are 1-arg folds that return the caller’s object (probe-verified). Combined run with every clearTerms() suite green (105/105) plus a regression test clearing the interner mid-file. Its original in-lane assertion was never captured; stays monitor-only. TODO17 S10 (2026-12-10): dated keep-monitor decision — zero in-lane failures across the same 7 post-S6-hardening verify runs (tier:nar green throughout); mechanism sites remain probe-verified safe. No load-lane runs to chase it (owner direction).',
  },
  {
    file: 'tests/nar/canonical-form.test.ts',
    name: 'the construction path cannot produce the losing spelling',
    mechanism:
      'TODO17 S5 final verify rerun: tier:nar FAIL — expect(doubled.term).toBe(a) Object.is failure between visually identical atoms. Shared-worker lane (isolate: false): a neighboring suite’s clearTerms() (or FIFO interner eviction at 10k) starts a new interner epoch; shapes rebuilt in that epoch cache compounds wrapping fresh atoms, and this file’s module-level atom belongs to the old epoch — construction returns the cache’s object, never the caller’s.',
    disposition: 'fixed',
    note: 'TODO17 S5: reproduced deterministically (clear + epoch-2 shape build, then epoch-1 construction: toBe fails, termsEqual passes, on all three sites). Fixed at the assertions: termsEqual structural checks at the compound-dedupe and both createTask sites; audit found remaining module-term toBe sites are 1-arg folds (caller-object passthrough in compoundOf, probe-verified safe).',
  },
  {
    file: 'tests/nar/rl/parity/stress-boundary.test.ts',
    name: 'a noisy sensor provokes curiosity-driven exploration',
    mechanism:
      's14 in-lane failure under full-lane load; standalone tier green (2582 passed). Load-sensitive stochastic parity class (@load-sensitive tag).',
    disposition: 'fixed',
    note: 'TODO17 S6: the test-local entropy was unseeded Math.random() coin flips in the harness action selection (explore/exploit/fallback gates) — now a seeded mulberry32 stream (opts.seed) on the harness. File green ×2 standalone post-fix. The @load-sensitive tag remains for wall-time under full-lane load, which is lane placement, not stochasticity; rerun standalone before judging any in-lane red (session protocol).',
  },
];
