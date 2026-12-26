/** Live-region announcements for agent runs, approvals and server errors (P8.2 a11y). */

import { Announcer } from './announcer';
import { $agentApprovals, $agentRuns, $serverErrors } from './store';

export interface LiveSnapshot {
  readonly approvals: number;
  readonly activeRuns: number;
  readonly errors: number;
  readonly lastError?: string;
}

export interface LiveAnnouncement {
  readonly message: string;
  readonly priority: 'polite' | 'assertive';
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

export function snapshotLiveState(
  approvals: number,
  runs: readonly { status: string }[],
  errors: readonly { message: string }[]
): LiveSnapshot {
  return {
    approvals,
    activeRuns: runs.filter((run) => run.status === 'running').length,
    errors: errors.length,
    lastError: errors[errors.length - 1]?.message,
  };
}

/** One announcement per transition, highest urgency first — never spam on unchanged counts. */
export function liveAnnouncement(prev: LiveSnapshot, next: LiveSnapshot): LiveAnnouncement | null {
  if (next.errors > prev.errors) {
    return { message: `Error: ${next.lastError ?? 'check the activity log'}`, priority: 'assertive' };
  }
  if (next.approvals > prev.approvals) {
    return { message: `${plural(next.approvals, 'approval')} waiting`, priority: 'polite' };
  }
  if (next.activeRuns > prev.activeRuns) {
    return { message: `${plural(next.activeRuns, 'run')} active`, priority: 'polite' };
  }
  if (next.activeRuns < prev.activeRuns && next.activeRuns === 0) {
    return { message: 'Agent run finished', priority: 'polite' };
  }
  return null;
}

/** Bind the live announcer to the agent state atoms; returns a disposer. */
export function mountLiveAnnouncer(): () => void {
  let previous = snapshotLiveState(
    $agentApprovals.get().length,
    $agentRuns.get(),
    $serverErrors.get()
  );
  const publish = () => {
    const next = snapshotLiveState(
      $agentApprovals.get().length,
      $agentRuns.get(),
      $serverErrors.get()
    );
    const announcement = liveAnnouncement(previous, next);
    previous = next;
    if (announcement) Announcer.getInstance().announce(announcement.message, announcement.priority);
  };
  const offApprovals = $agentApprovals.subscribe(publish);
  const offRuns = $agentRuns.subscribe(publish);
  const offErrors = $serverErrors.subscribe(publish);
  return () => {
    offApprovals();
    offRuns();
    offErrors();
  };
}
