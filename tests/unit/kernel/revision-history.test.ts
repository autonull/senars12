import { describe, expect, it } from 'vitest';
import { RevisionHistory } from '../../../src/kernel/revision-history';

/**
 * Generic revert contract (TODO15 §1.6/S2d step 4): retention is newest-first
 * capped, `find` returns the latest retention of a revision (reverts
 * re-retain their target), unknown revisions are `undefined` — the calling
 * store raises its own error.
 */
describe('RevisionHistory', () => {
  const snap = (revision: number, tag = '') => ({ revision, tag });

  it('retains the initial snapshot and finds by revision', () => {
    const history = new RevisionHistory(snap(0, 'init'));
    history.retain(snap(1, 'a'));
    history.retain(snap(2, 'b'));
    expect(history.current.tag).toBe('b');
    expect(history.find(1)?.tag).toBe('a');
    expect(history.find(99)).toBeUndefined();
    expect(history.size).toBe(3);
  });

  it('find returns the latest retention when a revision is retained twice', () => {
    const history = new RevisionHistory(snap(0));
    history.retain(snap(1, 'first'));
    history.retain(snap(2, 'next'));
    history.retain(snap(1, 'reverted')); // a revert re-retains its target
    expect(history.find(1)?.tag).toBe('reverted');
    expect(history.current.tag).toBe('reverted');
  });

  it('caps retention newest-first, dropping the oldest', () => {
    const history = new RevisionHistory(snap(0, 'oldest'), 3);
    history.retain(snap(1));
    history.retain(snap(2));
    history.retain(snap(3, 'newest'));
    expect(history.size).toBe(3);
    expect(history.find(0)).toBeUndefined();
    expect(history.retained().map((s) => s.revision)).toEqual([1, 2, 3]);
  });

  it('reset drops all but the fresh initial snapshot', () => {
    const history = new RevisionHistory(snap(0, 'init'));
    history.retain(snap(1, 'a'));
    history.reset(snap(0, 'cleared'));
    expect(history.size).toBe(1);
    expect(history.current.tag).toBe('cleared');
    expect(history.find(1)).toBeUndefined();
  });
});
