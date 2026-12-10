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
    note: 'TODO17: spawnSync hardened (16MB maxBuffer + exit/signal/error on failure lines). 3-strike graduation to a fix task in P6; registry name asserted loosely (file-level) because the failure is harness-level.',
  },
  {
    file: 'tests/nar/unit/term-identity.test.ts',
    name: 'an intersection of n-ary terms keeps arguments that print alike',
    mechanism:
      'TODO17 verify:full run 1 in-lane FAIL; standalone green immediately after (×2). Hypothesis: term-interner singleton state shared across files in-lane (todo27 class) interacts with n-ary intersection interning; unreproduced standalone.',
    disposition: 'monitor-only',
    note: 'Monitor: reproduce in-lane before fixing; 3-strike graduation to a fix task (P6).',
  },
  {
    file: 'tests/nar/rl/parity/stress-boundary.test.ts',
    name: 'a noisy sensor provokes curiosity-driven exploration',
    mechanism:
      's14 in-lane failure under full-lane load; standalone tier green (2582 passed). Load-sensitive stochastic parity class (@load-sensitive tag).',
    disposition: 'monitor-only',
    note: 'Monitor: rerun standalone before judging any in-lane red (session protocol).',
  },
];
