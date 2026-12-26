import { describe, expect, it } from 'vitest';
import {
  liveAnnouncement,
  snapshotLiveState,
  type LiveSnapshot,
} from '../../src/client/core/live-announcer';

const state = (overrides: Partial<LiveSnapshot> = {}): LiveSnapshot => ({
  approvals: 0,
  activeRuns: 0,
  errors: 0,
  ...overrides,
});

describe('craft: live announcements', () => {
  it('snapshots active runs and latest error', () => {
    const snap = snapshotLiveState(
      2,
      [{ status: 'running' }, { status: 'waiting' }, { status: 'running' }],
      [{ message: 'first' }, { message: 'second' }]
    );
    expect(snap).toEqual({ approvals: 2, activeRuns: 2, errors: 2, lastError: 'second' });
  });

  it('announces errors assertively before approvals and runs', () => {
    expect(
      liveAnnouncement(state(), state({ errors: 1, approvals: 1, lastError: 'Provider stalled' }))
    ).toEqual({ message: 'Error: Provider stalled', priority: 'assertive' });
  });

  it('announces new approvals and active runs politely', () => {
    expect(liveAnnouncement(state(), state({ approvals: 1 }))).toEqual({
      message: '1 approval waiting',
      priority: 'polite',
    });
    expect(liveAnnouncement(state(), state({ activeRuns: 2 }))).toEqual({
      message: '2 runs active',
      priority: 'polite',
    });
  });

  it('announces completion and stays silent on unchanged counts', () => {
    expect(liveAnnouncement(state({ activeRuns: 1 }), state())).toEqual({
      message: 'Agent run finished',
      priority: 'polite',
    });
    expect(liveAnnouncement(state({ approvals: 1 }), state({ approvals: 1 }))).toBeNull();
  });
});
