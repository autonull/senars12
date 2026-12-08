export interface Perception {
  stateId: string;
  features?: Record<string, number>;
  confidence?: number;
  terminal?: boolean;
}

/**
 * The text a perception is embedded under — the features when a game reports
 * them, the state id otherwise.
 *
 * Both embedding consumers were computing this separately and identically, so a
 * game that reports features was embedded under two different keys by two
 * subsystems: the same state, cached twice and read back as two pointers.
 * `stateId` is the fallback because a game without features has nothing finer to
 * say than its own identity.
 */
export const perceptionKey = (perception: Perception): string =>
  JSON.stringify(perception.features ?? perception.stateId);

export interface GameOutcome {
  reward: number;
  terminal: boolean;
  info?: Record<string, unknown>;
}

export interface Game<S = unknown, A = unknown> {
  readonly id: string;
  observe(): Perception;
  state(): S;
  legalActions(state: S): A[];
  step(action: A): GameOutcome;
}

export interface MetaGame<S = unknown, A = unknown> extends Game<S, A> {
  readonly observesFocuses: string[];
  getFocusStepReport(focusId: string): any | null;
}

/** Safe self-modification actions — excludes code-modifying tools. */
export interface SelfModificationAction {
  /** Focus weight adjustment (0..1, clamped) */
  type: 'focus-weight';
  focusId: string;
  weight: number;
}

/** Safe self-modification actions — knob tuning within bounds. */
export interface KnobAction {
  type: 'knob';
  knob: string;
  value: number;
}

/** Safe self-modification actions — batched knob tuning. */
export interface KnobsAction {
  type: 'knobs';
  knobs: Record<string, number>;
}

/** Union of all safe self-modification actions.
 *
 * EXCLUDES (by design): register_rule, register_tool, scaffold_capability,
 * apply_fix, run_tests_shadow, run_scenario_shadow — these require governance
 * proposal pipeline and human approval.
 *
 * Reflex toggling is excluded because reflexes are bound once and cannot be
 * re-enabled without re-binding (they're filtered out on disable).
 */
export type SafeSelfAction = SelfModificationAction | KnobAction | KnobsAction;

/** Type guard for compile-time verification of safe actions. */
export function isSafeSelfAction(action: unknown): action is SafeSelfAction {
  if (!action || typeof action !== 'object') return false;
  const a = action as Record<string, unknown>;
  switch (a.type) {
    case 'focus-weight':
      return typeof a.focusId === 'string' && typeof a.weight === 'number';
    case 'knob':
      return typeof a.knob === 'string' && typeof a.value === 'number';
    case 'knobs':
      return typeof a.knobs === 'object' && a.knobs !== null;
    default:
      return false;
  }
}

export interface SelfMetaGame<S = unknown, A = unknown> extends MetaGame<S, A> {
  /** Apply a single safe self-modification action. */
  applySafeAction(action: SafeSelfAction): { applied: boolean; reason: string };

  /** Apply multiple safe actions atomically. */
  applySafeActions(actions: SafeSelfAction[]): {
    applied: number;
    results: Array<{ applied: boolean; reason: string }>;
  };

  setFocusWeight(focusId: string, weight: number): void;
  setKnob(knob: string, value: number): void;
  /** P4 (TODO20): batched knob application (coalesced actuation, single validation pass). */
  setKnobs(knobs: Record<string, number>): void;
  disableReflex(focusId: string, reflexId: string): void;
}
