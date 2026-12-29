/**
 * Unread outcome markers: a terminal outcome for a pane the user cannot see
 * stays counted until that pane becomes visible or the marker is acknowledged.
 */
import { atom } from '../kernel/state';
import { $activity, latestOutcomes, type Outcome } from './outcome';

const $seenOutcomes = atom<ReadonlySet<string>>(new Set());
const $visiblePanes = atom<ReadonlySet<string>>(new Set());

export const $unreadByPane = atom<Readonly<Record<string, number>>>({});

const recompute = (): void => {
  const latest = latestOutcomes();
  const seen = $seenOutcomes.get();
  const visible = $visiblePanes.get();
  const counts: Record<string, number> = {};
  for (const outcome of latest) {
    if (!outcome.pane || outcome.status === 'pending') continue;
    if (visible.has(outcome.pane) || seen.has(outcome.id)) continue;
    counts[outcome.pane] = (counts[outcome.pane] ?? 0) + 1;
  }
  const next = $unreadByPane.get();
  const same =
    Object.keys(counts).length === Object.keys(next).length &&
    Object.entries(counts).every(([pane, count]) => next[pane] === count);
  if (!same) $unreadByPane.set(counts);
};

const pruneSeen = (): void => {
  const ids = new Set(latestOutcomes().map((outcome) => outcome.id));
  const seen = $seenOutcomes.get();
  const kept = new Set([...seen].filter((id) => ids.has(id)));
  if (kept.size !== seen.size) $seenOutcomes.set(kept);
};

$activity.subscribe(() => {
  pruneSeen();
  recompute();
});

export const markPaneRead = (pane: string): void => {
  const seen = new Set($seenOutcomes.get());
  for (const outcome of latestOutcomes()) {
    if (outcome.pane === pane && outcome.status !== 'pending') seen.add(outcome.id);
  }
  $seenOutcomes.set(seen);
  recompute();
};

export const setPaneVisible = (pane: string, visible: boolean): void => {
  const panes = new Set($visiblePanes.get());
  if (visible) {
    panes.add(pane);
    $visiblePanes.set(panes);
    markPaneRead(pane);
    return;
  }
  panes.delete(pane);
  markPaneRead(pane);
  $visiblePanes.set(panes);
  recompute();
};

export const isPaneVisible = (pane: string): boolean => $visiblePanes.get().has(pane);

export const unreadOutcomes = (pane?: string): Outcome[] => {
  const seen = $seenOutcomes.get();
  const visible = $visiblePanes.get();
  return latestOutcomes().filter(
    (outcome) =>
      outcome.status !== 'pending' &&
      outcome.pane !== undefined &&
      !seen.has(outcome.id) &&
      !visible.has(outcome.pane) &&
      (pane === undefined || outcome.pane === pane)
  );
};

export const unreadCountFor = (pane: string): number => $unreadByPane.get()[pane] ?? 0;

export const resetUnread = (): void => {
  $seenOutcomes.set(new Set());
  $visiblePanes.set(new Set());
  $unreadByPane.set({});
};
