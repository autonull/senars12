import { beforeEach, describe, expect, it } from 'vitest';
import {
  $activity,
  clearActivity,
  latestOutcomes,
  newOutcomeId,
  outcomeFor,
  pendingOutcomes,
  recordOutcome,
  resolveOutcome,
} from '../../src/client/core/outcome';

beforeEach(() => clearActivity());

describe('outcome and activity model', () => {
  it('appends pending and resolved snapshots and derives the latest per id', () => {
    const id = newOutcomeId('submit');
    recordOutcome({ id, intent: 'reasoning.submit', status: 'pending', pane: 'composer', message: 'pending' });
    expect(pendingOutcomes()).toHaveLength(1);
    expect(outcomeFor(id)?.resolvedAt).toBeUndefined();

    const resolved = resolveOutcome(id, {
      status: 'refused',
      message: 'Gate refused the task',
      cause: 'contradiction',
      remedy: 'Revise the premise',
      retry: 'reasoning.submit',
    });
    expect(resolved?.status).toBe('refused');
    expect(resolved?.resolvedAt).toBeTypeOf('number');
    expect($activity.get()).toHaveLength(2);
    expect(latestOutcomes()).toHaveLength(1);
    expect(outcomeFor(id)).toMatchObject({
      status: 'refused',
      message: 'Gate refused the task',
      cause: 'contradiction',
      remedy: 'Revise the premise',
      retry: 'reasoning.submit',
    });
  });

  it('keeps unrelated outcomes in first-seen order while updating in place', () => {
    recordOutcome({ id: 'a', intent: 'one', status: 'pending', message: 'one' });
    recordOutcome({ id: 'b', intent: 'two', status: 'pending', message: 'two' });
    resolveOutcome('b', { status: 'ok', message: 'two ok' });
    resolveOutcome('a', { status: 'ok', message: 'one ok' });
    expect(latestOutcomes().map((outcome) => outcome.id)).toEqual(['a', 'b']);
    expect(pendingOutcomes()).toHaveLength(0);
  });

  it('keeps pending outcomes unresolved on non-terminal patches', () => {
    recordOutcome({ id: 'a', intent: 'one', status: 'pending', message: 'one' });
    const updated = resolveOutcome('a', { message: 'still working' });
    expect(updated?.status).toBe('pending');
    expect(updated?.resolvedAt).toBeUndefined();
  });
});
