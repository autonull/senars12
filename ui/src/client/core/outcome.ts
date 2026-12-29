/**
 * Outcome/activity model (TODO32 §1.6): every mutating or async intent records
 * one correlated outcome. `$activity` is append-only per session; readers
 * derive the latest state per id so a pending outcome always resolves in place
 * instead of leaving an orphan spinner.
 */
import { atom } from '../kernel/state';

export type OutcomeStatus = 'pending' | 'ok' | 'refused' | 'error' | 'unparsed';

export interface Outcome {
  readonly id: string;
  readonly intent: string;
  readonly status: OutcomeStatus;
  readonly pane?: string;
  readonly message: string;
  readonly cause?: string;
  readonly remedy?: string;
  /** Intent id to dispatch when the user retries. */
  readonly retry?: string;
  /** Shared correlation id with the owning document entry. */
  readonly correlationId?: string;
  readonly createdAt: number;
  readonly resolvedAt?: number;
}

export type OutcomeInput = Omit<Outcome, 'createdAt' | 'resolvedAt'> & {
  readonly createdAt?: number;
  readonly resolvedAt?: number;
};

export type OutcomePatch = Partial<Omit<Outcome, 'id' | 'intent' | 'correlationId' | 'createdAt'>> & {
  readonly retry?: string;
};

const ACTIVITY_CAP = 500;

export const $activity = atom<readonly Outcome[]>([]);

let sequence = 0;

export const newOutcomeId = (prefix = 'outcome'): string =>
  `${prefix}-${Date.now().toString(36)}-${(sequence++).toString(36)}`;

export const recordOutcome = (input: OutcomeInput): Outcome => {
  const entry: Outcome = { ...input, createdAt: input.createdAt ?? Date.now() };
  $activity.set([...$activity.get().slice(-(ACTIVITY_CAP - 1)), entry]);
  return entry;
};

export const outcomeFor = (id: string): Outcome | undefined => {
  const entries = $activity.get();
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]!;
    if (entry.id === id) return entry;
  }
  return undefined;
};

/** The latest outcome per id, in first-seen order. */
export const latestOutcomes = (): Outcome[] => {
  const latest = new Map<string, Outcome>();
  for (const entry of $activity.get()) latest.set(entry.id, entry);
  return [...latest.values()];
};

const TERMINAL: ReadonlySet<OutcomeStatus> = new Set(['ok', 'refused', 'error', 'unparsed']);

export const resolveOutcome = (id: string, patch: OutcomePatch): Outcome | undefined => {
  const previous = outcomeFor(id);
  if (!previous) return undefined;
  const status = patch.status ?? previous.status;
  return recordOutcome({
    ...previous,
    ...patch,
    status,
    resolvedAt: TERMINAL.has(status) ? (patch.resolvedAt ?? Date.now()) : undefined,
  });
};

export const pendingOutcomes = (): Outcome[] =>
  latestOutcomes().filter((outcome) => outcome.status === 'pending');

export const clearActivity = (): void => {
  $activity.set([]);
};
